import { createRng, deriveSeed, type RandomSource } from './prng';
import { generateRoom } from './room';
import { TILE_CATALOG } from './decor/catalog';
import { archetypesForRole } from './decor/archetypes';
import { decorateRoom } from './decor/decorate';
import type { DecoratedRoom, DoorDecor, TileCatalog } from './decor/types';
import type { Biome, Direction, RoomRole, TileCoord } from './types';

export type FloorEnemyKind = 'slime' | 'skeleton';

export interface FloorEnemy {
  kind: FloorEnemyKind;
  x: number;
  y: number;
}

export interface FloorRoom {
  id: string;
  role: RoomRole;
  /** Celda en la grilla gruesa del piso (no son tiles). */
  cell: TileCoord;
  /** Distancia en salas desde el inicio. */
  depth: number;
  /** Sala desde la que se descubrió en el recorrido (undefined en el inicio). */
  parentId?: string;
  decorated: DecoratedRoom;
  enemies: FloorEnemy[];
}

export interface FloorConnection {
  from: string;
  fromDir: Direction;
  to: string;
  toDir: Direction;
}

export interface Floor {
  seed: string;
  floor: number;
  rooms: FloorRoom[];
  connections: FloorConnection[];
  startRoomId: string;
  bossRoomId: string;
  exitRoomId: string;
  /** Tamaño de la grilla gruesa usada para el diseño. */
  columns: number;
  rows: number;
}

export interface FloorOptions {
  /** Número de piso, empieza en 1. Sube la cantidad de salas y de esqueletos. */
  floor?: number;
  columns?: number;
  rows?: number;
  roomCount?: number;
  /** Probabilidad de abrir una conexión extra entre salas vecinas. */
  loopChance?: number;
  maxAttempts?: number;
  catalog?: TileCatalog;
}

export interface FloorTransition {
  connection: FloorConnection;
  room: FloorRoom;
  door: DoorDecor;
  spawn: TileCoord;
}

const DIRECTIONS: readonly { dir: Direction; dx: number; dy: number }[] = [
  { dir: 'N', dx: 0, dy: -1 },
  { dir: 'E', dx: 1, dy: 0 },
  { dir: 'S', dx: 0, dy: 1 },
  { dir: 'O', dx: -1, dy: 0 },
];

const OPPOSITE: Readonly<Record<Direction, Direction>> = {
  N: 'S',
  S: 'N',
  E: 'O',
  O: 'E',
};

interface SizeRange {
  minWidth: number;
  maxWidth: number;
  minHeight: number;
  maxHeight: number;
}

/** Todas las salas son de 15x11 o más: con menos, el decorador puede no caber. */
const SIZE_BY_ROLE: Readonly<Record<RoomRole, SizeRange>> = {
  start: { minWidth: 15, maxWidth: 19, minHeight: 11, maxHeight: 13 },
  combat: { minWidth: 17, maxWidth: 25, minHeight: 11, maxHeight: 15 },
  treasure: { minWidth: 15, maxWidth: 19, minHeight: 11, maxHeight: 13 },
  npc: { minWidth: 15, maxWidth: 21, minHeight: 11, maxHeight: 15 },
  shop: { minWidth: 15, maxWidth: 21, minHeight: 11, maxHeight: 15 },
  boss: { minWidth: 25, maxWidth: 29, minHeight: 17, maxHeight: 21 },
  exit: { minWidth: 15, maxWidth: 17, minHeight: 11, maxHeight: 13 },
};

const DECORATION_RETRIES = 10;

interface Layout {
  cells: TileCoord[];
  /** Pares (origen, destino) de índices de `cells` conectados. */
  edges: [number, number][];
  startIndex: number;
  bossIndex: number;
  exitIndex: number;
  roles: RoomRole[];
  depths: number[];
}

function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

function edgeKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

function biomeForFloor(floor: number): Biome {
  if (floor <= 2) {
    return 'dungeon';
  }
  return floor <= 4 ? 'crypt' : 'ruins';
}

function bfsDepths(count: number, edges: readonly [number, number][], from: number): number[] {
  const adjacency = Array.from({ length: count }, () => [] as number[]);
  for (const [a, b] of edges) {
    adjacency[a]!.push(b);
    adjacency[b]!.push(a);
  }
  const depths = Array.from({ length: count }, () => -1);
  depths[from] = 0;
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head]!;
    for (const next of adjacency[current]!) {
      if (depths[next] === -1) {
        depths[next] = depths[current]! + 1;
        queue.push(next);
      }
    }
  }
  return depths;
}

