import type { RandomSource } from '../prng';
import type {
  GeneratedRoom,
  Grid,
  RoomRole,
  Tile,
  TileCoord,
} from '../types';
import {
  ARCHETYPES,
  archetypeById,
  archetypesForRole,
} from './archetypes';
import { getCatalogTile, pickWeightedTile } from './catalog';
import { buildShapeMask, chooseShape, shapeFits } from './shapes';
import { autotileWalls } from './walls';
import type {
  ArchetypeDefinition,
  CatalogTile,
  DecorLayer,
  DecorSpawn,
  DecoratedRoom,
  DecorateOptions,
  DecorationRule,
  DoorDecor,
  FriendlyNpcKind,
  PlacedDecor,
  RoomShape,
  SpawnKind,
  TileCatalog,
  TilePlacement,
  ValidationReport,
} from './types';

interface Placement {
  x: number;
  y: number;
}

interface PlacementGrid {
  width: number;
  height: number;
  tiles: Tile[][];
}

const DIRECTIONS = [
  { dx: 0, dy: -1 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
] as const;

const SIDE_OFFSETS = [0, 1, -1, 2, -2];

const FRIENDLY_NPC_BY_ARCHETYPE: Readonly<Record<string, FriendlyNpcKind>> = {
  sanctuary: 'soldier',
  library: 'friendly-slime',
  warehouse: 'friendly-slime',
  'guarded-treasure': 'soldier',
};

function createGrid(width: number, height: number, fill: Tile): PlacementGrid {
  return {
    width,
    height,
    tiles: Array.from({ length: height }, () =>
      Array.from({ length: width }, () => fill),
    ),
  };
}

function createBooleanGrid(width: number, height: number): boolean[][] {
  return Array.from({ length: height }, () =>
    Array.from({ length: width }, () => false),
  );
}

function createFrameGrid(width: number, height: number): number[][] {
  return Array.from({ length: height }, () =>
    Array.from({ length: width }, () => -1),
  );
}

function shuffled<T>(items: readonly T[], rng: RandomSource): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const value = result[i]!;
    result[i] = result[j]!;
    result[j] = value;
  }
  return result;
}

