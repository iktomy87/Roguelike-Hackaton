import { describe, expect, it } from 'vitest';
import { createRng } from '../prng';
import {
  ITEM_CATALOG,
  acquireRelic,
  applyStatus,
  canUseConsumable,
  createItemCatalog,
  createPlayerCharacter,
  createStatusTracker,
  equipWeapon,
  getAttackCooldownMs,
  getConsumable,
  getMoveMultiplier,
  getAttackSpeedMultiplier,
  getStatusStacks,
  getWeapon,
  hasStatus,
  isImmobilized,
  itemsOfKind,
  resolveWeaponHit,
  rollItemDrop,
  rollTreasure,
  tickStatuses,
  updateTimedEffects,
  useConsumable,
  validateItemCatalog,
  type SlowStatusDef,
  type StatusEffectDef,
} from './index';

const catalog = ITEM_CATALOG;

describe('catálogo de ítems', () => {
  it('es consistente (ids, iconos, rangos, estados)', () => {
    expect(validateItemCatalog(catalog)).toEqual([]);
  });

  it('tiene de los tres tipos y rechaza ids duplicados', () => {
    expect(itemsOfKind(catalog, 'consumable').length).toBeGreaterThanOrEqual(6);
    expect(itemsOfKind(catalog, 'relic').length).toBeGreaterThanOrEqual(8);
    expect(itemsOfKind(catalog, 'weapon').length).toBeGreaterThanOrEqual(6);
    const one = catalog.items[0]!;
    expect(() => createItemCatalog([one, one])).toThrow(/duplicado/);
  });

  it('detecta datos inválidos', () => {
    const bad = createItemCatalog([
      ...catalog.items,
      {
        id: 'Roto',
        name: 'x',
        description: 'x',
        icon: 'no_existe',
        rarity: 'common',
        dropWeight: 1,
        kind: 'weapon',
        damage: 10,
        critChance: 0.1,
        critMultiplier: 2,
        attackCooldownMs: 300,
        range: 30,
        statusChance: 0.5,
      },
    ]);
    const issues = validateItemCatalog(bad);
    expect(issues.some((i) => i.includes('snake_case'))).toBe(true);
    expect(issues.some((i) => i.includes('no_existe'))).toBe(true);
    expect(issues.some((i) => i.includes('statusChance sin statusEffect'))).toBe(true);
  });
});

describe('consumables de curación', () => {
  it('curan por tamaño sin superar maxHp', () => {
    const player = createPlayerCharacter(catalog);
    player.stats.hp = 10;
    const small = useConsumable(player, catalog, 'onigiri');
    expect(small).toMatchObject({ ok: true, healed: 12 });
    expect(player.stats.hp).toBe(22);

    const feast = useConsumable(player, catalog, 'meat');
    expect(feast.ok && feast.healed).toBe(38); // 55 recortado a maxHp 60
    expect(player.stats.hp).toBe(player.stats.maxHp);
  });

  it('la poción cura un porcentaje de maxHp', () => {
    const player = createPlayerCharacter(catalog);
    player.stats.hp = 1;
    const result = useConsumable(player, catalog, 'hp_potion');
    expect(result.ok && result.healed).toBe(30);
  });

  it('no se gasta con la vida llena si solo cura', () => {
    const player = createPlayerCharacter(catalog);
    expect(canUseConsumable(player, getConsumable(catalog, 'sandwich'))).toBe(false);
    expect(useConsumable(player, catalog, 'sandwich')).toEqual({ ok: false, reason: 'full-hp' });
    // con buff sí se puede usar aunque la vida esté llena
    expect(canUseConsumable(player, getConsumable(catalog, 'green_mushroom'))).toBe(true);
  });

  it('la regeneración cura a lo largo del tiempo y termina', () => {
    const player = createPlayerCharacter(catalog);
    player.stats.hp = 1;
    const used = useConsumable(player, catalog, 'herb');
    expect(used).toMatchObject({ ok: true, regen: true, healed: 0 });
    let healed = 0;
    for (let i = 0; i < 100; i++) {
      healed += updateTimedEffects(player, catalog, 100).healed;
    }
    expect(healed).toBe(24);
    expect(player.stats.hp).toBe(25);
    expect(player.loadout.regens).toHaveLength(0);
  });

  it('los efectos secundarios son buffs temporales que expiran', () => {
    const player = createPlayerCharacter(catalog);
    player.stats.hp = 10;
    useConsumable(player, catalog, 'meat');
    expect(player.stats.moveSpeed).toBeCloseTo(0.88);
    const mid = updateTimedEffects(player, catalog, 7000);
    expect(mid.expiredBuffs).toEqual([]);
    const end = updateTimedEffects(player, catalog, 1500);
    expect(end.expiredBuffs).toEqual(['Empachado']);
    expect(player.stats.moveSpeed).toBe(1);
  });

  it('repetir el mismo consumible refresca el buff sin duplicarlo', () => {
    const player = createPlayerCharacter(catalog);
    useConsumable(player, catalog, 'veggie');
    player.stats.hp = 10;
    useConsumable(player, catalog, 'veggie');
    expect(player.loadout.buffs).toHaveLength(1);
    expect(player.stats.defense).toBe(1);
  });
});

