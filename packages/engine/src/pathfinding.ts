import type { TileCoord } from './types';

export interface PathOptions {
  /** Tope de nodos expandidos para acotar el costo por consulta. */
  maxNodes?: number;
  /** Permite moverse en diagonal (sin cortar esquinas bloqueadas). */
  diagonals?: boolean;
}

interface Node {
  x: number;
  y: number;
  g: number;
  f: number;
  parent: Node | null;
}

const ORTHOGONAL: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const DIAGONAL: readonly [number, number][] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/**
 * A* sobre una grilla. Devuelve los tiles a recorrer (sin incluir el origen)
 * o null si no hay camino. Determinista: los empates se resuelven por orden
 * de inserción.
 */
export function findPath(
  width: number,
  height: number,
  isBlocked: (x: number, y: number) => boolean,
  start: TileCoord,
  goal: TileCoord,
  options: PathOptions = {},
): TileCoord[] | null {
  const maxNodes = options.maxNodes ?? 2000;
  const diagonals = options.diagonals ?? true;
  const inside = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < width && y < height;

  if (!inside(start.x, start.y) || !inside(goal.x, goal.y)) {
    return null;
  }
  if (isBlocked(goal.x, goal.y)) {
    return null;
  }
  if (start.x === goal.x && start.y === goal.y) {
    return [];
  }

  const heuristic = (x: number, y: number): number => {
    const dx = Math.abs(x - goal.x);
    const dy = Math.abs(y - goal.y);
    return diagonals
      ? dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy)
      : dx + dy;
  };

  const open: Node[] = [];
  const best = new Map<number, number>();
  const closed = new Set<number>();
  const key = (x: number, y: number): number => y * width + x;

  const first: Node = {
    x: start.x,
    y: start.y,
    g: 0,
    f: heuristic(start.x, start.y),
    parent: null,
  };
  open.push(first);
  best.set(key(start.x, start.y), 0);

  let expanded = 0;
  while (open.length > 0 && expanded < maxNodes) {
    let index = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i]!.f < open[index]!.f) {
        index = i;
      }
    }
    const current = open.splice(index, 1)[0]!;
    const currentKey = key(current.x, current.y);
    if (closed.has(currentKey)) {
      continue;
    }
    closed.add(currentKey);
    expanded++;

    if (current.x === goal.x && current.y === goal.y) {
      const path: TileCoord[] = [];
      for (let node: Node | null = current; node?.parent; node = node.parent) {
        path.push({ x: node.x, y: node.y });
      }
      return path.reverse();
    }

    const steps = diagonals ? [...ORTHOGONAL, ...DIAGONAL] : ORTHOGONAL;
    for (const [dx, dy] of steps) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      if (!inside(nx, ny) || isBlocked(nx, ny)) {
        continue;
      }
      if (dx !== 0 && dy !== 0) {
        if (isBlocked(current.x + dx, current.y) || isBlocked(current.x, current.y + dy)) {
          continue;
        }
      }
      const nextKey = key(nx, ny);
      if (closed.has(nextKey)) {
        continue;
      }
      const g = current.g + (dx !== 0 && dy !== 0 ? Math.SQRT2 : 1);
      if (g >= (best.get(nextKey) ?? Infinity)) {
        continue;
      }
      best.set(nextKey, g);
      open.push({ x: nx, y: ny, g, f: g + heuristic(nx, ny), parent: current });
    }
  }

  return null;
}