/**
 * Árbol de salas sobre una grilla gruesa: crecimiento aleatorio, salida en la
 * hoja más lejana y jefe como única puerta hacia ella. Después se agregan
 * ciclos, nunca hacia la sala de salida.
 */
function buildLayout(
  rng: RandomSource,
  columns: number,
  rows: number,
  roomCount: number,
  loopChance: number,
): Layout | undefined {
  const cells: TileCoord[] = [
    { x: rng.int(0, columns - 1), y: rng.int(0, rows - 1) },
  ];
  const index = new Map<string, number>([[cellKey(cells[0]!.x, cells[0]!.y), 0]]);
  const treeEdges: [number, number][] = [];

  while (cells.length < roomCount) {
    const frontier: { from: number; x: number; y: number }[] = [];
    cells.forEach((cell, from) => {
      for (const { dx, dy } of DIRECTIONS) {
        const x = cell.x + dx;
        const y = cell.y + dy;
        if (x >= 0 && y >= 0 && x < columns && y < rows && !index.has(cellKey(x, y))) {
          frontier.push({ from, x, y });
        }
      }
    });
    if (frontier.length === 0) {
      return undefined;
    }
    const pick = rng.pick(frontier);
    const created = cells.length;
    cells.push({ x: pick.x, y: pick.y });
    index.set(cellKey(pick.x, pick.y), created);
    treeEdges.push([pick.from, created]);
  }

  const startIndex = 0;
  const treeDepths = bfsDepths(cells.length, treeEdges, startIndex);
  const degree = Array.from({ length: cells.length }, () => 0);
  for (const [a, b] of treeEdges) {
    degree[a]!++;
    degree[b]!++;
  }

  const leaves = cells
    .map((_, i) => i)
    .filter((i) => i !== startIndex && degree[i] === 1);
  const farthest = Math.max(...leaves.map((i) => treeDepths[i]!), -1);
  if (farthest < 3) {
    return undefined;
  }
  const exitIndex = rng.pick(leaves.filter((i) => treeDepths[i] === farthest));
  const bossEdge = treeEdges.find(([a, b]) => a === exitIndex || b === exitIndex)!;
  const bossIndex = bossEdge[0] === exitIndex ? bossEdge[1] : bossEdge[0];

  const edges = [...treeEdges];
  const known = new Set(edges.map(([a, b]) => edgeKey(a, b)));
  cells.forEach((cell, a) => {
    for (const { dx, dy } of DIRECTIONS) {
      const b = index.get(cellKey(cell.x + dx, cell.y + dy));
      if (b === undefined || b < a || known.has(edgeKey(a, b))) {
        continue;
      }
      if (a === exitIndex || b === exitIndex) {
        continue;
      }
      // El jefe nunca queda pegado al inicio, ni siquiera por un atajo.
      const startToBoss =
        (a === startIndex && b === bossIndex) ||
        (b === startIndex && a === bossIndex);
      if (startToBoss) {
        continue;
      }
      if (rng.next() < loopChance) {
        edges.push([b, a]);
        known.add(edgeKey(a, b));
      }
    }
  });

  const depths = bfsDepths(cells.length, edges, startIndex);
  const roles = assignRoles(rng, cells.length, edges, depths, {
    startIndex,
    bossIndex,
    exitIndex,
  });

  return { cells, edges, startIndex, bossIndex, exitIndex, roles, depths };
}

function assignRoles(
  rng: RandomSource,
  count: number,
  edges: readonly [number, number][],
  depths: readonly number[],
  fixed: { startIndex: number; bossIndex: number; exitIndex: number },
): RoomRole[] {
  const roles: RoomRole[] = Array.from({ length: count }, () => 'combat');
  roles[fixed.startIndex] = 'start';
  roles[fixed.bossIndex] = 'boss';
  roles[fixed.exitIndex] = 'exit';

  const degree = Array.from({ length: count }, () => 0);
  for (const [a, b] of edges) {
    degree[a]!++;
    degree[b]!++;
  }

  const free = (): number[] =>
    roles.map((role, i) => (role === 'combat' ? i : -1)).filter((i) => i >= 0);
  const farthestFirst = (a: number, b: number): number => depths[b]! - depths[a]!;

  const treasureCount = count >= 10 ? 2 : 1;
  for (let n = 0; n < treasureCount; n++) {
    const candidates = free();
    const deadEnds = candidates.filter((i) => degree[i] === 1);
    const pool = (deadEnds.length > 0 ? deadEnds : candidates).sort(farthestFirst);
    if (pool.length > 0) {
      roles[pool[0]!] = 'treasure';
    }
  }

  const middle = free().filter((i) => depths[i]! >= 1);
  if (middle.length > 0) {
    roles[rng.pick(middle)] = 'npc';
  }
  if (count >= 10) {
    const rest = free().filter((i) => depths[i]! >= 1);
    if (rest.length > 1) {
      roles[rng.pick(rest)] = 'shop';
    }
  }
  return roles;
}

