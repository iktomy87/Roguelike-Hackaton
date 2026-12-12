export interface PlayerStats {
  maxHp: number;
  hp: number;
  defense: number;
  attackDamage: number;
  critChance: number;
  critMultiplier: number;
}

export interface DamageResult {
  damage: number;
  critical: boolean;
}

export const PLAYER_BASE_STATS: Readonly<PlayerStats> = Object.freeze({
  maxHp: 60,
  hp: 60,
  defense: 0,
  attackDamage: 20,
  critChance: 0.05,
  critMultiplier: 2,
});

export function createPlayerStats(): PlayerStats {
  return { ...PLAYER_BASE_STATS };
}

export function rollAttackDamage(
  stats: Pick<PlayerStats, 'attackDamage' | 'critChance' | 'critMultiplier'>,
  random: () => number = Math.random,
): DamageResult {
  const critical = random() < stats.critChance;
  const damage = Math.round(
    stats.attackDamage * (critical ? stats.critMultiplier : 1),
  );

  return { damage, critical };
}

export function damagePlayer(stats: PlayerStats, rawDamage: number): number {
  const damage = Math.max(1, Math.round(rawDamage) - stats.defense);
  stats.hp = Math.max(0, stats.hp - damage);
  return damage;
}

export function healPlayer(stats: PlayerStats, amount: number): number {
  const previousHp = stats.hp;
  stats.hp = Math.min(stats.maxHp, stats.hp + Math.max(0, Math.round(amount)));
  return stats.hp - previousHp;
}

export function isPlayerAlive(stats: PlayerStats): boolean {
  return stats.hp > 0;
}
