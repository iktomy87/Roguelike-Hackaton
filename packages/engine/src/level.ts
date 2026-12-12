import type { Direction, TileCoord } from './types';

export type LevelRoomType = 'enemy' | 'treasure' | 'boss';

export interface LevelDoor {
  side: Direction;
  x: number;
  y: number;
}

export interface LevelSpawnGroups {
  melee: readonly TileCoord[];
  ranged: readonly TileCoord[];
}

export interface LevelRoom {
  id: string;
  type: LevelRoomType;
  width: number;
  height: number;
  rows: readonly string[];
  doors: readonly LevelDoor[];
  spawn?: TileCoord;
  spawnGroups?: LevelSpawnGroups;
  treasure?: TileCoord;
  boss?: TileCoord;
}

export interface LevelConnection {
  from: string;
  to: string;
  fromDoor: LevelDoor;
  toDoor: LevelDoor;
}

export interface GameLevel {
  seed: string;
  startRoomId: string;
  rooms: readonly LevelRoom[];
  connections: readonly LevelConnection[];
}

export interface LevelTransition {
  connection: LevelConnection;
  room: LevelRoom;
  door: LevelDoor;
  spawn: TileCoord;
}

export const LEVEL_SEED = 'soul-knight-6';
export const LEVEL_START_ROOM_ID = 'E1';

interface LevelRoomData {
  id: string;
  type: LevelRoomType;
  width: number;
  height: number;
  rows: readonly string[];
  spawn?: TileCoord;
  spawnGroups?: LevelSpawnGroups;
  treasure?: TileCoord;
  boss?: TileCoord;
}

const LEVEL_ROOM_DATA: readonly LevelRoomData[] = [
  {
    id: 'E1',
    type: 'enemy',
    width: 23,
    height: 15,
    spawn: { x: 2, y: 7 },
    spawnGroups: {
      melee: [
        { x: 7, y: 6 },
        { x: 7, y: 8 },
        { x: 9, y: 6 },
        { x: 9, y: 8 },
      ],
      ranged: [
        { x: 16, y: 4 },
        { x: 16, y: 10 },
      ],
    },
    rows: [
      '#######################',
      '#.....................#',
      '#.......CC....CC......#',
      '#.......CC....CC..C...#',
      '#...............E.C...#',
      '#.....................#',
      '#......E.E............#',
      '#.S...................P',
      '#......E.E............#',
      '#.....................#',
      '#...............E.C...#',
      '#.......CC....CC..C...#',
      '#.......CC....CC......#',
      '#.....................#',
      '#######################',
    ],
  },
  {
    id: 'E2',
    type: 'enemy',
    width: 29,
    height: 21,
    spawnGroups: {
      melee: [
        { x: 9, y: 8 },
        { x: 9, y: 12 },
        { x: 13, y: 7 },
        { x: 13, y: 13 },
      ],
      ranged: [
        { x: 24, y: 4 },
        { x: 24, y: 16 },
        { x: 19, y: 4 },
        { x: 19, y: 16 },
      ],
    },
    rows: [
      '#############################',
      '#...........................#',
      '#...........................#',
      '#...........CC..............#',
      '#.....CC....CC.....E.CC.E...#',
      '#.....CC.............CC.....#',
      '#...........................#',
      '#............ECC............#',
      '#........E..................#',
      '#...........................#',
      'P...........................P',
      '#...........................#',
      '#........E...CC.............#',
      '#............E..............#',
      '#...........................#',
      '#.....CC.............CC.....#',
      '#.....CC.......CC..E.CC.E...#',
      '#..............CC...........#',
      '#...........................#',
      '#...........................#',
      '#############################',
    ],
  },
  {
    id: 'E3',
    type: 'enemy',
    width: 23,
    height: 17,
    spawnGroups: {
      melee: [
        { x: 9, y: 9 },
        { x: 9, y: 11 },
        { x: 13, y: 9 },
        { x: 13, y: 11 },
      ],
      ranged: [
        { x: 4, y: 4 },
        { x: 4, y: 12 },
        { x: 18, y: 4 },
        { x: 18, y: 12 },
      ],
    },
    rows: [
      '###########P###########',
      '#.....................#',
      '#.....................#',
      '#.....CC.......CC.....#',
      '#...E.CC.......CC.E...#',
      '#.....................#',
      '#.....................#',
      '#.....................#',
      'P.....................P',
      '#........E...E........#',
      '#..........CC.........#',
      '#........E...E........#',
      '#...E.CC.......CC.E...#',
      '#.....CC.......CC.....#',
      '#.....................#',
      '#.....................#',
      '#######################',
    ],
  },
  {
    id: 'T',
    type: 'treasure',
    width: 15,
    height: 13,
    treasure: { x: 7, y: 6 },
    rows: [
      '###############',
      '#.............#',
      '#.CC.......CC.#',
      '#.CC.......CC.#',
      '#.............#',
      '#.............#',
      '#......T......#',
      '#.............#',
      '#.............#',
      '#.............#',
      '#.............#',
      '#.............#',
      '#######P#######',
    ],
  },
  {
    id: 'E4',
    type: 'enemy',
    width: 21,
    height: 17,
    spawnGroups: {
      melee: [
        { x: 8, y: 7 },
        { x: 8, y: 9 },
        { x: 12, y: 7 },
        { x: 12, y: 9 },
      ],
      ranged: [
        { x: 3, y: 4 },
        { x: 3, y: 12 },
        { x: 17, y: 4 },
        { x: 17, y: 12 },
      ],
    },
    rows: [
      '#####################',
      '#...................#',
      '#...................#',
      '#...................#',
      '#..E.CC...C...CC.E..#',
      '#....CC...C...CC....#',
      '#...................#',
      '#.......E...E.......#',
      'P...................P',
      '#.......E...E.......#',
      '#...................#',
      '#....CC...C...CC....#',
      '#..E.CC...C...CC.E..#',
      '#...................#',
      '#...................#',
      '#...................#',
      '#####################',
    ],
  },
  {
    id: 'B',
    type: 'boss',
    width: 29,
    height: 21,
    boss: { x: 14, y: 10 },
    rows: [
      '#############################',
      '#...........................#',
      '#...........................#',
      '#...........................#',
      '#.....CC.............CC.....#',
      '#.....CC.............CC.....#',
      '#...........................#',
      '#..........CC...CC..........#',
      '#...........................#',
      '#...........................#',
      'P.............B.............#',
      '#...........................#',
      '#...........................#',
      '#..........CC...CC..........#',
      '#...........................#',
      '#.....CC.............CC.....#',
      '#.....CC.............CC.....#',
      '#...........................#',
      '#...........................#',
      '#...........................#',
      '#############################',
    ],
  },
];

