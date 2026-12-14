import { describe, expect, it } from 'vitest';
import { generateFloor } from './floor';
import { computeFov, createBooleanMap, getFovRadius, mergeExplored } from './fov';
import { createRunState, getExploredMap } from './run';

function parse(rows: string[]) {
  const height = rows.length;
  const width = rows[0]!.length;
  const blocks = (x: number, y: number) => rows[y]?.[x] === '#';
  let origin = { x: 0, y: 0 };
  rows.forEach((row, y) => {
    const x = row.indexOf('@');
    if (x >= 0) origin = { x, y };
  });
  return { width, height, blocks, origin };
}

describe('computeFov', () => {
  it('ve toda una sala vacía dentro del radio y los muros del borde', () => {
    const { width, height, blocks, origin } = parse([
      '#######',
      '#.....#',
      '#..@..#',
      '#.....#',
      '#######',
    ]);
    const visible = computeFov(width, height, blocks, origin, 10);
    expect(visible.flat().every(Boolean)).toBe(true);
  });

  it('un pilar proyecta sombra detrás de él', () => {
    const { width, height, blocks, origin } = parse([
      '.........',
      '.........',
      '.@.#.....',
      '.........',
      '.........',
    ]);
    const visible = computeFov(width, height, blocks, origin, 10);
    expect(visible[2]![3]).toBe(true); // el pilar se ve
    expect(visible[2]![4]).toBe(false); // detrás, en línea recta, no
    expect(visible[2]![8]).toBe(false);
    expect(visible[0]![8]).toBe(true); // fuera de la sombra sí
  });

  it('respeta el radio', () => {
    const { width, height, blocks, origin } = parse(['@.........']);
    const visible = computeFov(width, height, blocks, origin, 3);
    expect(visible[0]!.slice(0, 4).every(Boolean)).toBe(true);
    expect(visible[0]![4]).toBe(false);
  });

  it('no ve a través de una pared con puerta cerrada por muros', () => {
    const { width, height, blocks, origin } = parse([
      '@.#..',
      '..#..',
      '..#..',
    ]);
    const visible = computeFov(width, height, blocks, origin, 10);
    expect(visible[1]![2]).toBe(true);
    expect(visible[1]![3]).toBe(false);
  });

  it('es simétrico: si A ve a B, B ve a A', () => {
    const rows = [
      '...........',
      '..#....#...',
      '...........',
      '.....#.....',
      '...#.......',
      '...........',
    ];
    const { width, height, blocks } = parse(rows);
    const floorCells: { x: number; y: number }[] = [];
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) if (!blocks(x, y)) floorCells.push({ x, y });
    for (const a of floorCells) {
      const fovA = computeFov(width, height, blocks, a, 20);
      for (const b of floorCells) {
        if (fovA[b.y]![b.x]) {
          expect(computeFov(width, height, blocks, b, 20)[a.y]![a.x]).toBe(true);
        }
      }
    }
  });

  it('un origen fuera de la grilla no revela nada', () => {
    expect(computeFov(3, 3, () => false, { x: 9, y: 9 }, 5).flat().some(Boolean)).toBe(false);
  });
});

describe('exploración', () => {
  it('mergeExplored acumula y cuenta lo nuevo', () => {
    const explored = createBooleanMap(3, 1);
    const a = [[true, false, false]];
    const b = [[true, true, false]];
    expect(mergeExplored(explored, a)).toBe(1);
    expect(mergeExplored(explored, b)).toBe(1);
    expect(explored[0]).toEqual([true, true, false]);
  });

  it('el mapa explorado de una sala persiste en la partida', () => {
    const floor = generateFloor('fov', { floor: 1 });
    const run = createRunState(floor);
    const room = floor.rooms[0]!;
    const map = getExploredMap(run, room);
    expect(map).toHaveLength(room.decorated.grid.height);
    map[1]![1] = true;
    expect(getExploredMap(run, room)[1]![1]).toBe(true);
  });

  it('las salas seguras están iluminadas y las demás tienen radio finito', () => {
    expect(getFovRadius('start')).toBeGreaterThan(30);
    expect(getFovRadius('combat')).toBeLessThan(getFovRadius('boss'));
  });

  it('en salas reales el jugador siempre ve su propia celda y vecinas libres', () => {
    const floor = generateFloor('fov-real', { floor: 1 });
    for (const room of floor.rooms) {
      const { grid, blockedVision } = room.decorated;
      const spawn = room.decorated.spawns.find((s) => s.kind === 'player')!;
      const visible = computeFov(
        grid.width,
        grid.height,
        (x, y) => grid.tiles[y]?.[x] === 'wall' || !!blockedVision[y]?.[x],
        spawn,
        8,
      );
      expect(visible[spawn.y]![spawn.x]).toBe(true);
      expect(visible.flat().filter(Boolean).length).toBeGreaterThan(20);
    }
  });
});
