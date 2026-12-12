import type { TileCoord } from '../types';
import type { DecoratedRoom, PlacedDecor, SpawnKind } from './types';

const SPAWN_SYMBOLS: Record<SpawnKind, string> = {
  player: '@',
  enemy: 'e',
  chest: 'C',
  npc: 'n',
  boss: 'B',
  shop: '$',
  exit: '>',
};

const DECOR_SYMBOLS = {
  light: '*',
  structure: 'O',
  prop: 'x',
  focal: 'F',
} as const;

export function decorAt(
  decorated: DecoratedRoom,
  x: number,
  y: number,
): PlacedDecor | undefined {
  return decorated.decor.find(
    (placed) =>
      x >= placed.x &&
      x < placed.x + placed.w &&
      y >= placed.y &&
      y < placed.y + placed.h,
  );
}

export function renderDecoratedAscii(decorated: DecoratedRoom): string {
  const spawns = new Map<string, SpawnKind>();
  for (const spawn of decorated.spawns) {
    spawns.set(`${spawn.x},${spawn.y}`, spawn.kind);
  }

  const lines: string[] = [];
  for (let y = 0; y < decorated.grid.height; y++) {
    let line = '';
    for (let x = 0; x < decorated.grid.width; x++) {
      const key = `${x},${y}`;
      const spawn = spawns.get(key);
      if (spawn) {
        line += SPAWN_SYMBOLS[spawn];
        continue;
      }

      const symbol = focalOrDecorAt(decorated, x, y);
      if (symbol) {
        line += symbol;
        continue;
      }

      const tile = decorated.grid.tiles[y]![x]!;
      line += tile === 'wall' ? '#' : tile === 'door' ? '+' : '.';
    }
    lines.push(line);
  }
  return lines.join('\n');
}

function focalOrDecorAt(
  decorated: DecoratedRoom,
  x: number,
  y: number,
): string | undefined {
  const placed = decorAt(decorated, x, y);
  if (!placed) {
    return undefined;
  }
  if (placed.layer === 'focal') {
    return 'F';
  }
  return DECOR_SYMBOLS[placed.layer];
}

export function decoratedAsciiWithLegend(decorated: DecoratedRoom): string {
  return `${renderDecoratedAscii(decorated)}\n\n# muro  . suelo  + puerta  @ jugador  e enemigo  B jefe  C cofre  n NPC  $ tienda  > salida  F foco  O estructura  x prop  * luz`;
}

export function nearestFreeCell(
  decorated: DecoratedRoom,
  target: TileCoord,
): TileCoord | undefined {
  let best: TileCoord | undefined;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let y = 0; y < decorated.grid.height; y++) {
    for (let x = 0; x < decorated.grid.width; x++) {
      const tile = decorated.grid.tiles[y]![x]!;
      if (tile === 'wall' || decorated.blockedMovement[y]![x]) {
        continue;
      }
      const current = Math.abs(x - target.x) + Math.abs(y - target.y);
      if (current < bestDistance) {
        bestDistance = current;
        best = { x, y };
      }
    }
  }
  return best;
}