describe('reliquias y mejoras permanentes', () => {
  it('suma plana y porcentaje se combinan: (base + Σadd) × (1 + Σ%)', () => {
    const player = createPlayerCharacter(catalog); // espada de hierro: 20
    acquireRelic(player, catalog, 'ring_strength'); // +10 %
    acquireRelic(player, catalog, 'ring_strength'); // +10 % más
    expect(player.stats.attackDamage).toBe(24); // 20 × 1.2
    acquireRelic(player, catalog, 'warrior_circlet'); // +8 %
    expect(player.stats.attackDamage).toBe(26); // 20 × 1.28 = 25.6
    acquireRelic(player, catalog, 'ring_stone');
    expect(player.stats.defense).toBe(1);
  });

  it('maxHp sube y cura lo ganado (o no) según healOnGain', () => {
    const player = createPlayerCharacter(catalog);
    player.stats.hp = 30;
    const result = acquireRelic(player, catalog, 'amulet_vital');
    expect(result).toEqual({ ok: true, stacks: 1, hpGained: 15 });
    expect(player.stats.maxHp).toBe(75);
    expect(player.stats.hp).toBe(45);

    const pct = acquireRelic(player, catalog, 'pendant_titan'); // +20 % de 75 = 15
    expect(pct.ok && pct.hpGained).toBe(15);
    expect(player.stats.maxHp).toBe(90);
  });

  it('respeta maxStacks', () => {
    const player = createPlayerCharacter(catalog);
    acquireRelic(player, catalog, 'leather_armor');
    expect(acquireRelic(player, catalog, 'leather_armor')).toEqual({
      ok: false,
      reason: 'max-stacks',
    });
    expect(player.loadout.relics.leather_armor).toBe(1);
  });

  it('los extremos se recortan (crítico, velocidad)', () => {
    const player = createPlayerCharacter(catalog);
    for (let i = 0; i < 4; i++) acquireRelic(player, catalog, 'clover');
    expect(player.stats.critChance).toBeCloseTo(0.29);
    player.loadout.buffs.push({
      sourceId: 'x',
      label: 'test',
      modifiers: [
        { stat: 'moveSpeed', op: 'percent', value: -5 },
        { stat: 'critChance', op: 'add', value: 5 },
      ],
      remainingMs: 1000,
    });
    // recalcula vía una reliquia cualquiera
    acquireRelic(player, catalog, 'ring_stone');
    expect(player.stats.moveSpeed).toBe(0.4);
    expect(player.stats.critChance).toBe(0.95);
  });

  it('el arma reemplaza el daño base y las reliquias se mantienen al cambiarla', () => {
    const player = createPlayerCharacter(catalog);
    acquireRelic(player, catalog, 'ring_strength');
    expect(player.stats.attackDamage).toBe(22);
    const { previousId } = equipWeapon(player, catalog, 'scythe_venom');
    expect(previousId).toBe('sword_iron');
    expect(player.stats.attackDamage).toBe(31); // 28 × 1.1 = 30.8
    expect(player.stats.critMultiplier).toBeCloseTo(2.2);
    expect(() => equipWeapon(player, catalog, 'onigiri')).toThrow(/no weapon/);
  });

  it('el estado serializa a JSON y se restaura', () => {
    const player = createPlayerCharacter(catalog);
    acquireRelic(player, catalog, 'amulet_vital');
    const restored = JSON.parse(JSON.stringify(player.loadout));
    expect(restored.relics).toEqual({ amulet_vital: 1 });
  });
});

