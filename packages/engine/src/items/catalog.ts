import rawItems from '../data/items.json';
import { ITEM_ICON_KEYS } from './icons';
import type {
  ConsumableDef,
  ItemDef,
  ItemKind,
  RelicDef,
  StatModifier,
  StatusEffectDef,
  WeaponDef,
} from './types';

export interface ItemCatalog {
  items: readonly ItemDef[];
  byId: ReadonlyMap<string, ItemDef>;
}

export function createItemCatalog(items: readonly ItemDef[]): ItemCatalog {
  const byId = new Map<string, ItemDef>();
  for (const item of items) {
    if (byId.has(item.id)) {
      throw new Error(`Ítem duplicado: ${item.id}`);
    }
    byId.set(item.id, item);
  }
  return { items, byId };
}

export const ITEM_CATALOG: ItemCatalog = createItemCatalog(
  (rawItems as { items: ItemDef[] }).items,
);

export const STARTING_WEAPON_ID = 'sword_iron';

export function getItem(catalog: ItemCatalog, id: string): ItemDef {
  const item = catalog.byId.get(id);
  if (!item) {
    throw new Error(`Ítem desconocido: ${id}`);
  }
  return item;
}

function getTyped<K extends ItemKind, T extends ItemDef>(
  catalog: ItemCatalog,
  id: string,
  kind: K,
): T {
  const item = getItem(catalog, id);
  if (item.kind !== kind) {
    throw new Error(`El ítem ${id} es ${item.kind}, no ${kind}`);
  }
  return item as T;
}

export const getConsumable = (catalog: ItemCatalog, id: string) =>
  getTyped<'consumable', ConsumableDef>(catalog, id, 'consumable');
export const getRelic = (catalog: ItemCatalog, id: string) =>
  getTyped<'relic', RelicDef>(catalog, id, 'relic');
export const getWeapon = (catalog: ItemCatalog, id: string) =>
  getTyped<'weapon', WeaponDef>(catalog, id, 'weapon');

export function itemsOfKind<K extends ItemKind>(
  catalog: ItemCatalog,
  kind: K,
): Extract<ItemDef, { kind: K }>[] {
  return catalog.items.filter(
    (item): item is Extract<ItemDef, { kind: K }> => item.kind === kind,
  );
}

const RARITIES = new Set(['common', 'uncommon', 'rare', 'legendary']);
const STATS = new Set([
  'maxHp',
  'attackDamage',
  'defense',
  'critChance',
  'critMultiplier',
  'moveSpeed',
  'attackSpeed',
  'statusChance',
]);

function validateModifiers(id: string, modifiers: StatModifier[], issues: string[]): void {
  if (modifiers.length === 0) {
    issues.push(`${id}: no tiene modificadores`);
  }
  for (const modifier of modifiers) {
    if (!STATS.has(modifier.stat)) {
      issues.push(`${id}: stat desconocido ${modifier.stat}`);
    }
    if (modifier.op !== 'add' && modifier.op !== 'percent') {
      issues.push(`${id}: operación inválida ${String(modifier.op)}`);
    }
    if (!Number.isFinite(modifier.value) || modifier.value === 0) {
      issues.push(`${id}: valor inválido en ${modifier.stat}`);
    }
  }
}

function validateStatus(id: string, status: StatusEffectDef, issues: string[]): void {
  if (!status.id || status.durationMs <= 0) {
    issues.push(`${id}: estado con id o duración inválidos`);
  }
  if (status.kind === 'dot') {
    if (status.tickMs <= 0 || status.tickMs > status.durationMs) {
      issues.push(`${id}: tickMs debe estar entre 0 y la duración`);
    }
    if (status.damagePerTick <= 0) {
      issues.push(`${id}: damagePerTick debe ser > 0`);
    }
    if ((status.maxStacks ?? 1) < 1) {
      issues.push(`${id}: maxStacks debe ser ≥ 1`);
    }
  } else {
    for (const value of [status.moveMultiplier, status.attackMultiplier]) {
      if (!(value >= 0 && value <= 1)) {
        issues.push(`${id}: los multiplicadores de ralentización van de 0 a 1`);
      }
    }
    if ((status.freezeMs ?? 0) > status.durationMs) {
      issues.push(`${id}: freezeMs no puede superar la duración`);
    }
  }
}

/** Devuelve la lista de problemas (vacía si el catálogo es consistente). */
export function validateItemCatalog(catalog: ItemCatalog): string[] {
  const issues: string[] = [];
  const icons = new Set(ITEM_ICON_KEYS);

  for (const item of catalog.items) {
    if (!/^[a-z0-9_]+$/.test(item.id)) {
      issues.push(`${item.id}: el id debe ser snake_case`);
    }
    if (!RARITIES.has(item.rarity)) {
      issues.push(`${item.id}: rareza inválida`);
    }
    if (!icons.has(item.icon)) {
      issues.push(`${item.id}: el icono "${item.icon}" no existe`);
    }
    if (item.dropWeight < 0) {
      issues.push(`${item.id}: dropWeight negativo`);
    }

    if (item.kind === 'consumable') {
      if (item.effects.length === 0) {
        issues.push(`${item.id}: sin efectos`);
      }
      for (const effect of item.effects) {
        if (effect.type === 'heal') {
          if (!(effect.flat || effect.percentMax)) {
            issues.push(`${item.id}: heal sin flat ni percentMax`);
          }
        } else if (effect.type === 'regen') {
          if (effect.amount <= 0 || effect.tickMs <= 0 || effect.tickMs > effect.durationMs) {
            issues.push(`${item.id}: regen inválido`);
          }
        } else {
          if (effect.durationMs <= 0) {
            issues.push(`${item.id}: buff sin duración`);
          }
          validateModifiers(item.id, effect.modifiers, issues);
        }
      }
    } else if (item.kind === 'relic') {
      validateModifiers(item.id, item.modifiers, issues);
      if ((item.maxStacks ?? 1) < 1) {
        issues.push(`${item.id}: maxStacks debe ser ≥ 1`);
      }
    } else {
      if (item.damage <= 0 || item.attackCooldownMs <= 0 || item.range <= 0) {
        issues.push(`${item.id}: daño, cooldown y alcance deben ser > 0`);
      }
      if (item.critChance < 0 || item.critChance > 1 || item.critMultiplier < 1) {
        issues.push(`${item.id}: crítico fuera de rango`);
      }
      if (item.statusChance < 0 || item.statusChance > 1) {
        issues.push(`${item.id}: statusChance fuera de 0–1`);
      }
      if (item.statusChance > 0 && !item.statusEffect) {
        issues.push(`${item.id}: statusChance sin statusEffect`);
      }
      if (item.statusEffect) {
        validateStatus(item.id, item.statusEffect, issues);
      }
    }
  }

  if (!catalog.byId.has(STARTING_WEAPON_ID)) {
    issues.push(`Falta el arma inicial ${STARTING_WEAPON_ID}`);
  }
  return issues;
}
