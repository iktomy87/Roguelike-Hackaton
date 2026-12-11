import type { Grid, TileCoord } from './types';

export interface AsciiOptions {
  wall?: string;
  floor?: string;
  player?: TileCoord;
}

/** Visualizador ASCII para iterar el generador sin abrir el navegador. */
export function gridToAscii(grid: Grid, options: AsciiOptions = {}): string {
  const wall = options.wall ?? '#';
  const floor = options.floor ?? '.';
  const player = options.player;

  const lines: string[] = [];
  for (let y = 0; y < grid.height; y++) {
    let line = '';
    for (let x = 0; x < grid.width; x++) {
      if (player && player.x === x && player.y === y) {
        line += '@';
      } else {
        line += grid.tiles[y]![x] === 'wall' ? wall : floor;
      }
    }
    lines.push(line);
  }
  return lines.join('\n');
}