function decorateWithRetry(
  seed: string,
  id: string,
  role: RoomRole,
  biome: Biome,
  exits: { dir: Direction; locked: boolean }[],
  previousArchetypeId: string | undefined,
  catalog: TileCatalog,
): DecoratedRoom {
  let lastError: unknown;
  for (let attempt = 0; attempt < DECORATION_RETRIES; attempt++) {
    try {
      const generated = generateRoom(`${seed}:${id}:gen:${attempt}`, {
        id,
        role,
        biome,
        exits,
        ...SIZE_BY_ROLE[role],
      });
      return decorateRoom(
        generated,
        createRng(`${seed}:${id}:decor:${attempt}`),
        catalog,
        { previousArchetypeId },
      );
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(
    `No se pudo decorar la sala ${id} (${role}): ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`,
  );
}

function chooseEnemies(
  decorated: DecoratedRoom,
  rng: RandomSource,
  floor: number,
  depth: number,
): FloorEnemy[] {
  if (decorated.room.role === 'exit' || decorated.room.role === 'start') {
    return [];
  }
  const skeletonChance = Math.min(0.7, 0.25 + 0.08 * (floor - 1) + 0.04 * depth);
  return decorated.spawns
    .filter((spawn) => spawn.kind === 'enemy')
    .map((spawn) => ({
      kind: rng.next() < skeletonChance ? 'skeleton' : 'slime',
      x: spawn.x,
      y: spawn.y,
    }));
}

/**
 * Genera un piso completo: grafo de salas conectadas por puertas alineadas,
 * cada una decorada con el catálogo. Es determinista para (semilla, piso).
 */
export function generateFloor(seed: string, options: FloorOptions = {}): Floor {
  const floorNumber = options.floor ?? 1;
  const columns = options.columns ?? 4;
  const rows = options.rows ?? 3;
  const roomCount = Math.min(
    columns * rows,
    options.roomCount ?? 8 + floorNumber,
  );
  const loopChance = options.loopChance ?? 0.3;
  const maxAttempts = options.maxAttempts ?? 25;
  const catalog = options.catalog ?? TILE_CATALOG;

  if (roomCount < 5) {
    throw new Error('Un piso necesita al menos 5 salas');
  }

  const floorSeed = deriveSeed(seed, floorNumber);
  let lastError: unknown = new Error('No se pudo armar el diseño del piso');

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const attemptSeed = `${floorSeed}:attempt:${attempt}`;
    const layout = buildLayout(
      createRng(`${attemptSeed}:layout`),
      columns,
      rows,
      roomCount,
      loopChance,
    );
    if (!layout) {
      continue;
    }
    try {
      return buildFloor(seed, floorNumber, attemptSeed, layout, columns, rows, catalog);
    } catch (error) {
      lastError = error;
    }
  }

  throw new Error(
    `No se pudo generar el piso ${floorNumber} de "${seed}": ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`,
  );
}

function buildFloor(
  seed: string,
  floorNumber: number,
  attemptSeed: string,
  layout: Layout,
  columns: number,
  rows: number,
  catalog: TileCatalog,
): Floor {
  const ids = layout.cells.map((_, i) => `R${i + 1}`);
  const connections: FloorConnection[] = [];
  const exitsByRoom = ids.map(() => [] as { dir: Direction; locked: boolean }[]);

  for (const [a, b] of layout.edges) {
    const from = layout.cells[a]!;
    const to = layout.cells[b]!;
    const step = DIRECTIONS.find(
      ({ dx, dy }) => from.x + dx === to.x && from.y + dy === to.y,
    );
    if (!step) {
      throw new Error('Se conectaron salas que no son vecinas');
    }
    connections.push({
      from: ids[a]!,
      fromDir: step.dir,
      to: ids[b]!,
      toDir: OPPOSITE[step.dir],
    });
    exitsByRoom[a]!.push({ dir: step.dir, locked: false });
    exitsByRoom[b]!.push({ dir: OPPOSITE[step.dir], locked: false });
  }

  const adjacency = ids.map(() => [] as number[]);
  for (const [a, b] of layout.edges) {
    adjacency[a]!.push(b);
    adjacency[b]!.push(a);
  }

  const biome = biomeForFloor(floorNumber);
  const rooms: FloorRoom[] = [];
  const decoratedByIndex = new Map<number, FloorRoom>();
  const visited = new Set<number>([layout.startIndex]);
  const queue: { index: number; parent?: number }[] = [{ index: layout.startIndex }];

  for (let head = 0; head < queue.length; head++) {
    const { index, parent } = queue[head]!;
    const id = ids[index]!;
    const role = layout.roles[index]!;
    const parentRoom = parent === undefined ? undefined : decoratedByIndex.get(parent);
    const decorated = decorateWithRetry(
      attemptSeed,
      id,
      role,
      biome,
      exitsByRoom[index]!,
      parentRoom?.decorated.archetype.id,
      catalog,
    );
    const depth = layout.depths[index]!;
    const room: FloorRoom = {
      id,
      role,
      cell: layout.cells[index]!,
      depth,
      ...(parentRoom ? { parentId: parentRoom.id } : {}),
      decorated,
      enemies: chooseEnemies(
        decorated,
        createRng(`${attemptSeed}:${id}:enemies`),
        floorNumber,
        depth,
      ),
    };
    decoratedByIndex.set(index, room);
    rooms.push(room);

    for (const next of adjacency[index]!) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push({ index: next, parent: index });
      }
    }
  }

  const floor: Floor = {
    seed,
    floor: floorNumber,
    rooms,
    connections,
    startRoomId: ids[layout.startIndex]!,
    bossRoomId: ids[layout.bossIndex]!,
    exitRoomId: ids[layout.exitIndex]!,
    columns,
    rows,
  };

  const issues = validateFloor(floor);
  if (issues.length > 0) {
    throw new Error(`El piso no supera la validación: ${issues.join(' | ')}`);
  }
  return floor;
}

