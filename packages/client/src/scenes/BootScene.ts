import Phaser from 'phaser';
import playerSheetUrl from '../../../../sprites/characters/player.png';
import { createTileTextures } from '../textures';

const PLAYER_FRAME = 48;
const FRAMES_PER_ROW = 6;

const DIRECTIONS = [
  { name: 'down', idleRow: 0, walkRow: 3 },
  { name: 'side', idleRow: 1, walkRow: 4 },
  { name: 'up', idleRow: 2, walkRow: 5 },
] as const;

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    this.load.spritesheet('player', playerSheetUrl, {
      frameWidth: PLAYER_FRAME,
      frameHeight: PLAYER_FRAME,
    });
  }

  create(): void {
    createTileTextures(this);
    createPlayerAnimations(this);
    this.scene.start('Dungeon');
  }
}

function createPlayerAnimations(scene: Phaser.Scene): void {
  for (const { name, idleRow, walkRow } of DIRECTIONS) {
    scene.anims.create({
      key: `player-idle-${name}`,
      frames: scene.anims.generateFrameNumbers('player', {
        start: idleRow * FRAMES_PER_ROW,
        end: idleRow * FRAMES_PER_ROW + FRAMES_PER_ROW - 1,
      }),
      frameRate: 6,
      repeat: -1,
    });

    scene.anims.create({
      key: `player-walk-${name}`,
      frames: scene.anims.generateFrameNumbers('player', {
        start: walkRow * FRAMES_PER_ROW,
        end: walkRow * FRAMES_PER_ROW + FRAMES_PER_ROW - 1,
      }),
      frameRate: 10,
      repeat: -1,
    });
  }
}
