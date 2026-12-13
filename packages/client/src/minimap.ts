import { isRoomCleared } from '@roguelike/engine';
import type { Floor, RoomRole, RunState } from '@roguelike/engine';

export interface MinimapRoom {
  x: number;
  y: number;
  role: RoomRole;
  current: boolean;
  cleared: boolean;
}

export interface MinimapLink {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface MinimapSnapshot {
  floor: number;
  columns: number;
  rows: number;
  rooms: MinimapRoom[];
  links: MinimapLink[];
  revision: number;
}

export function createMinimapSnapshot(
  floor: Floor,
  run: RunState,
  currentRoomId: string,
  revision: number,
): MinimapSnapshot {
  const explored = new Set<string>();
  for (const room of floor.rooms) {
    if (run.rooms.get(room.id)?.visited) {
      explored.add(room.id);
    }
  }

  const rooms = floor.rooms
    .filter((room) => explored.has(room.id))
    .map((room) => ({
      x: room.cell.x,
      y: room.cell.y,
      role: room.role,
      current: room.id === currentRoomId,
      cleared: isRoomCleared(run, room),
    }));

  const byId = new Map(floor.rooms.map((room) => [room.id, room]));
  const links = floor.connections
    .filter((connection) => explored.has(connection.from) && explored.has(connection.to))
    .flatMap((connection) => {
      const from = byId.get(connection.from);
      const to = byId.get(connection.to);
      if (!from || !to) {
        return [];
      }
      return [
        {
          x1: from.cell.x,
          y1: from.cell.y,
          x2: to.cell.x,
          y2: to.cell.y,
        },
      ];
    });

  return {
    floor: floor.floor,
    columns: floor.columns,
    rows: floor.rows,
    rooms,
    links,
    revision,
  };
}