const LEVEL_CONNECTIONS: readonly LevelConnection[] = [
  {
    from: 'E1',
    to: 'E2',
    fromDoor: { side: 'E', x: 22, y: 7 },
    toDoor: { side: 'O', x: 0, y: 10 },
  },
  {
    from: 'E2',
    to: 'E3',
    fromDoor: { side: 'E', x: 28, y: 10 },
    toDoor: { side: 'O', x: 0, y: 8 },
  },
  {
    from: 'E3',
    to: 'E4',
    fromDoor: { side: 'E', x: 22, y: 8 },
    toDoor: { side: 'O', x: 0, y: 8 },
  },
  {
    from: 'E3',
    to: 'T',
    fromDoor: { side: 'N', x: 11, y: 0 },
    toDoor: { side: 'S', x: 7, y: 12 },
  },
  {
    from: 'E4',
    to: 'B',
    fromDoor: { side: 'E', x: 20, y: 8 },
    toDoor: { side: 'O', x: 0, y: 10 },
  },
];

const ROOM_TILES = new Set(['#', '.', 'C', 'P', 'E', 'S', 'T', 'B']);

export function createLevel(seed = LEVEL_SEED): GameLevel {
  const rooms = LEVEL_ROOM_DATA.map(createLevelRoom);
  const connections = LEVEL_CONNECTIONS.map((connection) =>
    createLevelConnection(connection, rooms),
  );

  return {
    seed: seed.trim() || LEVEL_SEED,
    startRoomId: LEVEL_START_ROOM_ID,
    rooms,
    connections,
  };
}

export function getLevelRoom(level: GameLevel, roomId: string): LevelRoom {
  const room = level.rooms.find((candidate) => candidate.id === roomId);
  if (!room) {
    throw new Error(`Sala desconocida: ${roomId}`);
  }
  return room;
}

export function getDoorAt(
  room: LevelRoom,
  x: number,
  y: number,
): LevelDoor | undefined {
  return room.doors.find((door) => door.x === x && door.y === y);
}

