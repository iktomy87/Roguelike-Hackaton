import Phaser from 'phaser';
import { createRng } from '@roguelike/engine';

export const TILE_SIZE = 16;

export function createTileTextures(scene: Phaser.Scene): void {
  const rng = createRng('textures');
  const graphics = scene.add.graphics();

  graphics.fillStyle(0x2a2738, 1);
  graphics.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
  graphics.fillStyle(0x312e42, 1);
  graphics.fillRect(1, 1, TILE_SIZE - 2, TILE_SIZE - 2);
  graphics.fillStyle(0x252233, 1);
  graphics.fillRect(0, TILE_SIZE - 1, TILE_SIZE, 1);
  graphics.fillRect(TILE_SIZE - 1, 0, 1, TILE_SIZE);
  for (let i = 0; i < 7; i++) {
    graphics.fillStyle(i % 2 === 0 ? 0x373349 : 0x2b283b, 1);
    graphics.fillRect(
      rng.int(2, TILE_SIZE - 3),
      rng.int(2, TILE_SIZE - 3),
      rng.int(1, 2),
      1,
    );
  }
  graphics.generateTexture('floor', TILE_SIZE, TILE_SIZE);
  graphics.clear();

  graphics.fillStyle(0x171422, 1);
  graphics.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
  graphics.fillStyle(0x3b3654, 1);
  graphics.fillRect(0, 4, TILE_SIZE, TILE_SIZE - 4);
  graphics.fillStyle(0x6f6790, 1);
  graphics.fillRect(0, 0, TILE_SIZE, 4);
  graphics.fillStyle(0x8f86b4, 1);
  graphics.fillRect(0, 0, TILE_SIZE, 1);
  graphics.fillStyle(0x2a253c, 1);
  graphics.fillRect(0, 8, TILE_SIZE, 1);
  graphics.fillRect(0, 12, TILE_SIZE, 1);
  graphics.fillRect(5, 4, 1, 4);
  graphics.fillRect(11, 9, 1, 3);
  graphics.fillRect(3, 13, 1, 3);
  graphics.fillRect(9, 4, 1, 2);
  graphics.generateTexture('wall', TILE_SIZE, TILE_SIZE);
  graphics.clear();

  graphics.destroy();
}
