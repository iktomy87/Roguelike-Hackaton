import type { RandomSource } from '../prng';
import rawCatalog from '../data/tiles.json';
import type { CatalogTile, TileCatalog, TileTag } from './types';

export const TILE_CATALOG = rawCatalog as TileCatalog;

export function validateCatalog(catalog: TileCatalog): void {
  if (catalog.meta.frameCount !== catalog.meta.columns * catalog.meta.rows) {
    throw new Error('El catálogo tiene un frameCount incoherente');
  }

  const ids = new Set<string>();
  for (const tile of catalog.tiles) {
    if (ids.has(tile.id)) {
      throw new Error(`Tile duplicado en el catálogo: ${tile.id}`);
    }
    ids.add(tile.id);

    if (tile.frames.length === 0) {
      throw new Error(`El tile ${tile.id} no tiene frames`);
    }
    if (tile.size.w < 1 || tile.size.h < 1) {
      throw new Error(`El tile ${tile.id} tiene un tamaño inválido`);
    }
    if (
      tile.size.w * tile.size.h > 1 &&
      tile.size.w * tile.size.h !== tile.frames.length
    ) {
      throw new Error(`El tile ${tile.id} no tiene un frame por celda`);
    }
    if (tile.spawnWeight < 0) {
      throw new Error(`El tile ${tile.id} tiene peso negativo`);
    }
    const wallFrames = tile.wall
      ? [
          ...tile.wall.fill,
          ...tile.wall.face,
          tile.wall.edgeN,
          tile.wall.edgeW,
          tile.wall.edgeE,
          tile.wall.cornerNW,
          tile.wall.cornerNE,
        ]
      : [];
    for (const frame of [...tile.frames, ...wallFrames]) {
      if (frame < 0 || frame >= catalog.meta.frameCount) {
        throw new Error(`El tile ${tile.id} referencia el frame ${frame}`);
      }
    }
    if (tile.tags.includes('wall') && (!tile.wall || tile.wall.fill.length === 0 || tile.wall.face.length === 0)) {
      throw new Error(`El muro ${tile.id} necesita un set de autotile`);
    }
  }
}

validateCatalog(TILE_CATALOG);

export function getCatalogTile(catalog: TileCatalog, id: string): CatalogTile {
  const tile = catalog.tiles.find((candidate) => candidate.id === id);
  if (!tile) {
    throw new Error(`Tile desconocido en el catálogo: ${id}`);
  }
  return tile;
}

export function tilesWithTag(
  catalog: TileCatalog,
  tag: TileTag,
): CatalogTile[] {
  return catalog.tiles.filter((tile) => tile.tags.includes(tag));
}

export function pickWeightedTile(
  rng: RandomSource,
  tiles: readonly CatalogTile[],
): CatalogTile {
  if (tiles.length === 0) {
    throw new Error('No hay tiles para elegir');
  }

  const total = tiles.reduce((sum, tile) => sum + tile.spawnWeight, 0);
  if (total <= 0) {
    return rng.pick(tiles);
  }

  let remaining = rng.next() * total;
  for (const tile of tiles) {
    remaining -= tile.spawnWeight;
    if (remaining <= 0) {
      return tile;
    }
  }
  return tiles[tiles.length - 1]!;
}
