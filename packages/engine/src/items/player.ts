import type { RandomSource } from '../prng';
import {
  PLAYER_BASE_STATS,
  healPlayer,
  type PlayerStats,
} from '../stats';
import {
  STARTING_WEAPON_ID,
  getConsumable,
  getRelic,
  getWeapon,
  type ItemCatalog,
} from './catalog';
import type {
  ConsumableDef,
  RelicDef,
  StatId,
  StatModifier,
  StatusEffectDef,
  WeaponDef,
} from './types';

/**
 * Estadísticas efectivas del jugador. Extiende `PlayerStats` (lo que ya usa el
 * cliente) con multiplicadores de velocidad y probabilidad de estado. El objeto
 * se muta en el lugar para que la referencia del cliente siga siendo válida.
 */
export interface EffectiveStats extends PlayerStats {
  moveSpeed: number;
  attackSpeed: number;
  /** Bonus de reliquias; se suma a `WeaponDef.statusChance`. */
  statusChanceBonus: number;
}

export interface ActiveBuff {
  /** Id del ítem que lo causó (para mostrar/depurar). */
  sourceId: string;
  label: string;
  modifiers: StatModifier[];
  remainingMs: number;
}

export interface ActiveRegen {
  sourceId: string;
  /** Vida por tick. */
  perTick: number;
  tickMs: number;
  remainingMs: number;
  elapsedMs: number;
}

/** Lo que cambia durante la partida: solo ids y números, serializable. */
export interface PlayerLoadout {
  weaponId: string;
  relics: Record<string, number>;
  buffs: ActiveBuff[];
  regens: ActiveRegen[];
}

export interface PlayerCharacter {
  stats: EffectiveStats;
  loadout: PlayerLoadout;
}

export const MIN_MULTIPLIER = 0.4;
export const MAX_MULTIPLIER = 2.5;
export const MAX_CRIT_CHANCE = 0.95;
export const MAX_STATUS_CHANCE = 1;

export function createPlayerCharacter(
  catalog: ItemCatalog,
  weaponId: string = STARTING_WEAPON_ID,
): PlayerCharacter {
  const character: PlayerCharacter = {
    stats: {
      ...PLAYER_BASE_STATS,
      moveSpeed: 1,
      attackSpeed: 1,
      statusChanceBonus: 0,
    },
    loadout: { weaponId, relics: {}, buffs: [], regens: [] },
  };
  recomputeStats(character, catalog);
  character.stats.hp = character.stats.maxHp;
  return character;
}

// ───────────────────────── Cálculo de estadísticas ─────────────────────────

function collectModifiers(
  character: PlayerCharacter,
  catalog: ItemCatalog,
): StatModifier[] {
  const all: StatModifier[] = [];
  for (const [id, stacks] of Object.entries(character.loadout.relics)) {
    const relic = getRelic(catalog, id);
    for (let i = 0; i < stacks; i++) {
      all.push(...relic.modifiers);
    }
  }
  for (const buff of character.loadout.buffs) {
    all.push(...buff.modifiers);
  }
  return all;
}

