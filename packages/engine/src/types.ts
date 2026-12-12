export type Tile = 'wall' | 'floor' | 'door';

export type Direction = 'N' | 'S' | 'E' | 'O';

export type RoomRole =
  | 'start'
  | 'combat'
  | 'treasure'
  | 'npc'
  | 'shop'
  | 'boss'
  | 'exit';

export type Biome = 'dungeon' | 'crypt' | 'ruins';

export type EnemyId = string;

export type ItemId = string;

export type NpcId = string;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RoomExit {
  dir: Direction;
  locked: boolean;
}

export interface Room {
  id: string;
  rect: Rect;
  role: RoomRole;
  biome: Biome;
  exits: RoomExit[];
  enemies: EnemyId[];
  items: ItemId[];
  npc?: NpcId;
}

/** Mapa de tiles en filas: `tiles[y][x]`. */
export interface Grid {
  width: number;
  height: number;
  tiles: Tile[][];
}

export interface GeneratedRoom {
  seed: string;
  grid: Grid;
  room: Room;
}

export interface TileCoord {
  x: number;
  y: number;
}
