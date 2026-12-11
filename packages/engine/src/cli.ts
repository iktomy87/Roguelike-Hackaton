import { gridToAscii, generateRoom, roomCenterTile } from './index';

const seed = process.argv[2] ?? 'demo';
const { grid, room } = generateRoom(seed);
const center = roomCenterTile(room.rect);

console.log(`Semilla: ${seed}`);
console.log(`Sala ${room.id} (${room.role}) · interior ${room.rect.w}x${room.rect.h}`);
console.log('');
console.log(gridToAscii(grid, { player: center }));
console.log('');
console.log('# muro   . suelo   @ jugador');