export function getFloorRoom(floor: Floor, roomId: string): FloorRoom {
  const room = floor.rooms.find((candidate) => candidate.id === roomId);
  if (!room) {
    throw new Error(`Sala desconocida: ${roomId}`);
  }
  return room;
}

export function getFloorDoorAt(
  room: FloorRoom,
  x: number,
  y: number,
): DoorDecor | undefined {
  return room.decorated.doors.find((door) => door.x === x && door.y === y);
}

/** Tile de entrada: dos casillas dentro de la sala, frente a la puerta. */
export function getFloorEntryTile(door: DoorDecor): TileCoord {
  return door.approach[Math.min(1, door.approach.length - 1)]!;
}

/**
 * Qué pasa al cruzar la puerta que está en (x, y) de `roomId`: sala de
 * destino, su puerta opuesta y el tile donde aparece el jugador.
 */
export function getFloorTransition(
  floor: Floor,
  roomId: string,
  x: number,
  y: number,
): FloorTransition | undefined {
  const room = getFloorRoom(floor, roomId);
  const door = getFloorDoorAt(room, x, y);
  if (!door) {
    return undefined;
  }

  for (const connection of floor.connections) {
    let targetId: string | undefined;
    let targetDir: Direction | undefined;
    if (connection.from === roomId && connection.fromDir === door.dir) {
      targetId = connection.to;
      targetDir = connection.toDir;
    } else if (connection.to === roomId && connection.toDir === door.dir) {
      targetId = connection.from;
      targetDir = connection.fromDir;
    }
    if (targetId === undefined || targetDir === undefined) {
      continue;
    }

    const target = getFloorRoom(floor, targetId);
    const targetDoor = target.decorated.doors.find((d) => d.dir === targetDir);
    if (!targetDoor) {
      return undefined;
    }
    return {
      connection,
      room: target,
      door: targetDoor,
      spawn: getFloorEntryTile(targetDoor),
    };
  }
  return undefined;
}

