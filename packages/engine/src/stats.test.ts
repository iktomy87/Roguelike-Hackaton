import { describe, expect, it } from 'vitest';
import {
  createPlayerStats,
  damagePlayer,
  healPlayer,
  isPlayerAlive,
  PLAYER_BASE_STATS,
  rollAttackDamage,
} from './index';

describe('player stats', () => {
  it('define una base equilibrada para la primera sala', () => {
    expect(PLAYER_BASE_STATS).toEqual({
      maxHp: 60,
      hp: 60,
      defense: 0,
      attackDamage: 20,
      critChance: 0.05,
      critMultiplier: 2,
    });
  });

  it('crea copias independientes de las estadísticas base', () => {
    const first = createPlayerStats();
    const second = createPlayerStats();

    first.hp = 10;

    expect(second.hp).toBe(60);
    expect(PLAYER_BASE_STATS.hp).toBe(60);
  });

  it('calcula daño normal y crítico', () => {
    const stats = createPlayerStats();

    expect(rollAttackDamage(stats, () => 0.99)).toEqual({
      damage: 20,
      critical: false,
    });
    expect(rollAttackDamage(stats, () => 0.01)).toEqual({
      damage: 40,
      critical: true,
    });
  });

  it('aplica defensa con un mínimo de un punto de daño', () => {
    const stats = createPlayerStats();
    stats.defense = 5;

    expect(damagePlayer(stats, 20)).toBe(15);
    expect(stats.hp).toBe(45);

    stats.defense = 50;
    expect(damagePlayer(stats, 20)).toBe(1);
    expect(stats.hp).toBe(44);
  });

  it('no baja de cero y limita la curación al máximo', () => {
    const stats = createPlayerStats();
    stats.hp = 3;

    damagePlayer(stats, 10);
    expect(stats.hp).toBe(0);
    expect(isPlayerAlive(stats)).toBe(false);

    expect(healPlayer(stats, 500)).toBe(60);
    expect(stats.hp).toBe(60);
    expect(isPlayerAlive(stats)).toBe(true);
  });
});
