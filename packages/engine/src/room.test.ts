import { describe, expect, it } from 'vitest';
import {
  createRng,
  deriveSeed,
  generateRoom,
  gridToAscii,
  hashString,
  isInsideRoom,
  roomCenterTile,
} from './index';
import type { Grid, TileCoord } from './types';

const SEEDS = ['demo', 'hackaton', 'bedrock', 'polly', '12345', 'ñandú'];

function countFloors(grid: Grid): number {
  return grid.tiles.flat().filter((tile) => tile === 'floor').length;
}

function reachableFloors(grid: Grid, start: TileCoord): number {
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
      if (seen.has(key) || grid.tiles[next.y]![next.x] !== 'floor') {
        continue;
      }
      seen.add(key);
      queue.push(next);
    }
  }
  return seen.size;
}

describe('prng', () => {
  it('produce la misma secuencia para la misma semilla', () => {
    const a = createRng('demo');
    const b = createRng('demo');
    const first = Array.from({ length: 8 }, () => a.next());
    const second = Array.from({ length: 8 }, () => b.next());
    expect(first).toEqual(second);
  });

  it('produce secuencias distintas para semillas distintas', () => {
    expect(hashString('demo')).not.toBe(hashString('hackaton'));
  });

  it('deriva una semilla estable por piso', () => {
    expect(deriveSeed('demo', 2)).toBe(deriveSeed('demo', 2));
    expect(deriveSeed('demo', 2)).not.toBe(deriveSeed('demo', 3));
  });
});

describe('generateRoom', () => {
  it('es determinista para la misma semilla', () => {
    for (const seed of SEEDS) {
      expect(generateRoom(seed)).toEqual(generateRoom(seed));
    }
  });

  it('siempre tiene un borde completo de muros', () => {
    for (const seed of SEEDS) {
      const { grid } = generateRoom(seed);
      for (let x = 0; x < grid.width; x++) {
        expect(grid.tiles[0]![x]).toBe('wall');
        expect(grid.tiles[grid.height - 1]![x]).toBe('wall');
      }
      for (let y = 0; y < grid.height; y++) {
        expect(grid.tiles[y]![0]).toBe('wall');
        expect(grid.tiles[y]![grid.width - 1]).toBe('wall');
      }
    }
  });

  it('respeta los tamaños configurados y usa solo suelo interior', () => {
    for (const seed of SEEDS) {
      const { grid, room } = generateRoom(seed, {
        minWidth: 6,
        maxWidth: 6,
        minHeight: 4,
        maxHeight: 4,
      });
      expect(room.rect).toEqual({ x: 1, y: 1, w: 6, h: 4 });
      expect(grid.width).toBe(8);
      expect(grid.height).toBe(6);
      expect(countFloors(grid)).toBe(24);
    }
  });

  it('deja todas las baldosas de suelo conectadas', () => {
    for (const seed of SEEDS) {
      const { grid, room } = generateRoom(seed);
      const center = roomCenterTile(room.rect);
      expect(isInsideRoom(room.rect, center.x, center.y)).toBe(true);
      expect(reachableFloors(grid, center)).toBe(countFloors(grid));
    }
  });

  it('devuelve una sala start con el rol y bioma pedidos', () => {
    const { room } = generateRoom('demo', { id: 'inicio', role: 'start', biome: 'crypt' });
    expect(room.id).toBe('inicio');
    expect(room.role).toBe('start');
    expect(room.biome).toBe('crypt');
  });

  it('rechaza rangos de tamaño inválidos', () => {
    expect(() => generateRoom('demo', { minWidth: 10, maxWidth: 4 })).toThrow();
    expect(() => generateRoom('demo', { minHeight: 0 })).toThrow();
  });
});

describe('gridToAscii', () => {
  it('dibuja muros, suelo y la posición del jugador', () => {
    const { grid, room } = generateRoom('demo', {
      minWidth: 3,
      maxWidth: 3,
      minHeight: 2,
      maxHeight: 2,
    });
    const ascii = gridToAscii(grid, { player: roomCenterTile(room.rect) });
    const lines = ascii.split('\n');
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe('#####');
    expect(lines[1]).toBe('#...#');
    expect(lines[2]).toBe('#.@.#');
    expect(lines[3]).toBe('#####');
  });
});
