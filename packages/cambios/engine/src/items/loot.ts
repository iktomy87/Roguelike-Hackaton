import type { RandomSource } from '../prng';
import type { ItemCatalog } from './catalog';
import type { ItemDef, ItemKind, ItemRarity } from './types';

export type LootSource = 'enemy' | 'chest' | 'boss' | 'shop';

interface SourceProfile {
  /** Tipos de ítem que puede soltar esta fuente. */
  kinds: readonly ItemKind[];
  /** Multiplicador del peso según la rareza. */
  rarityWeight: Readonly<Record<ItemRarity, number>>;
}

/** Tablas de botín por origen: se ajusta aquí, sin tocar la lógica. */
export const LOOT_SOURCES: Readonly<Record<LootSource, SourceProfile>> = {
  enemy: {
    kinds: ['consumable'],
    rarityWeight: { common: 1, uncommon: 0.35, rare: 0.08, legendary: 0 },
  },
  chest: {
    kinds: ['consumable', 'relic', 'weapon'],
    rarityWeight: { common: 1, uncommon: 0.8, rare: 0.35, legendary: 0.05 },
  },
  boss: {
    kinds: ['relic', 'weapon'],
    rarityWeight: { common: 0, uncommon: 0.6, rare: 1, legendary: 0.25 },
  },
  shop: {
    kinds: ['consumable', 'relic', 'weapon'],
    rarityWeight: { common: 1, uncommon: 0.7, rare: 0.4, legendary: 0.1 },
  },
};

export interface LootContext {
  floor: number;
  source: LootSource;
  /** Reliquias ya al máximo de copias: no se ofrecen de nuevo. */
  ownedRelics?: Readonly<Record<string, number>>;
  /** Arma equipada: no se ofrece duplicada. */
  equippedWeaponId?: string;
  /** Ids a excluir (por ejemplo, ya ofrecidos en esta sala). */
  exclude?: ReadonlySet<string>;
  /** Restringe los tipos permitidos dentro de los de la fuente. */
  kinds?: readonly ItemKind[];
}

function weightOf(item: ItemDef, context: LootContext): number {
  const profile = LOOT_SOURCES[context.source];
  const kinds = context.kinds
    ? profile.kinds.filter((kind) => context.kinds!.includes(kind))
    : profile.kinds;
  if (!kinds.includes(item.kind) || item.dropWeight <= 0) {
    return 0;
  }
  if ((item.minFloor ?? 1) > context.floor) {
    return 0;
  }
  if (context.exclude?.has(item.id)) {
    return 0;
  }
  if (item.kind === 'relic') {
    const owned = context.ownedRelics?.[item.id] ?? 0;
    if (owned >= (item.maxStacks ?? 1)) {
      return 0;
    }
  }
  if (item.kind === 'weapon' && item.id === context.equippedWeaponId) {
    return 0;
  }
  return item.dropWeight * profile.rarityWeight[item.rarity];
}

/** Un ítem por tirada ponderada; null si no hay candidatos. */
export function rollItemDrop(
  catalog: ItemCatalog,
  rng: Pick<RandomSource, 'next'>,
  context: LootContext,
): ItemDef | null {
  const weighted = catalog.items
    .map((item) => ({ item, weight: weightOf(item, context) }))
    .filter((entry) => entry.weight > 0);
  const total = weighted.reduce((sum, entry) => sum + entry.weight, 0);
  if (total <= 0) {
    return null;
  }
  let roll = rng.next() * total;
  for (const entry of weighted) {
    roll -= entry.weight;
    if (roll < 0) {
      return entry.item;
    }
  }
  return weighted.at(-1)!.item;
}

/** Varias ofrendas distintas (por ejemplo, un cofre grande o la tienda). */
export function rollTreasure(
  catalog: ItemCatalog,
  rng: Pick<RandomSource, 'next'>,
  context: LootContext,
  count: number,
): ItemDef[] {
  const picked: ItemDef[] = [];
  const exclude = new Set(context.exclude ?? []);
  for (let i = 0; i < count; i++) {
    const item = rollItemDrop(catalog, rng, { ...context, exclude });
    if (!item) {
      break;
    }
    picked.push(item);
    exclude.add(item.id);
  }
  return picked;
}