export function getDoorEntryPoint(door: LevelDoor, distance = 2): TileCoord {
  if (distance < 1) {
    throw new Error('La distancia de entrada debe ser mayor que cero');
  }

  switch (door.side) {
    case 'N':
      return { x: door.x, y: door.y + distance };
    case 'S':
      return { x: door.x, y: door.y - distance };
    case 'E':
      return { x: door.x - distance, y: door.y };
    case 'O':
      return { x: door.x + distance, y: door.y };
  }
}

export function findConnectionForDoor(
  level: GameLevel,
  roomId: string,
  x: number,
  y: number,
): LevelConnection | undefined {
  return level.connections.find((connection) => {
    if (connection.from === roomId) {
      return connection.fromDoor.x === x && connection.fromDoor.y === y;
    }
    if (connection.to === roomId) {
      return connection.toDoor.x === x && connection.toDoor.y === y;
    }
    return false;
  });
}

export function getDoorTransition(
  level: GameLevel,
  roomId: string,
  x: number,
  y: number,
): LevelTransition | undefined {
  const connection = findConnectionForDoor(level, roomId, x, y);
  if (!connection) {
    return undefined;
  }

  const leavingFrom = connection.from === roomId;
  const nextRoomId = leavingFrom ? connection.to : connection.from;
  const nextDoor = leavingFrom ? connection.toDoor : connection.fromDoor;

  return {
    connection,
    room: getLevelRoom(level, nextRoomId),
    door: { ...nextDoor },
    spawn: getDoorEntryPoint(nextDoor),
  };
}

function createLevelRoom(data: LevelRoomData): LevelRoom {
  if (data.rows.length !== data.height) {
    throw new Error(`La sala ${data.id} debe tener ${data.height} filas`);
  }

  for (let y = 0; y < data.rows.length; y++) {
    const row = data.rows[y]!;
    if (row.length !== data.width) {
      throw new Error(`La fila ${y} de ${data.id} debe tener ${data.width} tiles`);
    }
    for (const tile of row) {
      if (!ROOM_TILES.has(tile)) {
        throw new Error(`Tile desconocido "${tile}" en ${data.id} (${y})`);
      }
    }
  }

  return {
    id: data.id,
    type: data.type,
    width: data.width,
    height: data.height,
    rows: data.rows,
    doors: collectDoors(data),
    spawn: data.spawn,
    spawnGroups: data.spawnGroups,
    treasure: data.treasure,
    boss: data.boss,
  };
}

function collectDoors(data: LevelRoomData): LevelDoor[] {
  const doors: LevelDoor[] = [];

  for (let y = 0; y < data.height; y++) {
    for (let x = 0; x < data.width; x++) {
      if (data.rows[y]![x] !== 'P') {
        continue;
      }
      doors.push({ side: doorSide(data, x, y), x, y });
    }
  }

  return doors;
}

function doorSide(data: LevelRoomData, x: number, y: number): Direction {
  if (y === 0) {
    return 'N';
  }
  if (y === data.height - 1) {
    return 'S';
  }
  if (x === 0) {
    return 'O';
  }
  if (x === data.width - 1) {
    return 'E';
  }
  throw new Error(`La puerta ${data.id} (${x}, ${y}) no está en el borde`);
}

function createLevelConnection(
  connection: LevelConnection,
  rooms: readonly LevelRoom[],
): LevelConnection {
  const fromRoom = findRoom(rooms, connection.from);
  const toRoom = findRoom(rooms, connection.to);

  return {
    from: connection.from,
    to: connection.to,
    fromDoor: findDoor(fromRoom, connection.fromDoor),
    toDoor: findDoor(toRoom, connection.toDoor),
  };
}

function findRoom(rooms: readonly LevelRoom[], roomId: string): LevelRoom {
  const room = rooms.find((candidate) => candidate.id === roomId);
  if (!room) {
    throw new Error(`La conexión referencia una sala desconocida: ${roomId}`);
  }
  return room;
}

function findDoor(room: LevelRoom, target: LevelDoor): LevelDoor {
  const door = room.doors.find(
    (candidate) => candidate.x === target.x && candidate.y === target.y,
  );
  if (!door) {
    throw new Error(
      `La conexión referencia una puerta desconocida en ${room.id} (${target.x}, ${target.y})`,
    );
  }
  return { ...door };
}
