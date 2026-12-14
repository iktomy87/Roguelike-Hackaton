import { createRng } from './prng';
import { createBooleanMap } from './fov';
import type { Floor, FloorRoom } from './floor';
import type { TileCoord } from './types';

/**
 * Estado de la partida sobre un piso: qué enemigos cayeron, qué cofres se
 * abrieron y si el jefe fue derrotado. Es lógica pura y determinista: el
 * cliente solo lo consulta y lo actualiza.
 */

export interface RoomProgress {
  visited: boolean;
  /** Índices dentro de `FloorRoom.enemies` de los enemigos ya derrotados. */
  defeatedEnemies: Set<number>;
  /** Claves "x,y" de los cofres abiertos. */
  openedChests: Set<string>;
  bossDefeated: boolean;
  explored: boolean[][] | null;
}

export type RunStatus = 'playing' | 'won';

export interface RunState {
  floor: Floor;
  status: RunStatus;
  rooms: Map<string, RoomProgress>;
}

export interface ChestLoot {
  coins: number;
  /** Vida que recupera el jugador al abrirlo. */
  heal: number;
  /** Mejora permanente de ataque (0 si no hay). */
  attackBonus: number;
}

export interface BossStats {
  hp: number;
  damage: number;
  attackCooldownMs: number;
  scale: number;
  coinReward: number;
}

export function createRunState(floor: Floor): RunState {
  const rooms = new Map<string, RoomProgress>();
  for (const room of floor.rooms) {
    rooms.set(room.id, {
      visited: false,
      defeatedEnemies: new Set(),
      openedChests: new Set(),
      bossDefeated: false,
      explored: null,
    });
  }
  return { floor, status: 'playing', rooms };
}

export function getRoomProgress(run: RunState, roomId: string): RoomProgress {
  const progress = run.rooms.get(roomId);
  if (!progress) {
    throw new Error(`Sala desconocida: ${roomId}`);
  }
  return progress;
}

export function getExploredMap(
  run: RunState,
  room: FloorRoom,
): boolean[][] {
  const progress = getRoomProgress(run, room.id);
  if (!progress.explored) {
    progress.explored = createBooleanMap(
      room.decorated.grid.width,
      room.decorated.grid.height,
    );
  }
  return progress.explored;
}

export function markRoomVisited(run: RunState, roomId: string): void {
  getRoomProgress(run, roomId).visited = true;
}

export function defeatEnemy(
  run: RunState,
  roomId: string,
  enemyIndex: number,
): void {
  getRoomProgress(run, roomId).defeatedEnemies.add(enemyIndex);
}

export function defeatBoss(run: RunState, roomId: string): void {
  getRoomProgress(run, roomId).bossDefeated = true;
}

/** Enemigos que todavía deben aparecer al entrar a la sala. */
export function getLivingEnemies(
  run: RunState,
  room: FloorRoom,
): { index: number; kind: FloorRoom['enemies'][number]['kind']; x: number; y: number }[] {
  const progress = getRoomProgress(run, room.id);
  return room.enemies
    .map((enemy, index) => ({ index, ...enemy }))
    .filter((enemy) => !progress.defeatedEnemies.has(enemy.index));
}

export function isRoomCleared(run: RunState, room: FloorRoom): boolean {
  const progress = getRoomProgress(run, room.id);
  const enemiesDone = room.enemies.every((_, index) =>
    progress.defeatedEnemies.has(index),
  );
  return enemiesDone && (room.role !== 'boss' || progress.bossDefeated);
}

export function isBossDefeated(run: RunState): boolean {
  return getRoomProgress(run, run.floor.bossRoomId).bossDefeated;
}

export function isExitUnlocked(run: RunState): boolean {
  return isBossDefeated(run);
}

/** Pisar el portal: gana si el jefe cayó. Devuelve si la partida se ganó. */
export function useExit(run: RunState): boolean {
  if (run.status === 'won') {
    return true;
  }
  if (!isExitUnlocked(run)) {
    return false;
  }
  run.status = 'won';
  return true;
}

export function chestKey(tile: TileCoord): string {
  return `${tile.x},${tile.y}`;
}

export function isChestOpened(
  run: RunState,
  roomId: string,
  tile: TileCoord,
): boolean {
  return getRoomProgress(run, roomId).openedChests.has(chestKey(tile));
}

/** El botín depende solo de semilla, piso, sala y posición: no cambia al recargar. */
export function rollChestLoot(
  floor: Floor,
  roomId: string,
  tile: TileCoord,
): ChestLoot {
  const rng = createRng(
    `${floor.seed}::floor:${floor.floor}::chest:${roomId}:${chestKey(tile)}`,
  );
  return {
    coins: rng.int(8, 18) + floor.floor * 3,
    heal: rng.next() < 0.5 ? 20 : 0,
    attackBonus: rng.next() < 0.25 ? 4 : 0,
  };
}

/** Abre el cofre una sola vez. Devuelve null si ya estaba abierto. */
export function openChest(
  run: RunState,
  roomId: string,
  tile: TileCoord,
): ChestLoot | null {
  const progress = getRoomProgress(run, roomId);
  const key = chestKey(tile);
  if (progress.openedChests.has(key)) {
    return null;
  }
  progress.openedChests.add(key);
  return rollChestLoot(run.floor, roomId, tile);
}

export function getBossStats(floorNumber: number): BossStats {
  return {
    hp: 300 + (floorNumber - 1) * 100,
    damage: 25 + (floorNumber - 1) * 5,
    attackCooldownMs: 1100,
    scale: 1.6,
    coinReward: 40 + floorNumber * 10,
  };
}
