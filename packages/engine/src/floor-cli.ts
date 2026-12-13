import { decoratedAsciiWithLegend } from './decor/ascii';
import { floorToAscii, generateFloor } from './floor';

const seed = process.argv[2] ?? 'demo';
const floorNumber = Number(process.argv[3] ?? 1);
const roomId = process.argv[4];

const floor = generateFloor(seed, { floor: floorNumber });

console.log(`Semilla: ${floor.seed} · Piso ${floor.floor} · ${floor.rooms.length} salas`);
console.log(
  `Inicio ${floor.startRoomId} · Jefe ${floor.bossRoomId} · Salida ${floor.exitRoomId}`,
);
console.log('');
console.log(floorToAscii(floor));
console.log('');
console.log('S inicio  c combate  T tesoro  N NPC  $ tienda  B jefe  > salida');
console.log('');

for (const room of floor.rooms) {
  const { decorated } = room;
  console.log(
    `${room.id} · ${room.role} · ${decorated.archetype.id} · ${decorated.shape} · ${decorated.grid.width}x${decorated.grid.height} · enemigos ${room.enemies.map((e) => (e.kind === 'slime' ? 'l' : 'k')).join('') || '-'}`,
  );
}

if (roomId) {
  const room = floor.rooms.find((candidate) => candidate.id === roomId);
  if (!room) {
    throw new Error(`Sala desconocida: ${roomId}`);
  }
  console.log('');
  console.log(decoratedAsciiWithLegend(room.decorated));
}