function distance(a: TileCoord, b: TileCoord): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function isInsideRect(
  x: number,
  y: number,
  rect: { x: number; y: number; w: number; h: number },
): boolean {
  return x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

function insideBounds(
  x: number,
  y: number,
  grid: PlacementGrid,
): boolean {
  return x >= 0 && x < grid.width && y >= 0 && y < grid.height;
}

function isWalkableTile(tile: Tile): boolean {
  return tile === 'floor' || tile === 'door';
}

function ruleMatchesTile(tile: CatalogTile, rule: DecorationRule): boolean {
  if (rule.ids && rule.ids.length > 0 && !rule.ids.includes(tile.id)) {
    return false;
  }
  if (
    rule.tags &&
    rule.tags.length > 0 &&
    !rule.tags.every((tag) => tile.tags.includes(tag))
  ) {
    return false;
  }
  return true;
}

function ruleMatchesPlaced(
  placed: PlacedDecor,
  rule: DecorationRule,
  catalog: TileCatalog,
): boolean {
  try {
    return ruleMatchesTile(getCatalogTile(catalog, placed.catalogId), rule);
  } catch {
    return false;
  }
}

export function chooseArchetype(
  role: RoomRole,
  rng: RandomSource,
  previousArchetypeId?: string,
): ArchetypeDefinition {
  const compatible = archetypesForRole(role);
  const candidates = compatible.length > 0 ? compatible : [...ARCHETYPES];
  const withoutPrevious =
    previousArchetypeId === undefined
      ? candidates
      : candidates.filter((archetype) => archetype.id !== previousArchetypeId);
  return rng.pick(withoutPrevious.length > 0 ? withoutPrevious : candidates);
}

export function decorateFloor(
  rooms: readonly GeneratedRoom[],
  rng: RandomSource,
  catalog: TileCatalog,
  options: DecorateOptions = {},
): DecoratedRoom[] {
  let previousArchetypeId = options.previousArchetypeId;
  return rooms.map((room) => {
    const decorated = decorateRoom(room, rng, catalog, {
      ...options,
      previousArchetypeId,
    });
    previousArchetypeId = decorated.archetype.id;
    return decorated;
  });
}

export function decorateRoom(
  input: GeneratedRoom,
  rng: RandomSource,
  catalog: TileCatalog,
  options: DecorateOptions = {},
): DecoratedRoom {
  const room = input.room;
  const rect = room.rect;

  if (
    rect.x < 1 ||
    rect.y < 1 ||
    rect.w < 1 ||
    rect.h < 1 ||
    rect.x + rect.w >= input.grid.width ||
    rect.y + rect.h >= input.grid.height
  ) {
    throw new Error('La sala no deja un borde de muro utilizable');
  }

  const archetype =
    options.archetypeId === undefined
      ? chooseArchetype(room.role, rng, options.previousArchetypeId)
      : archetypeById(options.archetypeId);

  if (!archetype.roles.includes(room.role)) {
    throw new Error(
      `El arquetipo ${archetype.id} no es compatible con el rol ${room.role}`,
    );
  }

  const shape =
    options.shape ??
    chooseShape(archetype.shapes, rng, rect.w, rect.h);
  if (!archetype.shapes.includes(shape)) {
    throw new Error(
      `El arquetipo ${archetype.id} no admite la forma ${shape}`,
    );
  }
  if (!shapeFits(shape, rect.w, rect.h)) {
    throw new Error(`La forma ${shape} no cabe en la sala`);
  }

  const width = input.grid.width;
  const height = input.grid.height;
  const shapeMask = buildShapeMask(shape, rect.w, rect.h);
  const grid = createGrid(width, height, 'wall');

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!isInsideRect(x, y, rect)) {
        continue;
      }
      const localX = x - rect.x;
      const localY = y - rect.y;
      grid.tiles[y]![x] = shapeMask[localY]![localX] ? 'floor' : 'wall';
    }
  }

  const occupied = createBooleanGrid(width, height);
  const reserved = createBooleanGrid(width, height);
  const blockedMovement = createBooleanGrid(width, height);
  const blockedVision = createBooleanGrid(width, height);
  const floorFrames = createFrameGrid(width, height);
  const wallFrames = createFrameGrid(width, height);
  const decor: PlacedDecor[] = [];
  const doors: DoorDecor[] = [];
  const spawns: DecorSpawn[] = [];
  const spawnOccupied = new Set<string>();

  const floorTiles = archetype.floorIds.map((id) =>
    getCatalogTile(catalog, id),
  );
  const wallTiles = archetype.wallIds.map((id) => getCatalogTile(catalog, id));
  const baseFloor = pickWeightedTile(rng, floorTiles);
  const variantFloor = pickWeightedTile(rng, floorTiles);
  const baseWall = pickWeightedTile(rng, wallTiles);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tile = grid.tiles[y]![x]!;
      if (tile !== 'wall') {
        const floor = rng.next() < 0.15 ? variantFloor : baseFloor;
        floorFrames[y]![x] = rng.pick(floor.frames);
      }
    }
  }

  const sideCounts = new Map<string, number>();
  const approaches: TileCoord[] = [];

  for (const exit of room.exits) {
    const sideIndex = sideCounts.get(exit.dir) ?? 0;
    sideCounts.set(exit.dir, sideIndex + 1);
    const offset = SIDE_OFFSETS[sideIndex] ?? 0;
    const doorX = rect.x + Math.floor(rect.w / 2);
    const doorY = rect.y + Math.floor(rect.h / 2);
    let x = doorX;
    let y = doorY;
    let stepX = 0;
    let stepY = 0;

    if (exit.dir === 'N') {
      x = Math.min(rect.x + rect.w - 2, Math.max(rect.x + 1, doorX + offset));
      y = rect.y - 1;
      stepY = 1;
    } else if (exit.dir === 'S') {
      x = Math.min(rect.x + rect.w - 2, Math.max(rect.x + 1, doorX + offset));
      y = rect.y + rect.h;
      stepY = -1;
    } else if (exit.dir === 'E') {
      x = rect.x + rect.w;
      y = Math.min(rect.y + rect.h - 2, Math.max(rect.y + 1, doorY + offset));
      stepX = -1;
    } else {
      x = rect.x - 1;
      y = Math.min(rect.y + rect.h - 2, Math.max(rect.y + 1, doorY + offset));
      stepX = 1;
    }

    if (!insideBounds(x, y, grid)) {
      throw new Error(`La puerta ${exit.dir} cae fuera de la sala`);
    }

    grid.tiles[y]![x] = 'door';

    const perpendicularX =
      stepY !== 0 ? (x < rect.x + Math.floor(rect.w / 2) ? 1 : -1) : 0;
    const perpendicularY =
      stepX !== 0 ? (y < rect.y + Math.floor(rect.h / 2) ? 1 : -1) : 0;
    const doorApproach: TileCoord[] = [];
    const maxDistance = Math.max(rect.w, rect.h);

    for (let d = 1; d <= maxDistance; d++) {
      const cx = x + stepX * d;
      const cy = y + stepY * d;
      const corridorCells = [
        { x: cx, y: cy },
        { x: cx + perpendicularX, y: cy + perpendicularY },
      ];

      for (const cell of corridorCells) {
        if (!insideBounds(cell.x, cell.y, grid)) {
          continue;
        }
        if (isInsideRect(cell.x, cell.y, rect) && grid.tiles[cell.y]![cell.x] === 'wall') {
          grid.tiles[cell.y]![cell.x] = 'floor';
        }
        if (isInsideRect(cell.x, cell.y, rect) && d <= 2) {
          reserved[cell.y]![cell.x] = true;
        }
      }

      if (isInsideRect(cx, cy, rect)) {
        if (d <= 2) {
          doorApproach.push({ x: cx, y: cy });
        }
        const localX = cx - rect.x;
        const localY = cy - rect.y;
        if (shapeMask[localY]![localX] && d >= 2) {
          break;
        }
      }
    }

    doors.push({ dir: exit.dir, x, y, approach: doorApproach });
    approaches.push(...doorApproach);
  }

  const center: TileCoord = {
    x: rect.x + Math.floor(rect.w / 2),
    y: rect.y + Math.floor(rect.h / 2),
  };

  function walkableAt(x: number, y: number): boolean {
    return (
      insideBounds(x, y, grid) &&
      isWalkableTile(grid.tiles[y]![x]!) &&
      !blockedMovement[y]![x]
    );
  }

  function hasWallNeighbor(x: number, y: number): boolean {
    return DIRECTIONS.some(({ dx, dy }) => {
      const nx = x + dx;
      const ny = y + dy;
      return (
        insideBounds(nx, ny, grid) && grid.tiles[ny]![nx] === 'wall'
      );
    });
  }

  function wallNeighborCount(x: number, y: number): number {
    return DIRECTIONS.reduce((count, { dx, dy }) => {
      const nx = x + dx;
      const ny = y + dy;
      return (
        count +
        (insideBounds(nx, ny, grid) && grid.tiles[ny]![nx] === 'wall' ? 1 : 0)
      );
    }, 0);
  }

  function footprintCells(tile: CatalogTile, x: number, y: number): Placement[] {
    const cells: Placement[] = [];
    for (let yy = 0; yy < tile.size.h; yy++) {
      for (let xx = 0; xx < tile.size.w; xx++) {
        cells.push({ x: x + xx, y: y + yy });
      }
    }
    return cells;
  }

  function canPlace(
    tile: CatalogTile,
    x: number,
    y: number,
    placement: TilePlacement,
  ): boolean {
    const cells = footprintCells(tile, x, y);
    for (const cell of cells) {
      if (!insideBounds(cell.x, cell.y, grid)) {
        return false;
      }
      if (grid.tiles[cell.y]![cell.x] !== 'floor') {
        return false;
      }
      if (occupied[cell.y]![cell.x] || reserved[cell.y]![cell.x]) {
        return false;
      }
    }

    if (placement === 'wall_adjacent') {
      return cells.some((cell) => hasWallNeighbor(cell.x, cell.y));
    }
    if (placement === 'corner') {
      return cells.some((cell) => wallNeighborCount(cell.x, cell.y) >= 2);
    }
    if (placement === 'center') {
      const centerX = x + (tile.size.w - 1) / 2;
      const centerY = y + (tile.size.h - 1) / 2;
      const radius = Math.max(1, Math.floor(Math.min(rect.w, rect.h) / 3));
      return Math.abs(centerX - center.x) + Math.abs(centerY - center.y) <= radius;
    }
    return true;
  }

  function connectivityStart(): TileCoord {
    for (const approach of approaches) {
      if (walkableAt(approach.x, approach.y)) {
        return approach;
      }
    }
    for (let y = rect.y; y < rect.y + rect.h; y++) {
      for (let x = rect.x; x < rect.x + rect.w; x++) {
        if (walkableAt(x, y)) {
          return { x, y };
        }
      }
    }
    throw new Error('No hay ninguna celda transitable');
  }

  function isConnected(start: TileCoord): boolean {
    let total = 0;
    let startCell: TileCoord | undefined;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (walkableAt(x, y)) {
          total++;
          if (!startCell) {
            startCell = { x, y };
          }
        }
      }
    }
    if (!startCell) {
      return false;
    }

    const effectiveStart = walkableAt(start.x, start.y) ? start : startCell;
    const visited = createBooleanGrid(width, height);
    const stack: TileCoord[] = [effectiveStart];
    visited[effectiveStart.y]![effectiveStart.x] = true;
    let visitedCount = 0;

    while (stack.length > 0) {
      const current = stack.pop()!;
      visitedCount++;
      for (const { dx, dy } of DIRECTIONS) {
        const nx = current.x + dx;
        const ny = current.y + dy;
        if (
          insideBounds(nx, ny, grid) &&
          !visited[ny]![nx] &&
          walkableAt(nx, ny)
        ) {
          visited[ny]![nx] = true;
          stack.push({ x: nx, y: ny });
        }
      }
    }

    return visitedCount === total;
  }

  function tryPlace(
    tile: CatalogTile,
    x: number,
    y: number,
    placement: TilePlacement,
    layer: DecorLayer,
  ): Placement | undefined {
    if (!canPlace(tile, x, y, placement)) {
      return undefined;
    }

    const cells = footprintCells(tile, x, y);
    const frames =
      tile.size.w * tile.size.h === 1 ? [rng.pick(tile.frames)] : tile.frames;
    const placed: PlacedDecor = {
      catalogId: tile.id,
      x,
      y,
      w: tile.size.w,
      h: tile.size.h,
      frame: frames[0]!,
      frames,
      layer,
      tags: tile.tags,
      blocksMovement: tile.blocksMovement,
      blocksVision: tile.blocksVision,
      emitsLight: tile.emitsLight,
    };

    for (const cell of cells) {
      occupied[cell.y]![cell.x] = true;
      blockedMovement[cell.y]![cell.x] = tile.blocksMovement;
      blockedVision[cell.y]![cell.x] = tile.blocksVision;
    }
    decor.push(placed);

    if (tile.blocksMovement && !isConnected(connectivityStart())) {
      decor.pop();
      for (const cell of cells) {
        occupied[cell.y]![cell.x] = false;
        blockedMovement[cell.y]![cell.x] = false;
        blockedVision[cell.y]![cell.x] = false;
      }
      return undefined;
    }

    return { x, y };
  }

  function placementsFor(
    tile: CatalogTile,
    placement: TilePlacement,
  ): Placement[] {
    const placements: Placement[] = [];
    for (let y = rect.y; y <= rect.y + rect.h - tile.size.h; y++) {
      for (let x = rect.x; x <= rect.x + rect.w - tile.size.w; x++) {
        placements.push({ x, y });
      }
    }
    return shuffled(placements, rng);
  }

  function placeAny(
    tile: CatalogTile,
    placement: TilePlacement,
    layer: DecorLayer,
    relaxPlacement = false,
  ): Placement | undefined {
    for (const candidate of placementsFor(tile, placement)) {
      const placed = tryPlace(tile, candidate.x, candidate.y, placement, layer);
      if (placed) {
        return placed;
      }
    }
    if (relaxPlacement && placement !== 'free') {
      for (const candidate of placementsFor(tile, 'free')) {
        const placed = tryPlace(tile, candidate.x, candidate.y, 'free', layer);
        if (placed) {
          return placed;
        }
      }
    }
    return undefined;
  }

  function mirrorPlacements(placed: Placement, tile: CatalogTile): Placement[] {
    const mirrors: Placement[] = [];
    const horizontalX = rect.x + rect.w - (placed.x - rect.x) - tile.size.w;
    const verticalY = rect.y + rect.h - (placed.y - rect.y) - tile.size.h;
    if (archetype.symmetry === 'horizontal' || archetype.symmetry === 'both') {
      mirrors.push({ x: horizontalX, y: placed.y });
    }
    if (archetype.symmetry === 'vertical' || archetype.symmetry === 'both') {
      mirrors.push({ x: placed.x, y: verticalY });
    }
    if (archetype.symmetry === 'both') {
      mirrors.push({ x: horizontalX, y: verticalY });
    }
    return mirrors;
  }

  function placeRule(rule: DecorationRule, layer: DecorLayer): number {
    const ruleTiles = catalog.tiles.filter((tile) =>
      ruleMatchesTile(tile, rule),
    );
    if (ruleTiles.length === 0) {
      if (rule.required) {
        throw new Error(`No hay tiles para una regla obligatoria de ${archetype.id}`);
      }
      return 0;
    }

    let placedCount = 0;
    let attempts = 0;
    const maxAttempts = Math.max(rule.count * 30, 30);

    while (placedCount < rule.count && attempts < maxAttempts) {
      attempts++;
      const tile = pickWeightedTile(rng, ruleTiles);
      const placement = rule.placement ?? tile.placement;
      const placed = placeAny(tile, placement, layer, rule.required);
      if (!placed) {
        continue;
      }
      placedCount++;

      if (archetype.symmetry !== 'none' && placedCount < rule.count) {
        for (const mirror of mirrorPlacements(placed, tile)) {
          if (placedCount >= rule.count) {
            break;
          }
          const mirrored = tryPlace(tile, mirror.x, mirror.y, placement, layer);
          if (mirrored) {
            placedCount++;
          }
        }
      }
    }

    if (rule.required && placedCount < rule.count) {
      throw new Error(
        `No se pudo colocar la regla obligatoria de ${archetype.id}: ${rule.count} unidades`,
      );
    }
    return placedCount;
  }

  function spawnAt(
    kind: SpawnKind,
    position: TileCoord,
    npcKind?: FriendlyNpcKind,
  ): void {
    const key = `${position.x},${position.y}`;
    if (spawnOccupied.has(key)) {
      return;
    }
    spawnOccupied.add(key);
    spawns.push({
      kind,
      x: position.x,
      y: position.y,
      ...(npcKind ? { npcKind } : {}),
    });
  }

  function nearestWalkable(target: TileCoord): TileCoord | undefined {
    let best: TileCoord | undefined;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!walkableAt(x, y)) {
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

  const lightTiles = archetype.lightIds.map((id) => getCatalogTile(catalog, id));
  const lightCount = rng.int(archetype.lightRange[0], archetype.lightRange[1]);
  for (let i = 0; i < lightCount; i++) {
    const tile = pickWeightedTile(rng, lightTiles);
    placeAny(tile, tile.placement, 'light', true);
  }

  const focalIds = room.role === 'treasure' ? ['chest'] : archetype.focalIds;
  const focalTile = pickWeightedTile(
    rng,
    focalIds.map((id) => getCatalogTile(catalog, id)),
  );
  const focalPlacement = placeAny(
    focalTile,
    archetype.focalPlacement,
    'focal',
    true,
  );
  if (!focalPlacement) {
    throw new Error(`No se pudo colocar el foco de ${archetype.id}`);
  }

  for (const rule of archetype.structure) {
    placeRule(rule, 'structure');
  }
  for (const rule of archetype.props) {
    placeRule(rule, 'prop');
  }

  const playerStart =
    options.playerStart !== undefined && walkableAt(options.playerStart.x, options.playerStart.y)
      ? options.playerStart
      : approaches.find((approach) => walkableAt(approach.x, approach.y)) ??
        nearestWalkable(center);

  if (!playerStart) {
    throw new Error('No se encontró un inicio válido para el jugador');
  }
  spawnAt('player', playerStart);

  const npcOrigin: TileCoord = playerStart;
  const npcAnchor: TileCoord = focalPlacement;

  function friendlyNpcSpot(): TileCoord | undefined {
    let best: TileCoord | undefined;
    let bestScore = Number.POSITIVE_INFINITY;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!walkableAt(x, y)) {
          continue;
        }
        if (occupied[y]![x] || reserved[y]![x]) {
          continue;
        }
        const cell = { x, y };
        if (spawnOccupied.has(`${x},${y}`)) {
          continue;
        }
        if (distance(cell, npcOrigin) < 2) {
          continue;
        }
        const focalDistance = distance(cell, npcAnchor);
        if (focalDistance < 2) {
          continue;
        }
        const doorPenalty = doors.some((door) => distance(cell, door) < 2)
          ? 10
          : 0;
        let clearancePenalty = 0;
        for (let dy = -2; dy <= 0; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) {
              continue;
            }
            const nx = x + dx;
            const ny = y + dy;
            if (
              !walkableAt(nx, ny) ||
              occupied[ny]?.[nx] ||
              reserved[ny]?.[nx] ||
              spawnOccupied.has(`${nx},${ny}`)
            ) {
              clearancePenalty += 5;
            }
          }
        }
        const score =
          Math.abs(focalDistance - 3) + doorPenalty + clearancePenalty;
        if (score < bestScore) {
          bestScore = score;
          best = cell;
        }
      }
    }
    return best;
  }

  if (room.role === 'boss') {
    const bossSpot = nearestWalkable(focalPlacement);
    if (bossSpot) {
      spawnAt('boss', bossSpot);
    }
  }
  if (room.role === 'treasure') {
    spawnAt('chest', focalPlacement);
  }
  if (room.role === 'shop') {
    const shopSpot = nearestWalkable(focalPlacement);
    if (shopSpot) {
      spawnAt('shop', shopSpot);
    }
  }
  if (room.role === 'exit') {
    const exitSpot =
      approaches.find(
        (approach) =>
          walkableAt(approach.x, approach.y) &&
          (approach.x !== playerStart.x || approach.y !== playerStart.y),
      ) ?? nearestWalkable(center);
    if (exitSpot) {
      spawnAt('exit', exitSpot);
    }
  }

  const enemyCount =
    room.role === 'boss' ? 0 : rng.int(archetype.enemyRange[0], archetype.enemyRange[1]);
  const enemyCandidates: TileCoord[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!walkableAt(x, y) || reserved[y]![x]) {
        continue;
      }
      const cell = { x, y };
      if (distance(cell, playerStart) < 3) {
        continue;
      }
      if (doors.some((door) => distance(cell, door) < 2)) {
        continue;
      }
      enemyCandidates.push(cell);
    }
  }

  for (const candidate of shuffled(enemyCandidates, rng)) {
    if (spawns.filter((spawn) => spawn.kind === 'enemy').length >= enemyCount) {
      break;
    }
    const key = `${candidate.x},${candidate.y}`;
    if (spawnOccupied.has(key)) {
      continue;
    }
    spawnAt('enemy', candidate);
  }

  const npcKind =
    room.role === 'shop'
      ? undefined
      : FRIENDLY_NPC_BY_ARCHETYPE[archetype.id];
  const placedEnemies = spawns.some((spawn) => spawn.kind === 'enemy');
  if (npcKind && !placedEnemies) {
    const npcSpot = friendlyNpcSpot();
    if (npcSpot) {
      spawnAt('npc', npcSpot, npcKind);
    }
  }

  // Los corredores de las puertas convierten muros en suelo después de elegir
  // frames: se completan aquí y los muros se calculan con la grilla final.
  const finalWalls = autotileWalls(grid, baseWall);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      wallFrames[y]![x] = finalWalls[y]![x]!;
      if (grid.tiles[y]![x] !== 'wall' && floorFrames[y]![x]! < 0) {
        floorFrames[y]![x] = rng.pick(baseFloor.frames);
      }
    }
  }

  const result: DecoratedRoom = {
    seed: input.seed,
    room,
    shape,
    archetype,
    grid,
    floorFrames,
    wallFrames,
    decor,
    doors,
    spawns,
    focal: focalPlacement,
    blockedMovement,
    blockedVision,
    validation: { ok: true, issues: [] },
  };

  const validation = validateDecoratedRoom(result, catalog);
  if (!validation.ok) {
    throw new Error(
      `La decoración no supera la validación:\n${validation.issues.join('\n')}`,
    );
  }
  result.validation = validation;
  return result;
}

