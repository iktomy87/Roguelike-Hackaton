import { describe, expect, it } from 'vitest';
import {
  createLevel,
  findConnectionForDoor,
  getDoorAt,
  getDoorEntryPoint,
  getDoorTransition,
  getLevelRoom,
  LEVEL_SEED,
  LEVEL_START_ROOM_ID,
} from './index';
import type { LevelDoor, LevelRoom } from './level';
import type { Direction, TileCoord } from './types';

const EXPECTED_DOORS: Readonly<Record<string, readonly string[]>> = {
  E1: ['E:22,7'],
  E2: ['O:0,10', 'E:28,10'],
  E3: ['N:11,0', 'O:0,8', 'E:22,8'],
  T: ['S:7,12'],
  E4: ['O:0,8', 'E:20,8'],
  B: ['O:0,10'],
};

const EXPECTED_WALKABLE: Readonly<Record<string, number>> = {
  E1: 254,
  E2: 487,
  E3: 300,
  T: 136,
  E4: 267,
  B: 490,
};

function walkable(room: LevelRoom, x: number, y: number): boolean {
  const tile = room.rows[y]?.[x];
  return tile !== undefined && tile !== '#' && tile !== 'C';
}

function walkableTiles(room: LevelRoom): TileCoord[] {
  const tiles: TileCoord[] = [];
  for (let y = 0; y < room.height; y++) {
    for (let x = 0; x < room.width; x++) {
      if (walkable(room, x, y)) {
        tiles.push({ x, y });
      }
    }
  }
  return tiles;
}

