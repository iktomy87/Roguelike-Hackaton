import type { TileCoord } from './types';

/**
 * Campo de visión por "symmetric shadowcasting" (Albert Ford): simétrico,
 * sin artefactos en esquinas y determinista. Los muros que bloquean la vista
 * también se revelan (para dibujar el borde de la sala), pero no dejan pasar.
 */

export type BlocksVision = (x: number, y: number) => boolean;

export function createBooleanMap(width: number, height: number): boolean[][] {
  return Array.from({ length: height }, () =>
    Array<boolean>(width).fill(false),
  );
}

interface Row {
  depth: number;
  startSlope: number;
  endSlope: number;
}

type Quadrant = 'N' | 'E' | 'S' | 'O';

const roundTiesUp = (n: number): number => Math.floor(n + 0.5);
const roundTiesDown = (n: number): number => Math.ceil(n - 0.5);

export function computeFov(
  width: number,
  height: number,
  blocksVision: BlocksVision,
  origin: TileCoord,
  radius: number,
): boolean[][] {
  const visible = createBooleanMap(width, height);
  const inside = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < width && y < height;
  if (!inside(origin.x, origin.y)) {
    return visible;
  }
  visible[origin.y]![origin.x] = true;
  const radiusSquared = radius * radius + 0.5;

  const transform = (
    quadrant: Quadrant,
    column: number,
    depth: number,
  ): TileCoord => {
    switch (quadrant) {
      case 'N':
        return { x: origin.x + column, y: origin.y - depth };
      case 'S':
        return { x: origin.x + column, y: origin.y + depth };
      case 'E':
        return { x: origin.x + depth, y: origin.y + column };
      default:
        return { x: origin.x - depth, y: origin.y + column };
    }
  };

  const blocked = (tile: TileCoord): boolean =>
    !inside(tile.x, tile.y) || blocksVision(tile.x, tile.y);

  const scan = (quadrant: Quadrant, row: Row): void => {
    if (row.depth > radius) {
      return;
    }
    const minColumn = roundTiesUp(row.depth * row.startSlope);
    const maxColumn = roundTiesDown(row.depth * row.endSlope);
    let previousWall: boolean | null = null;
    let startSlope = row.startSlope;

    for (let column = minColumn; column <= maxColumn; column++) {
      const tile = transform(quadrant, column, row.depth);
      const wall = blocked(tile);
      const symmetric =
        column >= row.depth * startSlope && column <= row.depth * row.endSlope;

      if ((wall || symmetric) && inside(tile.x, tile.y)) {
        const dx = tile.x - origin.x;
        const dy = tile.y - origin.y;
        if (dx * dx + dy * dy <= radiusSquared) {
          visible[tile.y]![tile.x] = true;
        }
      }

      const slope = (2 * column - 1) / (2 * row.depth);
      if (previousWall === true && !wall) {
        startSlope = slope;
      }
      if (previousWall === false && wall) {
        scan(quadrant, {
          depth: row.depth + 1,
          startSlope,
          endSlope: slope,
        });
      }
      previousWall = wall;
    }

    if (previousWall === false) {
      scan(quadrant, {
        depth: row.depth + 1,
        startSlope,
        endSlope: row.endSlope,
      });
    }
  };

  for (const quadrant of ['N', 'E', 'S', 'O'] as const) {
    scan(quadrant, { depth: 1, startSlope: -1, endSlope: 1 });
  }
  return visible;
}

/** Marca como explorado lo visible. Devuelve cuántas celdas nuevas se descubrieron. */
export function mergeExplored(
  explored: boolean[][],
  visible: boolean[][],
): number {
  let discovered = 0;
  for (let y = 0; y < visible.length; y++) {
    const row = visible[y]!;
    const target = explored[y]!;
    for (let x = 0; x < row.length; x++) {
      if (row[x] && !target[x]) {
        target[x] = true;
        discovered++;
      }
    }
  }
  return discovered;
}

/** Radio de visión según el rol de la sala (las salas seguras están iluminadas). */
export function getFovRadius(role: string): number {
  switch (role) {
    case 'start':
    case 'npc':
    case 'shop':
      return 60;
    case 'boss':
      return 13;
    default:
      return 8;
  }
}
