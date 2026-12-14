import { describe, expect, it } from 'vitest';
import { ARCHETYPES } from './archetypes';
import { getCatalogTile, TILE_CATALOG } from './catalog';
import { autotileWalls } from './walls';
import type { Grid } from '../types';

describe('catálogo', () => {
  it('todos los ids de los arquetipos existen en el catálogo', () => {
    for (const archetype of ARCHETYPES) {
      const ids = [
        ...archetype.floorIds,
        ...archetype.wallIds,
        ...archetype.focalIds,
        ...archetype.lightIds,
        ...[...archetype.structure, ...archetype.props].flatMap((rule) => rule.ids ?? []),
      ];
      for (const id of ids) {
        expect(() => getCatalogTile(TILE_CATALOG, id), `${archetype.id}: ${id}`).not.toThrow();
      }
    }
  });

  it('los suelos son suelos y los muros tienen set de autotile', () => {
    for (const archetype of ARCHETYPES) {
      for (const id of archetype.floorIds) {
        expect(getCatalogTile(TILE_CATALOG, id).tags).toContain('floor');
      }
      for (const id of archetype.wallIds) {
        expect(getCatalogTile(TILE_CATALOG, id).wall).toBeDefined();
      }
    }
  });

  it('dos tiles distintos no comparten frames, salvo variantes pensadas', () => {
    const owner = new Map<number, string>();
    const shared: string[] = [];
    for (const tile of TILE_CATALOG.tiles) {
      if (tile.tags.includes('wall')) {
        continue;
      }
      for (const frame of tile.frames) {
        const previous = owner.get(frame);
        if (previous !== undefined && previous !== tile.id) {
          shared.push(`${frame}: ${previous} / ${tile.id}`);
        }
        owner.set(frame, tile.id);
      }
    }
    expect(shared).toEqual([]);
  });
});

describe('autotileWalls', () => {
  const wall = getCatalogTile(TILE_CATALOG, 'wall-blue');
  const grid: Grid = {
    width: 5,
    height: 4,
    tiles: [
      ['wall', 'wall', 'wall', 'wall', 'wall'],
      ['wall', 'floor', 'floor', 'floor', 'wall'],
      ['wall', 'floor', 'floor', 'floor', 'wall'],
      ['wall', 'wall', 'wall', 'wall', 'wall'],
    ],
  };

  it('usa frente de ladrillo al norte, bordes laterales y borde superior al sur', () => {
    const frames = autotileWalls(grid, wall);
    const set = wall.wall!;
    expect(set.face).toContain(frames[0]![2]!);
    expect(frames[1]![0]).toBe(set.edgeE);
    expect(frames[1]![4]).toBe(set.edgeW);
    expect(frames[3]![2]).toBe(set.edgeN);
    expect(frames[0]![0]).toBe(set.fill[0]);
    expect(frames[1]![1]).toBe(-1);
  });

  it('es determinista', () => {
    expect(autotileWalls(grid, wall)).toEqual(autotileWalls(grid, wall));
  });
});

describe('orbes', () => {
  it('los orbes son sprites de 2 tiles (orbe + base) y nunca usan frames sueltos', () => {
    const loose = new Set([528, 532, 536, 540]);
    for (const tile of TILE_CATALOG.tiles.filter((t) => t.id.startsWith('orb-'))) {
      expect(tile.size).toEqual({ w: 1, h: 2 });
      expect(tile.frames).toHaveLength(2);
      expect(tile.frames.some((f) => loose.has(f))).toBe(false);
      expect(tile.frames[1]).toBe(tile.frames[0]! + 32);
    }
  });
});
