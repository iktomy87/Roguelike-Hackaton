import { describe, expect, it } from 'vitest';
import { generateFloor } from './floor';
import {
  createRunState,
  defeatBoss,
  defeatEnemy,
  getBossStats,
  getLivingEnemies,
  isExitUnlocked,
  isRoomCleared,
  openChest,
  rollChestLoot,
  useExit,
} from './run';

describe('run', () => {
  const floor = generateFloor('run-test', { floor: 1 });
  const combat = floor.rooms.find((room) => room.enemies.length > 0)!;

  it('los enemigos derrotados no reaparecen y la sala queda despejada', () => {
    const run = createRunState(floor);
    expect(getLivingEnemies(run, combat)).toHaveLength(combat.enemies.length);
    expect(isRoomCleared(run, combat)).toBe(false);

    combat.enemies.forEach((_, index) => defeatEnemy(run, combat.id, index));
    expect(getLivingEnemies(run, combat)).toHaveLength(0);
    if (combat.role !== 'boss') {
      expect(isRoomCleared(run, combat)).toBe(true);
    }
  });

  it('la sala del jefe no se despeja hasta derrotarlo', () => {
    const run = createRunState(floor);
    const bossRoom = floor.rooms.find((room) => room.id === floor.bossRoomId)!;
    bossRoom.enemies.forEach((_, index) => defeatEnemy(run, bossRoom.id, index));
    expect(isRoomCleared(run, bossRoom)).toBe(false);
    defeatBoss(run, bossRoom.id);
    expect(isRoomCleared(run, bossRoom)).toBe(true);
  });

  it('el portal solo se usa tras derrotar al jefe', () => {
    const run = createRunState(floor);
    expect(isExitUnlocked(run)).toBe(false);
    expect(useExit(run)).toBe(false);
    expect(run.status).toBe('playing');
    defeatBoss(run, floor.bossRoomId);
    expect(isExitUnlocked(run)).toBe(true);
    expect(useExit(run)).toBe(true);
    expect(run.status).toBe('won');
  });

  it('el cofre se abre una vez y su botín es determinista', () => {
    const run = createRunState(floor);
    const tile = { x: 5, y: 6 };
    const first = openChest(run, 'R1', tile);
    expect(first).not.toBeNull();
    expect(first).toEqual(rollChestLoot(floor, 'R1', tile));
    expect(openChest(run, 'R1', tile)).toBeNull();
    expect(rollChestLoot(generateFloor('run-test', { floor: 1 }), 'R1', tile)).toEqual(first);
    expect(first!.coins).toBeGreaterThan(0);
  });

  it('el jefe escala con el piso', () => {
    expect(getBossStats(3).hp).toBeGreaterThan(getBossStats(1).hp);
    expect(getBossStats(3).damage).toBeGreaterThan(getBossStats(1).damage);
  });
});
