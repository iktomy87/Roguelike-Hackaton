import type {
  Direction,
  GeneratedRoom,
  Grid,
  Room,
  RoomExit,
  Tile,
} from './types';

export interface ArenaOptions {
  doorCount?: 2 | 4;
}

const ARENA_SIZE = 30;
const DOOR_TILES = [14, 15];

const ARENA_LAYOUT: readonly string[] = [
  '##############DD##############',
  '#............................#',
  '#............................#',
  '#............................#',
  '#............................#',
  '#....##................##....#',
  '#....##................##....#',
  '#............................#',
  '#............................#',
  '#............................#',
  '#........####....####........#',
  '#............................#',
  '#............................#',
  '#............................#',
  'D............................D',
  'D............................D',
  '#............................#',
  '#............................#',
  '#............................#',
  '#........####....####........#',
  '#............................#',
  '#............................#',
  '#............................#',
  '#....##................##....#',
  '#....##................##....#',
  '#............................#',
  '#............................#',
  '#............................#',
  '#............................#',
  '##############DD##############',
];

export function generateArena(
  seed: string,
  options: ArenaOptions = {},
): GeneratedRoom {
  const doorCount = options.doorCount ?? 4;
  if (doorCount !== 2 && doorCount !== 4) {
    throw new Error('La sala solo admite 2 o 4 puertas');
  }

  if (ARENA_LAYOUT.length !== ARENA_SIZE) {
    throw new Error('La plantilla de la sala debe tener 30 filas');
  }

  const tiles: Tile[][] = ARENA_LAYOUT.map((row, y) => {
    if (row.length !== ARENA_SIZE) {
      throw new Error(`La fila ${y} debe tener ${ARENA_SIZE} tiles`);
    }
    return [...row].map((tile, x) => parseTile(tile, x, y, doorCount));
  });

  const grid: Grid = { width: ARENA_SIZE, height: ARENA_SIZE, tiles };

  const room: Room = {
    id: 'arena-1',
    rect: { x: 1, y: 1, w: ARENA_SIZE - 2, h: ARENA_SIZE - 2 },
    role: 'start',
    biome: 'dungeon',
    exits: collectExits(grid),
    enemies: [],
    items: [],
  };

  return { seed, grid, room };
}

function parseTile(tile: string, x: number, y: number, doorCount: 2 | 4): Tile {
  if (tile === '#') {
    return 'wall';
  }
  if (tile === '.') {
    return 'floor';
  }
  if (tile === 'D') {
    const isSideDoor = x === 0 || x === ARENA_SIZE - 1;
    return doorCount === 2 && isSideDoor ? 'wall' : 'door';
  }
  throw new Error(`Tile desconocido "${tile}" en (${x}, ${y})`);
}

function collectExits(grid: Grid): RoomExit[] {
  const exits = new Map<Direction, RoomExit>();

  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      if (grid.tiles[y]![x] !== 'door') {
        continue;
      }
      const dir = doorDirection(grid, x, y);
      if (!exits.has(dir)) {
        exits.set(dir, { dir, locked: false });
      }
    }
  }

  return [...exits.values()];
}

function doorDirection(grid: Grid, x: number, y: number): Direction {
  if (y === 0) {
    return 'N';
  }
  if (y === grid.height - 1) {
    return 'S';
  }
  return x === 0 ? 'O' : 'E';
}

export const ARENA_DOOR_TILES = DOOR_TILES;
