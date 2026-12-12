import { describe, expect, it } from 'vitest';
import { generateArena, gridToAscii, roomCenterTile } from './index';
import type { Grid, TileCoord } from './types';

function walkableCount(grid: Grid): number {
  return grid.tiles.flat().filter((tile) => tile !== 'wall').length;
}

function reachableCount(grid: Grid, start: TileCoord): number {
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
      if (next.x < 0 || next.y < 0 || next.x >= grid.width || next.y >= grid.height) {
        continue;
      }
      const key = `${next.x},${next.y}`;
      if (seen.has(key) || grid.tiles[next.y]![next.x] === 'wall') {
        continue;
      }
      seen.add(key);
      queue.push(next);
    }
  }

  return seen.size;
}

describe('generateArena', () => {
  it('crea una sala de 30x30 tiles', () => {
    const { grid } = generateArena('demo');
    expect(grid.width).toBe(30);
    expect(grid.height).toBe(30);
  });

  it('coloca 4 puertas de 2 tiles en los puntos medios de los muros', () => {
    const { grid } = generateArena('demo');

    for (const x of [14, 15]) {
      expect(grid.tiles[0]![x]).toBe('door');
      expect(grid.tiles[29]![x]).toBe('door');
    }
    for (const y of [14, 15]) {
      expect(grid.tiles[y]![0]).toBe('door');
      expect(grid.tiles[y]![29]).toBe('door');
    }
  });

  it('no abre huecos fuera de las puertas', () => {
    const { grid } = generateArena('demo');
    const allowed = new Set([
      '14,0',
      '15,0',
      '14,29',
      '15,29',
      '0,14',
      '0,15',
      '29,14',
      '29,15',
    ]);

    for (let x = 0; x < grid.width; x++) {
      for (const y of [0, 29]) {
        if (grid.tiles[y]![x] === 'door') {
          expect(allowed.has(`${x},${y}`)).toBe(true);
        }
      }
    }
    for (let y = 0; y < grid.height; y++) {
      for (const x of [0, 29]) {
        if (grid.tiles[y]![x] === 'door') {
          expect(allowed.has(`${x},${y}`)).toBe(true);
        }
      }
    }
  });

  it('registra las 4 salidas en las direcciones correctas', () => {
    const { room } = generateArena('demo');
    expect(room.exits.map((exit) => exit.dir).sort()).toEqual(['E', 'N', 'O', 'S']);
    expect(room.exits.every((exit) => !exit.locked)).toBe(true);
  });

  it('permite una variante de 2 puertas sin salidas laterales', () => {
    const { grid, room } = generateArena('demo', { doorCount: 2 });

    expect(room.exits.map((exit) => exit.dir).sort()).toEqual(['N', 'S']);
    expect(grid.tiles[14]![0]).toBe('wall');
    expect(grid.tiles[15]![0]).toBe('wall');
    expect(grid.tiles[14]![29]).toBe('wall');
    expect(grid.tiles[15]![29]).toBe('wall');
  });

  it('deja el centro libre y toda la sala conectada', () => {
    const { grid, room } = generateArena('demo');
    const center = roomCenterTile(room.rect);

    expect(grid.tiles[center.y]![center.x]).toBe('floor');
    expect(reachableCount(grid, center)).toBe(walkableCount(grid));
  });

  it('usa pilares y coberturas como obstáculos interiores', () => {
    const { grid } = generateArena('demo');

    expect(grid.tiles[5]![5]).toBe('wall');
    expect(grid.tiles[5]![6]).toBe('wall');
    expect(grid.tiles[10]![9]).toBe('wall');
    expect(grid.tiles[10]![20]).toBe('wall');
    expect(grid.tiles[14]![14]).toBe('floor');
  });

  it('es determinista para la misma semilla', () => {
    expect(generateArena('demo')).toEqual(generateArena('demo'));
  });

  it('se dibuja en ASCII con puertas visibles', () => {
    const { grid, room } = generateArena('demo');
    const lines = gridToAscii(grid, { player: roomCenterTile(room.rect) }).split('\n');

    expect(lines).toHaveLength(30);
    expect(lines[0]).toBe('##############++##############');
    expect(lines[14]).toBe('+............................+');
    expect(lines[15]).toBe('+..............@.............+');
  });
});
