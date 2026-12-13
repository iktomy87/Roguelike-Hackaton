import { describe, expect, it } from 'vitest';
import { findPath } from './pathfinding';

function blockedFrom(rows: string[]) {
  return (x: number, y: number) => rows[y]?.[x] === '#';
}

describe('findPath', () => {
  it('rodea un obstáculo', () => {
    const rows = ['.....', '.###.', '.....'];
    const path = findPath(5, 3, blockedFrom(rows), { x: 0, y: 1 }, { x: 4, y: 1 });
    expect(path).not.toBeNull();
    expect(path!.at(-1)).toEqual({ x: 4, y: 1 });
    for (const step of path!) {
      expect(rows[step.y]![step.x]).toBe('.');
    }
  });

  it('devuelve null si no hay camino o el destino está bloqueado', () => {
    const rows = ['.#.', '.#.', '.#.'];
    expect(findPath(3, 3, blockedFrom(rows), { x: 0, y: 0 }, { x: 2, y: 0 })).toBeNull();
    expect(findPath(3, 3, blockedFrom(rows), { x: 0, y: 0 }, { x: 1, y: 1 })).toBeNull();
  });

  it('camino vacío si ya está en el destino', () => {
    expect(findPath(3, 3, () => false, { x: 1, y: 1 }, { x: 1, y: 1 })).toEqual([]);
  });

  it('no corta esquinas en diagonal', () => {
    const rows = ['.#', '#.'];
    expect(findPath(2, 2, blockedFrom(rows), { x: 0, y: 0 }, { x: 1, y: 1 })).toBeNull();
  });

  it('respeta el límite de nodos', () => {
    expect(
      findPath(50, 50, () => false, { x: 0, y: 0 }, { x: 49, y: 49 }, { maxNodes: 3 }),
    ).toBeNull();
  });

  it('en 4 direcciones no usa diagonales y es determinista', () => {
    const a = findPath(6, 6, () => false, { x: 0, y: 0 }, { x: 5, y: 5 }, { diagonals: false });
    const b = findPath(6, 6, () => false, { x: 0, y: 0 }, { x: 5, y: 5 }, { diagonals: false });
    expect(a).toEqual(b);
    expect(a).toHaveLength(10);
  });
});
