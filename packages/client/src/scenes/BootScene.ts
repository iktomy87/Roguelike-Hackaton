import Phaser from 'phaser';
import playerSheetUrl from '../../../../sprites/characters/player.png';
import slimeSheetUrl from '../../../../sprites/characters/slime.png';
import skeletonIdleUrl from '../../../../sprites/characters/Skeleton/skeleton_idle.png';
import skeletonWalkUrl from '../../../../sprites/characters/Skeleton/skeleton_walk.png';
import skeletonAttackUrl from '../../../../sprites/characters/Skeleton/skeleton_attack.png';
import skeletonHurtUrl from '../../../../sprites/characters/Skeleton/skeleton_hurt.png';
import skeletonDeathUrl from '../../../../sprites/characters/Skeleton/skeleton_death.png';
import dungeonTilesUrl from '../../../../sprites/tileset/16x16/FD_Dungeon_Free.png';
import goldSpinUrl from '../../../../sprites/objects/Gold/gold_spin.png';
import goldCollectUrl from '../../../../sprites/objects/Gold/gold_collect.png';
import meatUrl from '../../../../sprites/objects/items/meat.png';
import heartEmptyUrl from '../../../../sprites/GUI/HUD Containers/Heart Red/empty.png';
import heartFullUrl from '../../../../sprites/GUI/HUD Containers/Heart Red/full.png';
import heartHalfUrl from '../../../../sprites/GUI/HUD Containers/Heart Red/half.png';
import armorEmptyUrl from '../../../../sprites/GUI/HUD Containers/Armor Silver/empty.png';
import armorFullUrl from '../../../../sprites/GUI/HUD Containers/Armor Silver/full.png';
import {
  PLAYER_ATTACK_FRAME_RATE,
  PLAYER_ATTACK_FRAMES,
} from '../combat';
import { createTileTextures, DUNGEON_TEXTURE, TILE_SIZE } from '../textures';

const PLAYER_FRAME = 48;
const SLIME_FRAME = 32;
const SKELETON_FRAME = 32;
const GOLD_FRAME = 25;
const GOLD_SPIN_FRAMES = 7;
const GOLD_COLLECT_FRAMES = 6;
const PLAYER_FRAMES_PER_ROW = 6;
const PLAYER_DEATH_ROW = 9;
const PLAYER_DEATH_FRAMES = 3;
const SLIME_FRAMES_PER_ROW = 7;
const SLIME_DEATH_ROW = 12;
const SLIME_DEATH_FRAMES = 5;

const DIRECTIONS = [
  { name: 'down', idleRow: 0, walkRow: 3, attackRow: 6 },
  { name: 'side', idleRow: 1, walkRow: 4, attackRow: 7 },
  { name: 'up', idleRow: 2, walkRow: 5, attackRow: 8 },
] as const;

const SKELETON_SHEETS = [
  {
    texture: 'skeleton',
    animation: 'skeleton-idle',
    url: skeletonIdleUrl,
    frames: 4,
    frameRate: 4,
    repeat: -1,
  },
  {
    texture: 'skeleton-walk',
    animation: 'skeleton-walk',
    url: skeletonWalkUrl,
    frames: 6,
    frameRate: 8,
    repeat: -1,
  },
  {
    texture: 'skeleton-attack',
    animation: 'skeleton-attack',
    url: skeletonAttackUrl,
    frames: 6,
    frameRate: 10,
    repeat: 0,
  },
  {
    texture: 'skeleton-hurt',
    animation: 'skeleton-hurt',
    url: skeletonHurtUrl,
    frames: 2,
    frameRate: 10,
    repeat: 0,
  },
  {
    texture: 'skeleton-death',
    animation: 'skeleton-death',
    url: skeletonDeathUrl,
    frames: 6,
    frameRate: 8,
    repeat: 0,
  },
] as const;

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    this.load.spritesheet(DUNGEON_TEXTURE, dungeonTilesUrl, {
      frameWidth: TILE_SIZE,
      frameHeight: TILE_SIZE,
    });
    this.load.spritesheet('player', playerSheetUrl, {
      frameWidth: PLAYER_FRAME,
      frameHeight: PLAYER_FRAME,
    });
    this.load.spritesheet('slime', slimeSheetUrl, {
      frameWidth: SLIME_FRAME,
      frameHeight: SLIME_FRAME,
    });
    this.load.spritesheet('gold', goldSpinUrl, {
      frameWidth: GOLD_FRAME,
      frameHeight: GOLD_FRAME,
    });
    this.load.spritesheet('gold-collect', goldCollectUrl, {
      frameWidth: GOLD_FRAME,
      frameHeight: GOLD_FRAME,
    });

    for (const sheet of SKELETON_SHEETS) {
      this.load.spritesheet(sheet.texture, sheet.url, {
        frameWidth: SKELETON_FRAME,
        frameHeight: SKELETON_FRAME,
      });
    }

    this.load.image('food-meat', meatUrl);
    this.load.image('hud-heart-empty', heartEmptyUrl);
    this.load.image('hud-heart-half', heartHalfUrl);
    this.load.image('hud-heart-full', heartFullUrl);
    this.load.image('hud-armor-empty', armorEmptyUrl);
    this.load.image('hud-armor-full', armorFullUrl);
  }

  create(): void {
    createTileTextures(this);
    createPlayerAnimations(this);
    createSlimeAnimations(this);
    createSkeletonAnimations(this);
    createGoldAnimations(this);
    this.scene.start('Dungeon');
  }
}

