import type { RandomSource } from '../prng';
import rawCatalog from '../data/items.json';

export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'legendary';

export type ItemKind = 'consumable' | 'relic' | 'weapon';

export type ItemStat =
  | 'maxHp'
  | 'attackDamage'
  | 'defense'
  | 'moveSpeed'
  | 'attackSpeed'
  | 'critChance'
  | 'critMultiplier'
  | 'statusChance';

export type ModifierOp = 'add' | 'percent';

export interface ItemModifier {
  stat: ItemStat;
  op: ModifierOp;
  value: number;
}

export interface HealEffect {
  type: 'heal';
  flat?: number;
  percentMax?: number;
}

export interface RegenEffect {
  type: 'regen';
  amount: number;
  durationMs: number;
  tickMs: number;
}

export interface BuffEffect {
  type: 'buff';
  label: string;
  modifiers: ItemModifier[];
  durationMs: number;
}

export type ItemEffect = HealEffect | RegenEffect | BuffEffect;

export interface WeaponStatusEffect {
  kind: 'dot' | 'slow' | 'stun';
  id: string;
  durationMs: number;
  tickMs?: number;
  damagePerTick?: number;
  maxStacks?: number;
  tint?: number;
  moveMultiplier?: number;
  attackMultiplier?: number;
  freezeMs?: number;
}

export interface ItemDefinition {
  id: string;
  name: string;
  description: string;
  icon: string;
  rarity: ItemRarity;
  dropWeight: number;
  minFloor?: number;
  kind: ItemKind;
  tier?: string;
  effects?: ItemEffect[];
  modifiers?: ItemModifier[];
  maxStacks?: number;
  healOnGain?: 'gained';
  damage?: number;
  critChance?: number;
  critMultiplier?: number;
  attackCooldownMs?: number;
  range?: number;
  statusChance?: number;
  statusEffect?: WeaponStatusEffect;
}

export interface ItemCatalog {
  version: number;
  items: ItemDefinition[];
}

export interface ItemQuery {
  kind?: ItemKind;
  rarity?: ItemRarity;
  minFloor?: number;
  maxDropWeight?: number;
}

export const ITEM_CATALOG = rawCatalog as ItemCatalog;

export function validateItemCatalog(catalog: ItemCatalog): void {
  const ids = new Set<string>();
  for (const item of catalog.items) {
    if (ids.has(item.id)) {
      throw new Error(`Item duplicado en el catálogo: ${item.id}`);
    }
    ids.add(item.id);
    if (item.dropWeight < 0) {
      throw new Error(`El item ${item.id} tiene dropWeight negativo`);
    }
    if (item.kind === 'weapon') {
      if (item.damage === undefined || item.attackCooldownMs === undefined) {
        throw new Error(`El arma ${item.id} no tiene daño o cooldown`);
      }
    }
    if (item.kind === 'consumable' && (!item.effects || item.effects.length === 0)) {
      throw new Error(`El consumible ${item.id} no tiene efectos`);
    }
    if (item.kind === 'relic' && (!item.modifiers || item.modifiers.length === 0)) {
      throw new Error(`La reliquia ${item.id} no tiene modificadores`);
    }
  }
}

validateItemCatalog(ITEM_CATALOG);

export function getItem(
  id: string,
  catalog: ItemCatalog = ITEM_CATALOG,
): ItemDefinition {
  const item = catalog.items.find((candidate) => candidate.id === id);
  if (!item) {
    throw new Error(`Item desconocido: ${id}`);
  }
  return item;
}

export function findItem(
  id: string,
  catalog: ItemCatalog = ITEM_CATALOG,
): ItemDefinition | undefined {
  return catalog.items.find((candidate) => candidate.id === id);
}

export function itemsForFloor(
  floor: number,
  catalog: ItemCatalog = ITEM_CATALOG,
): ItemDefinition[] {
  return catalog.items.filter(
    (item) => item.dropWeight > 0 && (item.minFloor ?? 0) <= floor,
  );
}

export function itemsByKind(
  kind: ItemKind,
  catalog: ItemCatalog = ITEM_CATALOG,
): ItemDefinition[] {
  return catalog.items.filter((item) => item.kind === kind);
}

export function queryItems(
  query: ItemQuery = {},
  catalog: ItemCatalog = ITEM_CATALOG,
): ItemDefinition[] {
  return catalog.items.filter((item) => {
    if (item.dropWeight <= 0) {
      return false;
    }
    if (query.kind !== undefined && item.kind !== query.kind) {
      return false;
    }
    if (query.rarity !== undefined && item.rarity !== query.rarity) {
      return false;
    }
    if (query.minFloor !== undefined && (item.minFloor ?? 0) > query.minFloor) {
      return false;
    }
    if (
      query.maxDropWeight !== undefined &&
      item.dropWeight > query.maxDropWeight
    ) {
      return false;
    }
    return true;
  });
}

export function pickWeightedItem(
  rng: RandomSource,
  items: readonly ItemDefinition[],
): ItemDefinition | undefined {
  const candidates = items.filter((item) => item.dropWeight > 0);
  if (candidates.length === 0) {
    return undefined;
  }
  const total = candidates.reduce((sum, item) => sum + item.dropWeight, 0);
  let remaining = rng.next() * total;
  for (const item of candidates) {
    remaining -= item.dropWeight;
    if (remaining <= 0) {
      return item;
    }
  }
  return candidates[candidates.length - 1];
}

export function rollItemDrop(
  rng: RandomSource,
  floor: number,
  query: ItemQuery = {},
): ItemDefinition | undefined {
  return pickWeightedItem(rng, queryItems({ ...query, minFloor: floor }));
}

export function getStartingWeapon(
  catalog: ItemCatalog = ITEM_CATALOG,
): ItemDefinition {
  const weapon = catalog.items.find(
    (item) => item.kind === 'weapon' && item.id === 'sword_iron',
  );
  if (!weapon) {
    throw new Error('No se encontró el arma inicial sword_iron');
  }
  return weapon;
}
