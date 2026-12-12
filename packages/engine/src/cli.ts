import { createLevel } from './index';

const seed = process.argv[2] ?? 'soul-knight-6';
const level = createLevel(seed);

console.log(`Semilla: ${level.seed}`);
console.log(`Nivel ${level.rooms.length} salas · inicio ${level.startRoomId}`);
console.log('');

for (const room of level.rooms) {
  const doors = room.doors.map((door) => door.side).join(', ');
  console.log(
    `Sala ${room.id} · ${room.type} ${room.width}x${room.height} · puertas ${doors}`,
  );
  console.log(room.rows.join('\n'));
  console.log('');
}

console.log(
  '# muro   . suelo   C cobertura   P puerta   E enemigo   S inicio   T tesoro   B jefe',
);
