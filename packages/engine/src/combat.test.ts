import { describe, expect, it } from 'vitest';
import {
  BOSS_CHARGE,
  DODGE,
  ENEMY_COMBAT,
  createCombatRng,
  directionBetween,
  isBossEnraged,
} from './combat';

describe('combat', () => {
  it('la esquiva protege más que el aviso de los ataques', () => {
    for (const stats of Object.values(ENEMY_COMBAT)) {
      expect(DODGE.invulnerableMs).toBeGreaterThan(0);
      expect(stats.windupMs).toBeGreaterThan(200);
    }
    expect(DODGE.cooldownMs).toBeGreaterThan(DODGE.durationMs);
  });

  it('el jefe se enfurece por debajo de la mitad de vida', () => {
    expect(isBossEnraged(300, 300)).toBe(false);
    expect(isBossEnraged(150, 300)).toBe(true);
    expect(isBossEnraged(0, 300)).toBe(false);
    expect(BOSS_CHARGE.enragedCooldownMs).toBeLessThan(BOSS_CHARGE.cooldownMs);
  });

  it('directionBetween normaliza', () => {
    expect(directionBetween({ x: 0, y: 0 }, { x: 3, y: 4 })).toEqual({ x: 0.6, y: 0.8 });
    expect(directionBetween({ x: 1, y: 1 }, { x: 1, y: 1 })).toEqual({ x: 0, y: 0 });
  });

  it('el RNG de combate es reproducible y depende del piso', () => {
    const a = createCombatRng('s', 1);
    const b = createCombatRng('s', 1);
    const c = createCombatRng('s', 2);
    const seqA = [a.next(), a.next(), a.next()];
    expect(seqA).toEqual([b.next(), b.next(), b.next()]);
    expect(seqA).not.toEqual([c.next(), c.next(), c.next()]);
  });
});
