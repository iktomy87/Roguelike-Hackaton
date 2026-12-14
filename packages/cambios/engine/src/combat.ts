import { createRng, type SeededRandom } from './prng';
import type { FloorEnemyKind } from './floor';

/** Valores de balance del combate en tiempo real. Los usa el cliente. */

export interface EnemyCombatStats {
  hp: number;
  damage: number;
  /** Velocidad al perseguir (px/s). */
  speed: number;
  /** Velocidad al patrullar sin ver al jugador (px/s). */
  idleSpeed: number;
  /** Distancia a la que empieza a preparar el ataque (px). */
  attackRange: number;
  /** Tiempo de aviso antes de que el golpe haga daño. Esquivable. */
  windupMs: number;
  cooldownMs: number;
  /** Fuerza del empujón que recibe al ser golpeado (px/s). */
  knockback: number;
  /** Tiempo aturdido al ser golpeado; cancela su ataque en preparación. */
  stunMs: number;
}

export const ENEMY_COMBAT: Readonly<Record<FloorEnemyKind, EnemyCombatStats>> = {
  slime: {
    hp: 60,
    damage: 10,
    speed: 36,
    idleSpeed: 20,
    attackRange: 20,
    windupMs: 320,
    cooldownMs: 900,
    knockback: 120,
    stunMs: 220,
  },
  skeleton: {
    hp: 100,
    damage: 20,
    speed: 24,
    idleSpeed: 10,
    attackRange: 34,
    windupMs: 480,
    cooldownMs: 1400,
    knockback: 70,
    stunMs: 160,
  },
};

export const DODGE = {
  durationMs: 190,
  speed: 210,
  /** Ventana de invulnerabilidad desde el inicio de la esquiva. */
  invulnerableMs: 280,
  cooldownMs: 700,
} as const;

export const PLAYER_KNOCKBACK = { speed: 130, durationMs: 140 } as const;

export const BOSS_CHARGE = {
  windupMs: 750,
  durationMs: 600,
  speed: 230,
  damageMultiplier: 1.4,
  minDistance: 48,
  detectionRange: 160,
  cooldownMs: 3400,
  enragedCooldownMs: 2200,
  enragedSpeedMultiplier: 1.5,
  enrageHpRatio: 0.5,
} as const;

export function isBossEnraged(hp: number, maxHp: number): boolean {
  return hp > 0 && hp / maxHp <= BOSS_CHARGE.enrageHpRatio;
}

/** Vector unitario de `from` hacia `to`; (0,0) si coinciden. */
export function directionBetween(
  from: { x: number; y: number },
  to: { x: number; y: number },
): { x: number; y: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  return length === 0 ? { x: 0, y: 0 } : { x: dx / length, y: dy / length };
}

/** RNG de combate (críticos y drops): reproducible por semilla y piso. */
export function createCombatRng(seed: string, floor: number): SeededRandom {
  return createRng(`${seed}::floor:${floor}::combat`);
}