function reachableCount(room: LevelRoom, start: TileCoord): number {
  const seen = new Set<string>();
  const queue: TileCoord[] = [start];
  seen.add(`${start.x},${start.y}`);

  while (queue.length > 0) {
    const current = queue.pop()!;
    const neighbours: TileCoord[] = [
      { x: current.x + 1, y: current.y },
      { x: current.x - 1, y: current.y },
      { x: current.x, y: current.y + 1 },
      { x: current.x, y: current.y - 1 },
    ];
    for (const next of neighbours) {
      if (!walkable(room, next.x, next.y)) {
        continue;
      }
      const key = `${next.x},${next.y}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      queue.push(next);
    }
  }

  return seen.size;
}

function inwardStep(side: Direction): TileCoord {
  switch (side) {
    case 'N':
      return { x: 0, y: 1 };
    case 'S':
      return { x: 0, y: -1 };
    case 'E':
      return { x: -1, y: 0 };
    case 'O':
      return { x: 1, y: 0 };
  }
}

function doorKey(door: LevelDoor): string {
  return `${door.side}:${door.x},${door.y}`;
}

describe('createLevel', () => {
  it('crea las seis salas del nivel con sus roles', () => {
    const level = createLevel();

    expect(level.seed).toBe(LEVEL_SEED);
    expect(level.startRoomId).toBe(LEVEL_START_ROOM_ID);
    expect(level.rooms.map((room) => room.id)).toEqual([
      'E1',
      'E2',
      'E3',
      'T',
      'E4',
      'B',
    ]);
    expect(level.rooms.filter((room) => room.type === 'enemy')).toHaveLength(4);
    expect(level.rooms.filter((room) => room.type === 'treasure')).toHaveLength(1);
    expect(level.rooms.filter((room) => room.type === 'boss')).toHaveLength(1);
    expect(level.connections).toHaveLength(5);
  });

  it('respeta dimensiones, filas y bordes', () => {
    const level = createLevel();

    for (const room of level.rooms) {
      expect(room.rows).toHaveLength(room.height);
      for (const row of room.rows) {
        expect(row).toHaveLength(room.width);
      }

      for (let x = 0; x < room.width; x++) {
        expect(['#', 'P']).toContain(room.rows[0]![x]);
        expect(['#', 'P']).toContain(room.rows[room.height - 1]![x]);
      }
      for (let y = 0; y < room.height; y++) {
        expect(['#', 'P']).toContain(room.rows[y]![0]);
        expect(['#', 'P']).toContain(room.rows[y]![room.width - 1]);
      }
    }
  });

  it('coloca exactamente las puertas previstas', () => {
    const level = createLevel();

    for (const room of level.rooms) {
      expect(room.doors.map(doorKey).sort()).toEqual(
        [...(EXPECTED_DOORS[room.id] ?? [])].sort(),
      );
    }
  });

  it('deja despejadas las cuatro casillas interiores de cada puerta', () => {
    const level = createLevel();

    for (const room of level.rooms) {
      for (const door of room.doors) {
        const step = inwardStep(door.side);
        for (let distance = 1; distance <= 4; distance++) {
          const x = door.x + step.x * distance;
          const y = door.y + step.y * distance;
          expect(walkable(room, x, y)).toBe(true);
        }
      }
    }
  });

  it('conecta cada puerta con su sala opuesta y una entrada interior', () => {
    const level = createLevel();

    for (const connection of level.connections) {
      const fromRoom = getLevelRoom(level, connection.from);
      const toRoom = getLevelRoom(level, connection.to);

      expect(getDoorAt(fromRoom, connection.fromDoor.x, connection.fromDoor.y)).toEqual(
        connection.fromDoor,
      );
      expect(getDoorAt(toRoom, connection.toDoor.x, connection.toDoor.y)).toEqual(
        connection.toDoor,
      );

      const forward = findConnectionForDoor(
        level,
        connection.from,
        connection.fromDoor.x,
        connection.fromDoor.y,
      );
      expect(forward).toEqual(connection);

      const transition = getDoorTransition(
        level,
        connection.from,
        connection.fromDoor.x,
        connection.fromDoor.y,
      );
      expect(transition?.room.id).toBe(connection.to);
      expect(transition?.door).toEqual(connection.toDoor);
      expect(transition?.spawn).toEqual(getDoorEntryPoint(connection.toDoor));

      const back = getDoorTransition(
        level,
        connection.to,
        connection.toDoor.x,
        connection.toDoor.y,
      );
      expect(back?.room.id).toBe(connection.from);
      expect(back?.door).toEqual(connection.fromDoor);
    }
  });

  it('deja todas las salas conectadas por dentro', () => {
    const level = createLevel();

    for (const room of level.rooms) {
      const tiles = walkableTiles(room);
      const start = room.spawn ?? tiles[0]!;
      expect(walkable(room, start.x, start.y)).toBe(true);
      expect(reachableCount(room, start)).toBe(EXPECTED_WALKABLE[room.id]);
      expect(tiles).toHaveLength(EXPECTED_WALKABLE[room.id]);
    }
  });

  it('conserva los puntos de spawn, tesoro y jefe', () => {
    const level = createLevel();

    expect(getLevelRoom(level, 'E1').spawn).toEqual({ x: 2, y: 7 });
    expect(getLevelRoom(level, 'T').treasure).toEqual({ x: 7, y: 6 });
    expect(getLevelRoom(level, 'B').boss).toEqual({ x: 14, y: 10 });
    expect(getLevelRoom(level, 'E2').spawnGroups?.melee).toHaveLength(4);
    expect(getLevelRoom(level, 'E2').spawnGroups?.ranged).toHaveLength(4);
  });

  it('coloca los enemigos sobre casillas libres y coincide con sus marcas', () => {
    const level = createLevel();

    for (const room of level.rooms) {
      const groups = room.spawnGroups;
      if (!groups) {
        continue;
      }

      const spawns = [...groups.melee, ...groups.ranged];
      for (const spawn of spawns) {
        expect(walkable(room, spawn.x, spawn.y)).toBe(true);
      }

      const markers = room.rows.join('').split('E').length - 1;
      expect(markers).toBe(spawns.length);
    }
  });

  it('mantiene a los enemigos lejos de las puertas y del spawn', () => {
    const level = createLevel();
    const minimumDistance = 4;

    for (const room of level.rooms) {
      const groups = room.spawnGroups;
      if (!groups) {
        continue;
      }

      const safePoints = [
        ...room.doors,
        ...room.doors.map((door) => getDoorEntryPoint(door)),
        ...(room.spawn ? [room.spawn] : []),
      ];
      const spawns = [...groups.melee, ...groups.ranged];

      for (const spawn of spawns) {
        for (const point of safePoints) {
          expect(
            Math.hypot(point.x - spawn.x, point.y - spawn.y),
          ).toBeGreaterThanOrEqual(minimumDistance);
        }
      }
    }
  });

  it('usa el mapa fijo pero conserva la semilla indicada', () => {
    const custom = createLevel('demo');

    expect(custom.seed).toBe('demo');
    expect(custom.rooms).toEqual(createLevel().rooms);
    expect(custom.connections).toEqual(createLevel().connections);
  });

  it('calcula la entrada dos tiles hacia dentro', () => {
    expect(getDoorEntryPoint({ side: 'N', x: 11, y: 0 })).toEqual({ x: 11, y: 2 });
    expect(getDoorEntryPoint({ side: 'S', x: 7, y: 12 })).toEqual({ x: 7, y: 10 });
    expect(getDoorEntryPoint({ side: 'E', x: 22, y: 7 })).toEqual({ x: 20, y: 7 });
    expect(getDoorEntryPoint({ side: 'O', x: 0, y: 10 })).toEqual({ x: 2, y: 10 });
    expect(() => getDoorEntryPoint({ side: 'N', x: 0, y: 0 }, 0)).toThrow();
  });
});
