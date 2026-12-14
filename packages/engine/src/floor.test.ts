import { describe, expect, it } from 'vitest';
import {
  compatibleArchetypeIds,
  floorToAscii,
  generateFloor,
  getFloorDoorAt,
  getFloorRoom,
  getFloorTransition,
  validateFloor,
} from './floor';

const SEEDS = Array.from({ length: 150 }, (_, i) => `seed-${i}`);

describe('generateFloor', () => {
  it('es determinista para la misma semilla y piso', () => {
    for (const seed of SEEDS.slice(0, 10)) {
      expect(generateFloor(seed)).toEqual(generateFloor(seed));
    }
  });

  it('cambia con la semilla y con el número de piso', () => {
    const a = JSON.stringify(generateFloor('a').connections);
    const b = JSON.stringify(generateFloor('b').connections);
    const c = JSON.stringify(generateFloor('a', { floor: 2 }).connections);
    expect(a === b && a === c).toBe(false);
  });

  it('pasa la validación en muchas semillas y pisos', () => {
    for (const seed of SEEDS) {
      for (const floorNumber of [1, 2, 4]) {
        const floor = generateFloor(seed, { floor: floorNumber });
        expect(validateFloor(floor)).toEqual([]);
      }
    }
  }, 20000);

  it('tiene una sola sala de inicio, jefe y salida, con la salida detrás del jefe', () => {
    for (const seed of SEEDS) {
      const floor = generateFloor(seed);
      const roles = floor.rooms.map((room) => room.role);
      for (const role of ['start', 'boss', 'exit'] as const) {
        expect(roles.filter((r) => r === role)).toHaveLength(1);
      }
      const exitLinks = floor.connections.filter(
        (c) => c.from === floor.exitRoomId || c.to === floor.exitRoomId,
      );
      expect(exitLinks).toHaveLength(1);
      const link = exitLinks[0]!;
      expect([link.from, link.to].sort()).toEqual(
        [floor.exitRoomId, floor.bossRoomId].sort(),
      );
      expect(getFloorRoom(floor, floor.bossRoomId).depth).toBeGreaterThanOrEqual(2);
    }
  });

  it('crece con el número de piso y respeta el tope de la grilla', () => {
    expect(generateFloor('demo', { floor: 1 }).rooms).toHaveLength(9);
    expect(generateFloor('demo', { floor: 2 }).rooms).toHaveLength(10);
    expect(generateFloor('demo', { floor: 9 }).rooms).toHaveLength(12);
  });

  it('incluye tesoro y NPC, y tienda a partir de 10 salas', () => {
    const small = generateFloor('demo', { floor: 1 });
    expect(small.rooms.some((room) => room.role === 'treasure')).toBe(true);
    expect(small.rooms.some((room) => room.role === 'npc')).toBe(true);
    const large = generateFloor('demo', { floor: 3 });
    expect(large.rooms.some((room) => room.role === 'shop')).toBe(true);
  });

  it('usa un cofre visible como foco en todas las salas de tesoro', () => {
    for (const seed of SEEDS.slice(0, 40)) {
      for (const floorNumber of [1, 2]) {
        const floor = generateFloor(seed, { floor: floorNumber });
        for (const room of floor.rooms.filter((candidate) => candidate.role === 'treasure')) {
          const focal = room.decorated.decor.find((placed) => placed.layer === 'focal');
          const chest = room.decorated.spawns.find((spawn) => spawn.kind === 'chest');
          expect(focal?.catalogId).toBe('chest');
          expect(chest).toMatchObject({ x: focal!.x, y: focal!.y });
        }
      }
    }
  });

  it('alinea las puertas: cruzar y volver deja al jugador en la sala de origen', () => {
    for (const seed of SEEDS.slice(0, 40)) {
      const floor = generateFloor(seed);
      for (const room of floor.rooms) {
        for (const door of room.decorated.doors) {
          const there = getFloorTransition(floor, room.id, door.x, door.y);
          expect(there).toBeDefined();
          const back = getFloorTransition(
            floor,
            there!.room.id,
            there!.door.x,
            there!.door.y,
          );
          expect(back?.room.id).toBe(room.id);
          expect(back?.door.dir).toBe(door.dir);
          expect(getFloorDoorAt(there!.room, there!.door.x, there!.door.y)).toBe(
            there!.door,
          );
        }
      }
    }
  });

  it('coloca al jugador sobre suelo libre al cruzar una puerta', () => {
    const floor = generateFloor('demo');
    for (const room of floor.rooms) {
      for (const door of room.decorated.doors) {
        const t = getFloorTransition(floor, room.id, door.x, door.y)!;
        const { x, y } = t.spawn;
        expect(t.room.decorated.grid.tiles[y]![x]).toBe('floor');
        expect(t.room.decorated.blockedMovement[y]![x]).toBe(false);
      }
    }
  });

  it('no repite arquetipo con la sala de la que se llega, si hay alternativa', () => {
    for (const seed of SEEDS.slice(0, 60)) {
      const floor = generateFloor(seed);
      for (const room of floor.rooms) {
        if (!room.parentId) {
          continue;
        }
        const parent = getFloorRoom(floor, room.parentId);
        const options = compatibleArchetypeIds(room.role);
        if (options.length > 1) {
          expect(room.decorated.archetype.id).not.toBe(parent.decorated.archetype.id);
        }
      }
    }
  });

  it('no deja enemigos en el inicio ni en la salida, y todos sobre suelo libre', () => {
    for (const seed of SEEDS.slice(0, 40)) {
      const floor = generateFloor(seed);
      for (const room of floor.rooms) {
        if (room.role === 'start' || room.role === 'exit') {
          expect(room.enemies).toHaveLength(0);
        }
        for (const enemy of room.enemies) {
          expect(room.decorated.grid.tiles[enemy.y]![enemy.x]).toBe('floor');
          expect(room.decorated.blockedMovement[enemy.y]![enemy.x]).toBe(false);
        }
      }
    }
  });

  it('coloca NPCs amigos solo en salas sin enemigos y sobre suelo libre', () => {
    const allowedArchetypes = new Set([
      'sanctuary',
      'library',
      'warehouse',
      'guarded-treasure',
    ]);
    const seenKinds = new Set<string>();
    for (const seed of SEEDS.slice(0, 80)) {
      for (const floorNumber of [1, 2]) {
        const floor = generateFloor(seed, { floor: floorNumber });
        for (const room of floor.rooms) {
          const npcs = room.decorated.spawns.filter(
            (spawn) => spawn.kind === 'npc',
          );
          if (room.enemies.length > 0) {
            expect(npcs).toHaveLength(0);
          }
          if (room.role === 'shop') {
            expect(npcs).toHaveLength(0);
          }
          for (const npc of npcs) {
            expect(allowedArchetypes.has(room.decorated.archetype.id)).toBe(
              true,
            );
            expect(npc.npcKind).toBeDefined();
            expect(room.decorated.grid.tiles[npc.y]![npc.x]).toBe('floor');
            expect(room.decorated.blockedMovement[npc.y]![npc.x]).toBe(false);
            seenKinds.add(npc.npcKind!);
          }
        }
      }
    }
    expect(seenKinds).toEqual(new Set(['soldier', 'friendly-slime']));
  });

  it('asigna un frame a todas las celdas: suelo y muros', () => {
    for (const seed of SEEDS.slice(0, 30)) {
      const floor = generateFloor(seed);
      for (const room of floor.rooms) {
        const { grid, floorFrames, wallFrames } = room.decorated;
        for (let y = 0; y < grid.height; y++) {
          for (let x = 0; x < grid.width; x++) {
            const isWall = grid.tiles[y]![x] === 'wall';
            expect(isWall ? wallFrames[y]![x]! : floorFrames[y]![x]!).toBeGreaterThanOrEqual(0);
          }
        }
      }
    }
  });

  it('dibuja un mapa ASCII con todas las salas', () => {
    const floor = generateFloor('demo');
    const ascii = floorToAscii(floor);
    expect((ascii.match(/\[/g) ?? []).length).toBe(floor.rooms.length);
    expect(ascii).toContain('[S]');
    expect(ascii).toContain('[B]');
    expect(ascii).toContain('[>]');
  });

  it('rechaza pisos demasiado chicos', () => {
    expect(() => generateFloor('demo', { roomCount: 3 })).toThrow();
  });
});
