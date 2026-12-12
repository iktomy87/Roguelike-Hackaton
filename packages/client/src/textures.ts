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

  graphics.fillStyle(0x131019, 1);
  graphics.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
  graphics.fillStyle(0x191523, 1);
  graphics.fillRect(0, 0, 7, 7);
  graphics.fillRect(8, 0, 8, 7);
  graphics.fillRect(0, 8, 4, 7);
  graphics.fillRect(5, 8, 7, 7);
  graphics.fillRect(13, 8, 3, 7);
  graphics.fillStyle(0x0d0a12, 1);
  graphics.fillRect(0, 7, TILE_SIZE, 1);
  graphics.fillRect(0, 15, TILE_SIZE, 1);
  graphics.fillRect(7, 0, 1, 7);
  graphics.fillRect(4, 8, 1, 7);
  graphics.fillRect(12, 8, 1, 7);
  for (let i = 0; i < 6; i++) {
    graphics.fillStyle(i % 2 === 0 ? 0x201a2c : 0x16121f, 1);
    graphics.fillRect(
      rng.int(1, TILE_SIZE - 2),
      rng.int(1, TILE_SIZE - 2),
      rng.int(1, 2),
      1,
    );
  }
  graphics.generateTexture('bedrock', TILE_SIZE, TILE_SIZE);
  graphics.clear();

  graphics.fillStyle(0x0b0811, 1);
  graphics.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
  graphics.fillStyle(0x2b2438, 1);
  graphics.fillRect(0, 0, TILE_SIZE, 2);
  graphics.fillRect(0, TILE_SIZE - 2, TILE_SIZE, 2);
  graphics.fillStyle(0x4a405f, 1);
  graphics.fillRect(0, 0, TILE_SIZE, 1);
  graphics.fillStyle(0x08060d, 1);
  graphics.fillRect(3, 2, 10, 12);
  graphics.fillStyle(0x1b1230, 1);
  graphics.fillRect(4, 10, 8, 3);
  graphics.fillStyle(0x6b5a8a, 1);
  graphics.fillRect(2, 2, 1, 12);
  graphics.fillRect(13, 2, 1, 12);
  graphics.generateTexture('door', TILE_SIZE, TILE_SIZE);
  graphics.clear();

  graphics.fillStyle(0x141019, 1);
  graphics.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
  graphics.fillStyle(0x514763, 1);
  graphics.fillRect(1, 1, TILE_SIZE - 2, TILE_SIZE - 2);
  graphics.fillStyle(0x6b5f82, 1);
  graphics.fillRect(1, 1, TILE_SIZE - 2, 3);
  graphics.fillStyle(0x382f47, 1);
  graphics.fillRect(1, TILE_SIZE - 4, TILE_SIZE - 2, 3);
  graphics.fillStyle(0x2b2438, 1);
  graphics.fillRect(4, 4, 2, 2);
  graphics.fillRect(10, 5, 2, 2);
  graphics.fillRect(6, 10, 2, 2);
  graphics.fillRect(11, 11, 2, 2);
  graphics.generateTexture('cover', TILE_SIZE, TILE_SIZE);
  graphics.clear();

  graphics.fillStyle(0x120a16, 0.45);
  graphics.fillEllipse(TILE_SIZE / 2, 13, 12, 4);
  graphics.fillStyle(0x8d2a4a, 1);
  graphics.fillEllipse(TILE_SIZE / 2, 9, 12, 10);
  graphics.fillStyle(0xb43c5e, 1);
  graphics.fillEllipse(TILE_SIZE / 2, 8, 10, 7);
  graphics.fillStyle(0x3b1022, 1);
  graphics.fillRect(4, 7, 2, 2);
  graphics.fillRect(10, 7, 2, 2);
  graphics.fillStyle(0xffd166, 1);
  graphics.fillRect(5, 7, 1, 1);
  graphics.fillRect(10, 7, 1, 1);
  graphics.fillStyle(0x2a0b17, 1);
  graphics.fillRect(6, 12, 4, 1);
  graphics.generateTexture('enemy', TILE_SIZE, TILE_SIZE);
  graphics.clear();

  graphics.fillStyle(0x120a16, 0.45);
  graphics.fillEllipse(TILE_SIZE / 2, 14, 13, 4);
  graphics.fillStyle(0x6b4b16, 1);
  graphics.fillRect(2, 5, 12, 9);
  graphics.fillStyle(0xb98a2b, 1);
  graphics.fillRect(3, 6, 10, 7);
  graphics.fillStyle(0xe3bd58, 1);
  graphics.fillRect(3, 4, 10, 3);
  graphics.fillStyle(0xffe08a, 1);
  graphics.fillRect(4, 4, 8, 1);
  graphics.fillStyle(0x3a270d, 1);
  graphics.fillRect(7, 8, 2, 3);
  graphics.fillStyle(0xfff1b8, 1);
  graphics.fillRect(7, 8, 1, 1);
  graphics.generateTexture('treasure', TILE_SIZE, TILE_SIZE);
  graphics.clear();

  graphics.fillStyle(0x120a16, 0.5);
  graphics.fillEllipse(12, 21, 18, 5);
  graphics.fillStyle(0x521e32, 1);
  graphics.fillEllipse(12, 13, 16, 16);
  graphics.fillStyle(0x8b2c4f, 1);
  graphics.fillEllipse(12, 12, 12, 13);
  graphics.fillStyle(0xc44b6f, 1);
  graphics.fillRect(5, 3, 3, 7);
  graphics.fillRect(16, 3, 3, 7);
  graphics.fillStyle(0xe4d7ff, 1);
  graphics.fillRect(7, 10, 3, 3);
  graphics.fillRect(14, 10, 3, 3);
  graphics.fillStyle(0x2a0b17, 1);
  graphics.fillRect(8, 11, 1, 1);
  graphics.fillRect(15, 11, 1, 1);
  graphics.fillStyle(0x2a0b17, 1);
  graphics.fillRect(9, 18, 6, 2);
  graphics.fillStyle(0xffffff, 1);
  graphics.fillRect(10, 18, 1, 1);
  graphics.fillRect(13, 18, 1, 1);
  graphics.generateTexture('boss', 24, 24);
  graphics.clear();

  graphics.destroy();
}