/** Devuelve la lista de problemas; vacía si el piso es consistente. */
export function validateFloor(floor: Floor): string[] {
  const issues: string[] = [];
  const byId = new Map(floor.rooms.map((room) => [room.id, room]));

  const countRole = (role: RoomRole): number =>
    floor.rooms.filter((room) => room.role === role).length;
  for (const role of ['start', 'boss', 'exit'] as const) {
    if (countRole(role) !== 1) {
      issues.push(`Debe haber exactamente una sala ${role}`);
    }
  }

  const adjacency = new Map<string, string[]>();
  for (const room of floor.rooms) {
    adjacency.set(room.id, []);
  }

  for (const connection of floor.connections) {
    const from = byId.get(connection.from);
    const to = byId.get(connection.to);
    if (!from || !to) {
      issues.push(`Conexión con sala inexistente: ${connection.from} -> ${connection.to}`);
      continue;
    }
    if (OPPOSITE[connection.fromDir] !== connection.toDir) {
      issues.push(`Puertas no opuestas entre ${from.id} y ${to.id}`);
    }
    const dir = DIRECTIONS.find((d) => d.dir === connection.fromDir)!;
    if (from.cell.x + dir.dx !== to.cell.x || from.cell.y + dir.dy !== to.cell.y) {
      issues.push(`${from.id} y ${to.id} no son vecinas en la grilla`);
    }
    if (!from.decorated.doors.some((door) => door.dir === connection.fromDir)) {
      issues.push(`${from.id} no tiene puerta ${connection.fromDir}`);
    }
    if (!to.decorated.doors.some((door) => door.dir === connection.toDir)) {
      issues.push(`${to.id} no tiene puerta ${connection.toDir}`);
    }
    adjacency.get(from.id)!.push(to.id);
    adjacency.get(to.id)!.push(from.id);
  }

  const reachable = new Set<string>([floor.startRoomId]);
  const stack = [floor.startRoomId];
  while (stack.length > 0) {
    for (const next of adjacency.get(stack.pop()!) ?? []) {
      if (!reachable.has(next)) {
        reachable.add(next);
        stack.push(next);
      }
    }
  }
  if (reachable.size !== floor.rooms.length) {
    issues.push(`Hay salas inalcanzables: ${reachable.size}/${floor.rooms.length}`);
  }

  const exitLinks = adjacency.get(floor.exitRoomId) ?? [];
  if (exitLinks.length !== 1 || exitLinks[0] !== floor.bossRoomId) {
    issues.push('La salida debe conectarse solo con la sala del jefe');
  }

  for (const room of floor.rooms) {
    if (!room.decorated.validation.ok) {
      issues.push(`${room.id}: ${room.decorated.validation.issues.join('; ')}`);
    }
    if (room.decorated.doors.length !== (adjacency.get(room.id) ?? []).length) {
      issues.push(`${room.id} tiene puertas sin conexión`);
    }
    for (const door of room.decorated.doors) {
      const transition = getFloorTransition(floor, room.id, door.x, door.y);
      if (!transition) {
        issues.push(`${room.id}: la puerta ${door.dir} no lleva a ninguna parte`);
        continue;
      }
      const { x, y } = transition.spawn;
      const grid = transition.room.decorated;
      if (
        grid.grid.tiles[y]?.[x] !== 'floor' ||
        grid.blockedMovement[y]?.[x]
      ) {
        issues.push(`${room.id}: la entrada en ${transition.room.id} está bloqueada`);
      }
    }
  }

  return issues;
}

/** Mapa del piso en ASCII, una caja por sala sobre la grilla gruesa. */
export function floorToAscii(floor: Floor): string {
  const byCell = new Map(
    floor.rooms.map((room) => [cellKey(room.cell.x, room.cell.y), room]),
  );
  const link = (a: string, dir: Direction): boolean =>
    floor.connections.some(
      (c) =>
        (c.from === a && c.fromDir === dir) || (c.to === a && c.toDir === dir),
    );
  const symbol: Record<RoomRole, string> = {
    start: 'S',
    combat: 'c',
    treasure: 'T',
    npc: 'N',
    shop: '$',
    boss: 'B',
    exit: '>',
  };

  const lines: string[] = [];
  for (let y = 0; y < floor.rows; y++) {
    let top = '';
    let mid = '';
    for (let x = 0; x < floor.columns; x++) {
      const room = byCell.get(cellKey(x, y));
      if (!room) {
        top += '      ';
        mid += '      ';
        continue;
      }
      top += link(room.id, 'N') ? '  |   ' : '      ';
      const left = link(room.id, 'O') ? '-' : ' ';
      const right = link(room.id, 'E') ? '-' : ' ';
      mid += `${left}[${symbol[room.role]}]${right}`;
    }
    lines.push(top.trimEnd(), mid.trimEnd());
  }
  return lines.join('\n');
}

/** Para pruebas: arquetipos compatibles con un rol. */
export function compatibleArchetypeIds(role: RoomRole): string[] {
  return archetypesForRole(role).map((archetype) => archetype.id);
}