describe('estados: burn y freeze', () => {
  const burn = getWeapon(catalog, 'sword_golden').statusEffect!;
  const freeze = getWeapon(catalog, 'spear_frost').statusEffect as SlowStatusDef;
  const poison = getWeapon(catalog, 'scythe_venom').statusEffect!;

  it('burn hace daño periódico durante su duración y expira', () => {
    const tracker = createStatusTracker();
    expect(applyStatus(tracker, burn)).toBe('applied');
    expect(hasStatus(tracker, 'burn')).toBe(true);
    let damage = 0;
    let expired: string[] = [];
    for (let i = 0; i < 40; i++) {
      const tick = tickStatuses(tracker, 100);
      damage += tick.damage;
      expired = expired.concat(tick.expired);
    }
    expect(damage).toBe(18); // 3000 ms / 500 ms = 6 ticks × 3
    expect(expired).toEqual(['burn']);
    expect(hasStatus(tracker, 'burn')).toBe(false);
  });

  it('un delta enorme no pierde ticks ni se pasa de la duración', () => {
    const tracker = createStatusTracker();
    applyStatus(tracker, burn);
    expect(tickStatuses(tracker, 60000).damage).toBe(18);
  });

  it('volver a aplicar burn refresca la duración sin apilar', () => {
    const tracker = createStatusTracker();
    applyStatus(tracker, burn);
    tickStatuses(tracker, 2000);
    expect(applyStatus(tracker, burn)).toBe('refreshed');
    expect(getStatusStacks(tracker, 'burn')).toBe(1);
    expect(tickStatuses(tracker, 3000).damage).toBe(18);
  });

  it('poison se apila y multiplica el daño por tick', () => {
    const tracker = createStatusTracker();
    applyStatus(tracker, poison);
    expect(applyStatus(tracker, poison)).toBe('stacked');
    applyStatus(tracker, poison);
    expect(applyStatus(tracker, poison)).toBe('refreshed'); // tope 3
    expect(getStatusStacks(tracker, 'poison')).toBe(3);
    expect(tickStatuses(tracker, 1000).damage).toBe(12); // 4 × 3
  });

  it('freeze inmoviliza brevemente y luego solo ralentiza', () => {
    const tracker = createStatusTracker();
    applyStatus(tracker, freeze);
    expect(isImmobilized(tracker)).toBe(true);
    expect(getMoveMultiplier(tracker)).toBe(0);
    expect(getAttackSpeedMultiplier(tracker)).toBe(0);

    tickStatuses(tracker, 700);
    expect(isImmobilized(tracker)).toBe(false);
    expect(getMoveMultiplier(tracker)).toBe(0.5);
    expect(getAttackSpeedMultiplier(tracker)).toBe(0.6);

    tickStatuses(tracker, 5000);
    expect(getMoveMultiplier(tracker)).toBe(1);
  });

  it('no se puede congelar en cadena mientras siga activo', () => {
    const tracker = createStatusTracker();
    applyStatus(tracker, freeze);
    tickStatuses(tracker, 700);
    applyStatus(tracker, freeze);
    expect(isImmobilized(tracker)).toBe(false);
  });

  it('las resistencias escalan la duración y bloquean la congelación', () => {
    const tracker = createStatusTracker();
    applyStatus(tracker, freeze, { durationScale: 0.5, allowFreeze: false });
    expect(isImmobilized(tracker)).toBe(false);
    expect(getMoveMultiplier(tracker)).toBe(0.5);
    tickStatuses(tracker, 1600);
    expect(getMoveMultiplier(tracker)).toBe(1);
  });

  it('varios estados conviven: el slow más fuerte manda', () => {
    const chill: StatusEffectDef = {
      kind: 'slow',
      id: 'chill',
      durationMs: 3000,
      moveMultiplier: 0.8,
      attackMultiplier: 0.9,
    };
    const tracker = createStatusTracker();
    applyStatus(tracker, chill);
    applyStatus(tracker, burn);
    expect(getMoveMultiplier(tracker)).toBe(0.8);
    applyStatus(tracker, { ...freeze, freezeMs: 0 });
    expect(getMoveMultiplier(tracker)).toBe(0.5);
  });
});