export function validateDecoratedRoom(
  decorated: DecoratedRoom,
  catalog: TileCatalog,
): ValidationReport {
  const issues: string[] = [];
  const { grid, room } = decorated;
  const rect = room.rect;

  if (grid.width < 3 || grid.height < 3) {
    issues.push('La rejilla es demasiado pequeña');
  }

  for (let x = 0; x < grid.width; x++) {
    for (const y of [0, grid.height - 1]) {
      const tile = grid.tiles[y]?.[x];
      if (tile !== 'wall' && tile !== 'door') {
        issues.push(`El borde (${x},${y}) no es muro ni puerta`);
      }
    }
  }
  for (let y = 0; y < grid.height; y++) {
    for (const x of [0, grid.width - 1]) {
      const tile = grid.tiles[y]?.[x];
      if (tile !== 'wall' && tile !== 'door') {
        issues.push(`El borde (${x},${y}) no es muro ni puerta`);
      }
    }
  }

  const decorCells = new Set<string>();
  for (const placed of decorated.decor) {
    if (
      placed.x < 0 ||
      placed.y < 0 ||
      placed.x + placed.w > grid.width ||
      placed.y + placed.h > grid.height
    ) {
      issues.push(`El decorado ${placed.catalogId} está fuera de la rejilla`);
      continue;
    }
    try {
      getCatalogTile(catalog, placed.catalogId);
    } catch {
      issues.push(`El decorado ${placed.catalogId} no existe en el catálogo`);
    }
    for (let yy = 0; yy < placed.h; yy++) {
      for (let xx = 0; xx < placed.w; xx++) {
        const key = `${placed.x + xx},${placed.y + yy}`;
        if (decorCells.has(key)) {
          issues.push(`Hay decorados solapados en ${key}`);
        }
        decorCells.add(key);
      }
    }
  }

  const player = decorated.spawns.find((spawn) => spawn.kind === 'player');
  if (!player) {
    issues.push('No hay spawn de jugador');
  } else if (
    !isWalkableTile(grid.tiles[player.y]?.[player.x] ?? 'wall') ||
    decorated.blockedMovement[player.y]?.[player.x]
  ) {
    issues.push('El jugador aparece en una celda bloqueada');
  }

  for (const door of decorated.doors) {
    if (grid.tiles[door.y]?.[door.x] !== 'door') {
      issues.push(`La puerta ${door.dir} no está marcada como puerta`);
    }
    if (door.approach.length < 2) {
      issues.push(`La puerta ${door.dir} no tiene 2 celdas de aproximación`);
    }
    for (const approach of door.approach) {
      if (
        !isWalkableTile(grid.tiles[approach.y]?.[approach.x] ?? 'wall') ||
        decorated.blockedMovement[approach.y]?.[approach.x]
      ) {
        issues.push(
          `La aproximación de la puerta ${door.dir} está bloqueada en (${approach.x},${approach.y})`,
        );
      }
    }
  }

  const rules = [...decorated.archetype.structure, ...decorated.archetype.props];
  for (const rule of rules) {
    if (!rule.required) {
      continue;
    }
    const count = decorated.decor.filter((placed) =>
      ruleMatchesPlaced(placed, rule, catalog),
    ).length;
    if (count < rule.count) {
      issues.push(
        `Faltan elementos obligatorios de ${decorated.archetype.id}: ${count}/${rule.count}`,
      );
    }
  }

  const doorPositions = decorated.doors.map((door) => ({ x: door.x, y: door.y }));
  for (const spawn of decorated.spawns) {
    if (spawn.kind === 'chest' || spawn.kind === 'boss') {
      continue;
    }
    if (
      !isWalkableTile(grid.tiles[spawn.y]?.[spawn.x] ?? 'wall') ||
      decorated.blockedMovement[spawn.y]?.[spawn.x]
    ) {
      issues.push(`El spawn ${spawn.kind} está bloqueado en (${spawn.x},${spawn.y})`);
    }
    if (
      spawn.kind === 'enemy' &&
      player &&
      distance(spawn, player) < 2
    ) {
      issues.push(`El enemigo en (${spawn.x},${spawn.y}) está demasiado cerca del jugador`);
    }
    if (spawn.kind === 'enemy' && doorPositions.some((door) => distance(spawn, door) < 2)) {
      issues.push(`El enemigo en (${spawn.x},${spawn.y}) está demasiado cerca de una puerta`);
    }
  }

  const totalWalkable = grid.tiles.reduce(
    (sum, row, y) =>
      sum +
      row.reduce(
        (rowSum, tile, x) =>
          rowSum +
          (isWalkableTile(tile) && !decorated.blockedMovement[y]![x] ? 1 : 0),
        0,
      ),
    0,
  );
  let reachable = 0;
  if (player) {
    const visited = createBooleanGrid(grid.width, grid.height);
    const stack: TileCoord[] = [player];
    visited[player.y]![player.x] = true;
    while (stack.length > 0) {
      const current = stack.pop()!;
      reachable++;
      for (const { dx, dy } of DIRECTIONS) {
        const nx = current.x + dx;
        const ny = current.y + dy;
        if (
          nx >= 0 &&
          ny >= 0 &&
          nx < grid.width &&
          ny < grid.height &&
          !visited[ny]![nx] &&
          isWalkableTile(grid.tiles[ny]![nx]!) &&
          !decorated.blockedMovement[ny]![nx]
        ) {
          visited[ny]![nx] = true;
          stack.push({ x: nx, y: ny });
        }
      }
    }
  }
  if (reachable !== totalWalkable) {
    issues.push(
      `Hay zonas no conectadas: ${reachable}/${totalWalkable} celdas alcanzables`,
    );
  }

  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      if (grid.tiles[y]?.[x] === undefined) {
        issues.push(`La sala usa una celda fuera de la rejilla en (${x},${y})`);
      }
    }
  }

  return { ok: issues.length === 0, issues };
}