function createPlayerAnimations(scene: Phaser.Scene): void {
  for (const { name, idleRow, walkRow, attackRow } of DIRECTIONS) {
    scene.anims.create({
      key: `player-idle-${name}`,
      frames: scene.anims.generateFrameNumbers('player', {
        start: idleRow * PLAYER_FRAMES_PER_ROW,
        end: idleRow * PLAYER_FRAMES_PER_ROW + PLAYER_FRAMES_PER_ROW - 1,
      }),
      frameRate: 6,
      repeat: -1,
    });

    scene.anims.create({
      key: `player-walk-${name}`,
      frames: scene.anims.generateFrameNumbers('player', {
        start: walkRow * PLAYER_FRAMES_PER_ROW,
        end: walkRow * PLAYER_FRAMES_PER_ROW + PLAYER_FRAMES_PER_ROW - 1,
      }),
      frameRate: 10,
      repeat: -1,
    });

    scene.anims.create({
      key: `player-attack-${name}`,
      frames: scene.anims.generateFrameNumbers('player', {
        start: attackRow * PLAYER_FRAMES_PER_ROW,
        end: attackRow * PLAYER_FRAMES_PER_ROW + PLAYER_ATTACK_FRAMES - 1,
      }),
      frameRate: PLAYER_ATTACK_FRAME_RATE,
      repeat: 0,
    });
  }

  scene.anims.create({
    key: 'player-death',
    frames: scene.anims.generateFrameNumbers('player', {
      start: PLAYER_DEATH_ROW * PLAYER_FRAMES_PER_ROW,
      end:
        PLAYER_DEATH_ROW * PLAYER_FRAMES_PER_ROW +
        PLAYER_DEATH_FRAMES -
        1,
    }),
    frameRate: 6,
    repeat: 0,
  });
}

function createSlimeAnimations(scene: Phaser.Scene): void {
  for (const { name, idleRow, walkRow } of DIRECTIONS) {
    scene.anims.create({
      key: `slime-idle-${name}`,
      frames: scene.anims.generateFrameNumbers('slime', {
        start: idleRow * SLIME_FRAMES_PER_ROW,
        end: idleRow * SLIME_FRAMES_PER_ROW + 3,
      }),
      frameRate: 5,
      repeat: -1,
    });

    scene.anims.create({
      key: `slime-walk-${name}`,
      frames: scene.anims.generateFrameNumbers('slime', {
        start: walkRow * SLIME_FRAMES_PER_ROW,
        end: walkRow * SLIME_FRAMES_PER_ROW + 5,
      }),
      frameRate: 8,
      repeat: -1,
    });
  }

  scene.anims.create({
    key: 'slime-death',
    frames: scene.anims.generateFrameNumbers('slime', {
      start: SLIME_DEATH_ROW * SLIME_FRAMES_PER_ROW,
      end: SLIME_DEATH_ROW * SLIME_FRAMES_PER_ROW + SLIME_DEATH_FRAMES - 1,
    }),
    frameRate: 8,
    repeat: 0,
  });
}

function createSkeletonAnimations(scene: Phaser.Scene): void {
  for (const sheet of SKELETON_SHEETS) {
    scene.anims.create({
      key: sheet.animation,
      frames: scene.anims.generateFrameNumbers(sheet.texture, {
        start: 0,
        end: sheet.frames - 1,
      }),
      frameRate: sheet.frameRate,
      repeat: sheet.repeat,
    });
  }
}

function createGoldAnimations(scene: Phaser.Scene): void {
  scene.anims.create({
    key: 'gold-spin',
    frames: scene.anims.generateFrameNumbers('gold', {
      start: 0,
      end: GOLD_SPIN_FRAMES - 1,
    }),
    frameRate: 12,
    repeat: -1,
  });

  scene.anims.create({
    key: 'gold-collect',
    frames: scene.anims.generateFrameNumbers('gold-collect', {
      start: 0,
      end: GOLD_COLLECT_FRAMES - 1,
    }),
    frameRate: 12,
    repeat: 0,
  });
}