describe('armas con probabilidad de estado', () => {
  it('statusChance 0 nunca aplica estado; 1 siempre', () => {
    const player = createPlayerCharacter(catalog);
    const rng = createRng('hits');
    for (let i = 0; i < 200; i++) {
      expect(resolveWeaponHit(player, catalog, rng).status).toBeNull();
    }
    const custom = createItemCatalog([
      ...catalog.items,
      { ...getWeapon(catalog, 'sword_golden'), id: 'always_burn', statusChance: 1 },
    ]);
    const p2 = createPlayerCharacter(custom, 'always_burn');
    for (let i = 0; i < 50; i++) {
      expect(resolveWeaponHit(p2, custom, rng).status?.id).toBe('burn');
    }
  });

  it('la frecuencia observada se acerca a statusChance', () => {
    const player = createPlayerCharacter(catalog, 'wand_frost'); // 40 %
    const rng = createRng('freq');
    let hits = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) {
      if (resolveWeaponHit(player, catalog, rng).status) hits++;
    }
    expect(hits / n).toBeGreaterThan(0.36);
    expect(hits / n).toBeLessThan(0.44);
  });

  it('el polvo brillante aumenta la probabilidad', () => {
    const player = createPlayerCharacter(catalog, 'sword_golden'); // 20 %
    acquireRelic(player, catalog, 'glowing_dust');
    acquireRelic(player, catalog, 'glowing_dust');
    expect(player.stats.statusChanceBonus).toBeCloseTo(0.2);
    const rng = createRng('dust');
    let hits = 0;
    for (let i = 0; i < 4000; i++) if (resolveWeaponHit(player, catalog, rng).status) hits++;
    expect(hits / 4000).toBeGreaterThan(0.36);
  });

  it('es determinista por semilla y consume 3 valores por golpe', () => {
    const player = createPlayerCharacter(catalog, 'spear_ember');
    const run = () => {
      const rng = createRng('same');
      return Array.from({ length: 30 }, () => resolveWeaponHit(player, catalog, rng));
    };
    expect(run()).toEqual(run());
    let calls = 0;
    resolveWeaponHit(player, catalog, { next: () => (calls++, 0.9) });
    expect(calls).toBe(3);
  });

  it('daño crítico usa el multiplicador efectivo', () => {
    const player = createPlayerCharacter(catalog);
    const crit = resolveWeaponHit(player, catalog, { next: () => 0 });
    expect(crit).toMatchObject({ critical: true, damage: 40 });
    const normal = resolveWeaponHit(player, catalog, { next: () => 0.99 });
    expect(normal).toMatchObject({ critical: false, damage: 20 });
  });

  it('la velocidad de ataque acorta el cooldown', () => {
    const player = createPlayerCharacter(catalog);
    expect(getAttackCooldownMs(player, catalog)).toBe(300);
    acquireRelic(player, catalog, 'combat_glove');
    expect(getAttackCooldownMs(player, catalog)).toBe(268); // 300 / 1.12
  });
});

describe('botín', () => {
  const base = { floor: 1, source: 'chest' as const };

  it('es determinista por semilla', () => {
    const a = rollTreasure(catalog, createRng('loot'), base, 3).map((i) => i.id);
    const b = rollTreasure(catalog, createRng('loot'), base, 3).map((i) => i.id);
    expect(a).toEqual(b);
    expect(new Set(a).size).toBe(3);
  });

  it('los enemigos solo sueltan consumibles comunes sobre todo', () => {
    const rng = createRng('enemy');
    for (let i = 0; i < 300; i++) {
      const item = rollItemDrop(catalog, rng, { floor: 1, source: 'enemy' });
      expect(item?.kind).toBe('consumable');
      expect(item?.rarity).not.toBe('legendary');
    }
  });

  it('respeta minFloor, reliquias al máximo y arma equipada', () => {
    const rng = createRng('filters');
    const seen = new Set<string>();
    for (let i = 0; i < 600; i++) {
      const item = rollItemDrop(catalog, rng, {
        ...base,
        ownedRelics: { wooden_shield: 1 },
        equippedWeaponId: 'sword_stone',
      });
      if (item) seen.add(item.id);
    }
    expect(seen.has('meat')).toBe(false); // minFloor 2
    expect(seen.has('wooden_shield')).toBe(false);
    expect(seen.has('sword_stone')).toBe(false);
    expect(seen.has('sword_iron')).toBe(false); // dropWeight 0
    expect(seen.has('onigiri')).toBe(true);
  });

  it('el jefe solo suelta reliquias y armas raras o mejores', () => {
    const rng = createRng('boss');
    for (let i = 0; i < 200; i++) {
      const item = rollItemDrop(catalog, rng, { floor: 3, source: 'boss' });
      expect(['relic', 'weapon']).toContain(item?.kind);
      expect(item?.rarity).not.toBe('common');
    }
  });

  it('devuelve null si no hay candidatos', () => {
    expect(
      rollItemDrop(catalog, createRng('x'), { floor: 1, source: 'enemy', kinds: ['weapon'] }),
    ).toBeNull();
  });
});