function resolveStat(
  stat: StatId,
  raw: number,
  modifiers: readonly StatModifier[],
): number {
  let add = 0;
  let percent = 0;
  for (const modifier of modifiers) {
    if (modifier.stat !== stat) {
      continue;
    }
    if (modifier.op === 'add') {
      add += modifier.value;
    } else {
      percent += modifier.value;
    }
  }
  return (raw + add) * Math.max(0, 1 + percent);
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/**
 * Recalcula las estadísticas efectivas a partir de arma + reliquias + buffs.
 * El arma reemplaza el daño/crítico base; los modificadores se aplican encima.
 * No cura: solo recorta `hp` si el nuevo `maxHp` es menor.
 */
export function recomputeStats(
  character: PlayerCharacter,
  catalog: ItemCatalog,
): void {
  const { stats, loadout } = character;
  const weapon = getWeapon(catalog, loadout.weaponId);
  const modifiers = collectModifiers(character, catalog);

  stats.maxHp = Math.max(
    1,
    Math.round(resolveStat('maxHp', PLAYER_BASE_STATS.maxHp, modifiers)),
  );
  stats.attackDamage = Math.max(
    1,
    Math.round(resolveStat('attackDamage', weapon.damage, modifiers)),
  );
  stats.defense = Math.max(
    0,
    Math.round(resolveStat('defense', PLAYER_BASE_STATS.defense, modifiers)),
  );
  stats.critChance = clamp(
    resolveStat('critChance', weapon.critChance, modifiers),
    0,
    MAX_CRIT_CHANCE,
  );
  stats.critMultiplier = Math.max(
    1,
    resolveStat('critMultiplier', weapon.critMultiplier, modifiers),
  );
  stats.moveSpeed = clamp(
    resolveStat('moveSpeed', 1, modifiers),
    MIN_MULTIPLIER,
    MAX_MULTIPLIER,
  );
  stats.attackSpeed = clamp(
    resolveStat('attackSpeed', 1, modifiers),
    MIN_MULTIPLIER,
    MAX_MULTIPLIER,
  );
  stats.statusChanceBonus = resolveStat('statusChance', 0, modifiers);
  stats.hp = Math.min(stats.hp, stats.maxHp);
}

// ─────────────────────────────── Reliquias ───────────────────────────────

export type AcquireRelicResult =
  | { ok: true; stacks: number; hpGained: number }
  | { ok: false; reason: 'max-stacks' };

export function canAcquireRelic(
  character: PlayerCharacter,
  relic: RelicDef,
): boolean {
  return (character.loadout.relics[relic.id] ?? 0) < (relic.maxStacks ?? 1);
}

export function acquireRelic(
  character: PlayerCharacter,
  catalog: ItemCatalog,
  relicId: string,
): AcquireRelicResult {
  const relic = getRelic(catalog, relicId);
  if (!canAcquireRelic(character, relic)) {
    return { ok: false, reason: 'max-stacks' };
  }

  const previousMax = character.stats.maxHp;
  character.loadout.relics[relicId] = (character.loadout.relics[relicId] ?? 0) + 1;
  recomputeStats(character, catalog);

  const gainedMax = Math.max(0, character.stats.maxHp - previousMax);
  const mode = relic.healOnGain ?? 'none';
  let hpGained = 0;
  if (mode === 'gained') {
    hpGained = healPlayer(character.stats, gainedMax);
  } else if (mode === 'full') {
    hpGained = healPlayer(character.stats, character.stats.maxHp);
  }
  return { ok: true, stacks: character.loadout.relics[relicId]!, hpGained };
}

// ─────────────────────────────── Consumibles ───────────────────────────────

export type UseConsumableResult =
  | { ok: true; healed: number; regen: boolean; buffs: string[] }
  | { ok: false; reason: 'full-hp' };

/** Un consumible que solo cura no se gasta con la vida llena. */
export function canUseConsumable(
  character: PlayerCharacter,
  item: ConsumableDef,
): boolean {
  const onlyHeals = item.effects.every(
    (effect) => effect.type === 'heal' || effect.type === 'regen',
  );
  return !(onlyHeals && character.stats.hp >= character.stats.maxHp);
}

export function useConsumable(
  character: PlayerCharacter,
  catalog: ItemCatalog,
  itemId: string,
): UseConsumableResult {
  const item = getConsumable(catalog, itemId);
  if (!canUseConsumable(character, item)) {
    return { ok: false, reason: 'full-hp' };
  }

  let healed = 0;
  let regen = false;
  const buffs: string[] = [];
  let recompute = false;

  for (const effect of item.effects) {
    if (effect.type === 'heal') {
      const amount =
        (effect.flat ?? 0) +
        Math.round((effect.percentMax ?? 0) * character.stats.maxHp);
      healed += healPlayer(character.stats, amount);
    } else if (effect.type === 'regen') {
      const ticks = Math.max(1, Math.round(effect.durationMs / effect.tickMs));
      character.loadout.regens.push({
        sourceId: item.id,
        perTick: effect.amount / ticks,
        tickMs: effect.tickMs,
        remainingMs: effect.durationMs,
        elapsedMs: 0,
      });
      regen = true;
    } else {
      // Mismo origen y etiqueta: refresca en vez de acumular copias.
      const existing = character.loadout.buffs.find(
        (buff) => buff.sourceId === item.id && buff.label === effect.label,
      );
      if (existing) {
        existing.remainingMs = effect.durationMs;
      } else {
        character.loadout.buffs.push({
          sourceId: item.id,
          label: effect.label,
          modifiers: effect.modifiers,
          remainingMs: effect.durationMs,
        });
      }
      buffs.push(effect.label);
      recompute = true;
    }
  }

  if (recompute) {
    recomputeStats(character, catalog);
  }
  return { ok: true, healed, regen, buffs };
}

export interface TimedEffectsResult {
  healed: number;
  expiredBuffs: string[];
}

/** Avanza regeneraciones y buffs. Llamar una vez por frame con el delta. */
export function updateTimedEffects(
  character: PlayerCharacter,
  catalog: ItemCatalog,
  deltaMs: number,
): TimedEffectsResult {
  const result: TimedEffectsResult = { healed: 0, expiredBuffs: [] };
  if (deltaMs <= 0) {
    return result;
  }

  let carry = 0;
  for (const regen of character.loadout.regens) {
    const consumed = Math.min(deltaMs, regen.remainingMs);
    regen.elapsedMs += consumed;
    regen.remainingMs -= consumed;
    while (regen.elapsedMs >= regen.tickMs - 1e-6) {
      regen.elapsedMs -= regen.tickMs;
      carry += regen.perTick;
    }
  }
  character.loadout.regens = character.loadout.regens.filter(
    (regen) => regen.remainingMs > 1e-6,
  );
  if (carry > 0) {
    result.healed = healFractional(character, carry);
  }

  let buffsChanged = false;
  for (const buff of character.loadout.buffs) {
    buff.remainingMs -= deltaMs;
  }
  character.loadout.buffs = character.loadout.buffs.filter((buff) => {
    if (buff.remainingMs > 0) {
      return true;
    }
    result.expiredBuffs.push(buff.label);
    buffsChanged = true;
    return false;
  });
  if (buffsChanged) {
    recomputeStats(character, catalog);
  }
  return result;
}

/** `hp` es entero: guarda el resto fraccionario de la regeneración. */
const regenRemainder = new WeakMap<PlayerCharacter, number>();

function healFractional(character: PlayerCharacter, amount: number): number {
  const total = amount + (regenRemainder.get(character) ?? 0);
  const whole = Math.floor(total);
  regenRemainder.set(character, total - whole);
  return whole > 0 ? healPlayer(character.stats, whole) : 0;
}

// ───────────────────────────────── Armas ─────────────────────────────────

export function equipWeapon(
  character: PlayerCharacter,
  catalog: ItemCatalog,
  weaponId: string,
): { previousId: string } {
  getWeapon(catalog, weaponId);
  const previousId = character.loadout.weaponId;
  character.loadout.weaponId = weaponId;
  recomputeStats(character, catalog);
  return { previousId };
}

export function getEquippedWeapon(
  character: PlayerCharacter,
  catalog: ItemCatalog,
): WeaponDef {
  return getWeapon(catalog, character.loadout.weaponId);
}

/** Cooldown efectivo entre golpes (el bonus de velocidad lo acorta). */
export function getAttackCooldownMs(
  character: PlayerCharacter,
  catalog: ItemCatalog,
): number {
  const weapon = getEquippedWeapon(character, catalog);
  return Math.round(weapon.attackCooldownMs / character.stats.attackSpeed);
}

export function getAttackRange(
  character: PlayerCharacter,
  catalog: ItemCatalog,
): number {
  return getEquippedWeapon(character, catalog).range;
}

export interface WeaponHit {
  damage: number;
  critical: boolean;
  /** Estado a aplicar al enemigo golpeado (si salió la tirada). */
  status: StatusEffectDef | null;
}

/**
 * Resuelve un golpe: daño, crítico y tirada de estado. Siempre consume el mismo
 * número de valores del `rng` (3), para que las secuencias sigan alineadas
 * aunque el arma no tenga estado.
 */
export function resolveWeaponHit(
  character: PlayerCharacter,
  catalog: ItemCatalog,
  rng: Pick<RandomSource, 'next'>,
): WeaponHit {
  const weapon = getEquippedWeapon(character, catalog);
  const critRoll = rng.next();
  const statusRoll = rng.next();
  rng.next(); // reservado (variación de daño futura)

  const critical = critRoll < character.stats.critChance;
  const damage = Math.max(
    1,
    Math.round(
      character.stats.attackDamage * (critical ? character.stats.critMultiplier : 1),
    ),
  );

  const chance = weapon.statusEffect
    ? clamp(weapon.statusChance + character.stats.statusChanceBonus, 0, MAX_STATUS_CHANCE)
    : 0;
  const status =
    weapon.statusEffect && chance > 0 && statusRoll < chance
      ? weapon.statusEffect
      : null;

  return { damage, critical, status };
}
