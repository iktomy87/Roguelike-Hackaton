import type { Grid, Tile } from '../types';
import type { CatalogTile } from './types';

function isOpen(grid: Grid, x: number, y: number): boolean {
  const tile: Tile | undefined = grid.tiles[y]?.[x];
  return tile === 'floor' || tile === 'door';
}

/**
 * Elige el frame de cada celda de muro según sus vecinos ortogonales.
 * Devuelve -1 en las celdas que no son muro. Es determinista y no usa RNG.
 *
 * - suelo al sur: frente de ladrillo
 * - suelo al norte / oeste / este: borde con línea hacia el suelo
 * - el resto: relleno oscuro
 */
export function autotileWalls(grid: Grid, wallTile: CatalogTile): number[][] {
  const set = wallTile.wall;
  return grid.tiles.map((row, y) =>
    row.map((tile, x) => {
      if (tile !== 'wall') {
        return -1;
      }
      if (!set) {
        return wallTile.frames[(x * 7 + y * 13) % wallTile.frames.length]!;
      }

      const north = isOpen(grid, x, y - 1);
      const south = isOpen(grid, x, y + 1);
      const west = isOpen(grid, x - 1, y);
      const east = isOpen(grid, x + 1, y);

      if (south) {
        return set.face[(x * 5 + y * 3) % set.face.length]!;
      }
      if (north && west) {
        return set.cornerNW;
      }
      if (north && east) {
        return set.cornerNE;
      }
      if (north) {
        return set.edgeN;
      }
      if (west && !east) {
        return set.edgeW;
      }
      if (east && !west) {
        return set.edgeE;
      }
      return set.fill[(x + y) % set.fill.length]!;
    }),
  );
}
