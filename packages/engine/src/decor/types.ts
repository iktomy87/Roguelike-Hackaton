import type { Grid, Room, RoomRole, TileCoord } from '../types';

export type TileTag =
  | 'floor'
  | 'wall'
  | 'pillar'
  | 'light'
  | 'container'
  | 'furniture'
  | 'door'
  | 'decoration';

export type TilePlacement = 'wall_adjacent' | 'corner' | 'center' | 'free';

export type RoomShape = 'rect' | 'L' | 'cross' | 'octagon';

export type Symmetry = 'none' | 'horizontal' | 'vertical' | 'both';

export interface TileSize {
  w: number;
  h: number;
}

/** Piezas de autotile de pared; los números son frames del atlas. */
export interface WallSet {
  /** Relleno oscuro de la masa de muro. */
  fill: number[];
  /** Frente de ladrillo (hay suelo al sur de la celda). */
  face: number[];
  /** Borde superior (hay suelo al norte). */
  edgeN: number;
  /** Borde izquierdo (hay suelo al oeste). */
  edgeW: number;
  /** Borde derecho (hay suelo al este). */
  edgeE: number;
  cornerNW: number;
  cornerNE: number;
}

export interface CatalogTile {
  id: string;
  frames: number[];
  size: TileSize;
  tags: TileTag[];
  placement: TilePlacement;
  blocksMovement: boolean;
  blocksVision: boolean;
  emitsLight: boolean;
  spawnWeight: number;
  wall?: WallSet;
}

export interface CatalogMeta {
  image: string;
  tileSize: number;
  columns: number;
  rows: number;
  frameCount: number;
}

export interface TileCatalog {
  meta: CatalogMeta;
  tiles: CatalogTile[];
}

export interface DecorationRule {
  ids?: readonly string[];
  tags?: readonly TileTag[];
  count: number;
  required: boolean;
  placement?: TilePlacement;
}

export interface ArchetypeDefinition {
  id: string;
  name: string;
  roles: readonly RoomRole[];
  shapes: readonly RoomShape[];
  floorIds: readonly string[];
  wallIds: readonly string[];
  focalIds: readonly string[];
  focalPlacement: TilePlacement;
  structure: readonly DecorationRule[];
  props: readonly DecorationRule[];
  lightIds: readonly string[];
  lightRange: readonly [number, number];
  density: number;
  symmetry: Symmetry;
  enemyRange: readonly [number, number];
}

export interface DecorateOptions {
  shape?: RoomShape;
  archetypeId?: string;
  previousArchetypeId?: string;
  playerStart?: TileCoord;
}

export type FriendlyNpcKind = 'soldier' | 'friendly-slime';

export type SpawnKind =
  | 'player'
  | 'enemy'
  | 'chest'
  | 'npc'
  | 'boss'
  | 'shop'
  | 'exit';

export interface DecorSpawn {
  kind: SpawnKind;
  x: number;
  y: number;
  npcKind?: FriendlyNpcKind;
}

export type DecorLayer = 'structure' | 'prop' | 'light' | 'focal';

export interface PlacedDecor {
  catalogId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  frame: number;
  frames: readonly number[];
  layer: DecorLayer;
  tags: readonly TileTag[];
  blocksMovement: boolean;
  blocksVision: boolean;
  emitsLight: boolean;
}

export interface DoorDecor {
  dir: Room['exits'][number]['dir'];
  x: number;
  y: number;
  approach: readonly TileCoord[];
}

export interface ValidationReport {
  ok: boolean;
  issues: string[];
}

export interface DecoratedRoom {
  seed: string;
  room: Room;
  shape: RoomShape;
  archetype: ArchetypeDefinition;
  grid: Grid;
  floorFrames: number[][];
  wallFrames: number[][];
  decor: PlacedDecor[];
  doors: DoorDecor[];
  spawns: DecorSpawn[];
  focal: TileCoord;
  blockedMovement: boolean[][];
  blockedVision: boolean[][];
  validation: ValidationReport;
}
