import { createRng } from './prng';
import type {
  Biome,
  GeneratedRoom,
  Grid,
  Rect,
  Room,
  RoomExit,
  RoomRole,
  Tile,
  TileCoord,
} from './types';

export interface RoomOptions {
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
  id?: string;
  role?: RoomRole;
  biome?: Biome;
  exits?: RoomExit[];
}

const BORDER = 1;

const DEFAULTS: Required<RoomOptions> = {
  minWidth: 7,
  maxWidth: 11,
  minHeight: 5,
  maxHeight: 8,
  id: 'room-1',
  role: 'start',
  biome: 'dungeon',
  exits: [],
};

/**
 * Genera una única sala rectangular rodeada de muros.
 * Es el bloque base que luego reutilizará el generador de pisos.
 */
export function generateRoom(seed: string, options: RoomOptions = {}): GeneratedRoom {
  const { minWidth, maxWidth, minHeight, maxHeight, id, role, biome, exits } = {
    ...DEFAULTS,
    ...options,
  };

  if (minWidth < 1 || minHeight < 1) {
    throw new Error('Las dimensiones mínimas del interior deben ser mayores que cero');
  }
  if (maxWidth < minWidth || maxHeight < minHeight) {
    throw new Error('Las dimensiones máximas no pueden ser menores que las mínimas');
  }

  const rng = createRng(seed);
  const interiorWidth = rng.int(minWidth, maxWidth);
  const interiorHeight = rng.int(minHeight, maxHeight);

  const width = interiorWidth + BORDER * 2;
  const height = interiorHeight + BORDER * 2;
  const grid = createRoomGrid(width, height, BORDER);

  const room: Room = {
    id,
    rect: { x: BORDER, y: BORDER, w: interiorWidth, h: interiorHeight },
    role,
    biome,
    exits: exits.map((exit) => ({ ...exit })),
    enemies: [],
    items: [],
  };

  return { seed, grid, room };
}

function createRoomGrid(width: number, height: number, border: number): Grid {
  const tiles: Tile[][] = [];
  for (let y = 0; y < height; y++) {
    const row: Tile[] = [];
    for (let x = 0; x < width; x++) {
      const isBorder =
        x < border || y < border || x >= width - border || y >= height - border;
      row.push(isBorder ? 'wall' : 'floor');
    }
    tiles.push(row);
  }
  return { width, height, tiles };
}

/** Centro lógico de la sala en coordenadas de tile. */
export function roomCenterTile(rect: Rect): TileCoord {
  return {
    x: rect.x + Math.floor(rect.w / 2),
    y: rect.y + Math.floor(rect.h / 2),
  };
}

export function isInsideRoom(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && y >= rect.y && x < rect.x + rect.w && y < rect.y + rect.h;
}
