import { createRng } from './prng';
import { generateRoom } from './room';
import { TILE_CATALOG } from './decor/catalog';
import { decorateRoom } from './decor/decorate';
import { decoratedAsciiWithLegend } from './decor/ascii';
import type { RoomRole } from './types';

const seed = process.argv[2] ?? 'decor-demo';
const role = (process.argv[3] ?? 'combat') as RoomRole;
const archetypeId = process.argv[4];

const room = generateRoom(seed, {
  role,
  exits: [
    { dir: 'N', locked: false },
    { dir: 'S', locked: false },
    { dir: 'E', locked: false },
    { dir: 'O', locked: false },
  ],
});

const decorated = decorateRoom(
  room,
  createRng(`${seed}:decor`),
  TILE_CATALOG,
  archetypeId === undefined ? {} : { archetypeId },
);

console.log(`Semilla: ${decorated.seed}`);
console.log(
  `Rol: ${decorated.room.role} · Arquetipo: ${decorated.archetype.id} · Forma: ${decorated.shape}`,
);
console.log(
  `Sala: ${decorated.room.rect.w}x${decorated.room.rect.h} · Props: ${decorated.decor.length} · Spawns: ${decorated.spawns.length}`,
);
console.log(
  `Validación: ${decorated.validation.ok ? 'OK' : decorated.validation.issues.join(' | ')}`,
);
console.log('');
console.log(decoratedAsciiWithLegend(decorated));
