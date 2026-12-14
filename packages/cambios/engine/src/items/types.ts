/**
 * Modelo de datos de los ítems. Todo es JSON-serializable: los ítems se definen
 * en `data/items.json` y se resuelven por `id`. El estado de la partida
 * (inventario, buffs, estados sobre enemigos) guarda solo ids y números.
 */

export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'legendary';

/** Estadísticas modificables por reliquias, buffs y consumibles. */
export type StatId =
  | 'maxHp'
  | 'attackDamage'
  | 'defense'
  | 'critChance'
  | 'critMultiplier'
  /** Multiplicador de velocidad de movimiento (1 = normal). */
  | 'moveSpeed'
  /** Multiplicador de velocidad de ataque (1 = normal; mayor = ataca más rápido). */
  | 'attackSpeed'
  /** Probabilidad extra de aplicar el estado del arma (se suma a su `statusChance`). */
  | 'statusChance';

/**
 * `add`: suma plana. `percent`: porcentaje (0.1 = +10 %), aditivo entre sí.
 * Resultado: (base + Σ add) × (1 + Σ percent).
 */
export type ModifierOp = 'add' | 'percent';

export interface StatModifier {
  stat: StatId;
  op: ModifierOp;
  value: number;
}

// ───────────────────────── Estados (burn, freeze…) ─────────────────────────

export interface DotStatusDef {
  kind: 'dot';
  /** Identidad del estado: aplicar el mismo id refresca/apila en vez de duplicar. */
  id: string;
  durationMs: number;
  tickMs: number;
  damagePerTick: number;
  /** Cuántas veces se puede apilar la intensidad (daño = damagePerTick × stacks). */
  maxStacks?: number;
  tint?: number;
}

export interface SlowStatusDef {
  kind: 'slow';
  id: string;
  durationMs: number;
  /** Multiplicador de velocidad de movimiento mientras dure (0–1). */
  moveMultiplier: number;
  /** Multiplicador de velocidad de ataque mientras dure (0–1). */
  attackMultiplier: number;
  /** Inmovilización total inicial (congelación breve). 0 o ausente = solo ralentiza. */
  freezeMs?: number;
  tint?: number;
}

export type StatusEffectDef = DotStatusDef | SlowStatusDef;

// ───────────────────────────────── Ítems ─────────────────────────────────

interface ItemBase {
  id: string;
  name: string;
  description: string;
  /** Nombre del PNG de 16×16 (sin extensión), ver `ITEM_ICON_KEYS`. */
  icon: string;
  rarity: ItemRarity;
  /** Peso base en las tablas de botín. 0 = no aparece de forma aleatoria. */
  dropWeight: number;
  /** Piso mínimo en el que puede aparecer. */
  minFloor?: number;
}

export type ConsumableEffect =
  | {
      type: 'heal';
      /** Vida plana restaurada. */
      flat?: number;
      /** Fracción de `maxHp` restaurada (0.5 = 50 %). */
      percentMax?: number;
    }
  | {
      type: 'regen';
      /** Vida total que se recupera a lo largo de `durationMs`. */
      amount: number;
      durationMs: number;
      tickMs: number;
    }
  | {
      /** Mejora o penalización temporal ("efecto secundario leve"). */
      type: 'buff';
      label: string;
      modifiers: StatModifier[];
      durationMs: number;
    };

export type ConsumableTier = 'snack' | 'meal' | 'feast' | 'potion';

export interface ConsumableDef extends ItemBase {
  kind: 'consumable';
  tier: ConsumableTier;
  effects: ConsumableEffect[];
}

export type HealOnGain = 'none' | 'gained' | 'full';

export interface RelicDef extends ItemBase {
  kind: 'relic';
  modifiers: StatModifier[];
  /**
   * Qué pasa con la vida actual al subir `maxHp`:
   * `gained` cura lo que subió el máximo, `full` cura todo, `none` no cura.
   */
  healOnGain?: HealOnGain;
  /** Copias acumulables (por defecto 1). */
  maxStacks?: number;
}

export interface WeaponDef extends ItemBase {
  kind: 'weapon';
  /** Daño base del arma: reemplaza el `attackDamage` base del personaje. */
  damage: number;
  critChance: number;
  critMultiplier: number;
  attackCooldownMs: number;
  /** Alcance del golpe en px. */
  range: number;
  /** Probabilidad (0–1) de aplicar `statusEffect` por golpe. */
  statusChance: number;
  statusEffect?: StatusEffectDef;
}

export type ItemDef = ConsumableDef | RelicDef | WeaponDef;
export type ItemKind = ItemDef['kind'];
