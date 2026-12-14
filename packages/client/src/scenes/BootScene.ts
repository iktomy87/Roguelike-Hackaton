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
import chestObjectUrl from '../../../../sprites/objects/chest_01.png';
import soldierIdleUrl from '../../../../sprites/characters/Soldier/Human_Soldier_Sword_Shield_Idle-Sheet.png';
import soldierWalkUrl from '../../../../sprites/characters/Soldier/Human_Soldier_Sword_Shield_Walk-Sheet.png';
import soldierAttackUrl from '../../../../sprites/characters/Soldier/Human_Soldier_Sword_Shield_Attack1-Sheet.png';
import friendlySlimeIdleUrl from '../../../../sprites/characters/Friendly_Slime/Monster_Slime_Idle-Sheet.png';
import friendlySlimeWalkUrl from '../../../../sprites/characters/Friendly_Slime/Monster_Slime_Walk-Sheet.png';
import friendlySlimeAttackUrl from '../../../../sprites/characters/Friendly_Slime/Monster_Slime_Attack1-Sheet.png';
import heartEmptyUrl from '../../../../sprites/GUI/HUD Containers/Heart Red/empty.png';
import heartFullUrl from '../../../../sprites/GUI/HUD Containers/Heart Red/full.png';
import heartHalfUrl from '../../../../sprites/GUI/HUD Containers/Heart Red/half.png';
import armorEmptyUrl from '../../../../sprites/GUI/HUD Containers/Armor Silver/empty.png';
import armorFullUrl from '../../../../sprites/GUI/HUD Containers/Armor Silver/full.png';
import menuBackgroundUrl from '../../../../sprites/GUI/Menu/fondo.jpeg';
import menuTitleUrl from '../../../../sprites/GUI/Menu/titulo.png';
import menuHeartFullUrl from '../../../../sprites/GUI/HUD Containers/Heart Red/full.png';
import menuHeartEmptyUrl from '../../../../sprites/GUI/HUD Containers/Heart Red/empty.png';
import menuArmorFullUrl from '../../../../sprites/GUI/HUD Containers/Armor Silver/full.png';
import menuArmorEmptyUrl from '../../../../sprites/GUI/HUD Containers/Armor Silver/empty.png';
import menuDropFullUrl from '../../../../sprites/GUI/HUD Containers/Drop/full.png';
import scrubSlayerUrl from "../../../../sound/music/Scrub Slayer  - Cody O'Quinn - 01 Scrub Slayer .mp3";
import hardWayUrl from "../../../../sound/music/We're Doing This The Hard Way - Cody O’Quinn.mp3";
import coinSfxUrl from '../../../../sound/sfx/coin.wav';
import crunchQuickSfxUrl from '../../../../sound/sfx/crunch_quick.wav';
import heartCollectSfxUrl from '../../../../sound/sfx/heart_collect.wav';
import hurtSfxUrl from '../../../../sound/sfx/hurt.wav';
import itemEquipSfxUrl from '../../../../sound/sfx/item_equip.wav';
import loseSfxUrl from '../../../../sound/sfx/lose.wav';
import swipeSfxUrl from '../../../../sound/sfx/swipe.wav';

const itemIconUrls = import.meta.glob('../../../../sprites/objects/items/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

import {
  MUSIC_BOSS_KEY,
  MUSIC_COMMON_KEY,
  SFX,
} from '../audio';
import {
  PLAYER_ATTACK_FRAME_RATE,
  PLAYER_ATTACK_FRAMES,
} from '../combat';
import {
  CHEST_OBJECT_TEXTURE,
  createTileTextures,
  DUNGEON_TEXTURE,
  TILE_SIZE,
} from '../textures';

const PLAYER_FRAME = 48;
const SLIME_FRAME = 32;
const SKELETON_FRAME = 32;
const NPC_FRAME = 96;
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
    this.load.spritesheet(CHEST_OBJECT_TEXTURE, chestObjectUrl, {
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

    this.load.spritesheet('npc-soldier', soldierIdleUrl, {
      frameWidth: NPC_FRAME,
      frameHeight: NPC_FRAME,
    });
    this.load.spritesheet('npc-soldier-walk', soldierWalkUrl, {
      frameWidth: NPC_FRAME,
      frameHeight: NPC_FRAME,
    });
    this.load.spritesheet('npc-friendly-slime', friendlySlimeIdleUrl, {
      frameWidth: NPC_FRAME,
      frameHeight: NPC_FRAME,
    });
    this.load.spritesheet('npc-friendly-slime-walk', friendlySlimeWalkUrl, {
      frameWidth: NPC_FRAME,
      frameHeight: NPC_FRAME,
    });
    this.load.spritesheet('npc-soldier-attack', soldierAttackUrl, {
      frameWidth: NPC_FRAME,
      frameHeight: NPC_FRAME,
    });
    this.load.spritesheet('npc-friendly-slime-attack', friendlySlimeAttackUrl, {
      frameWidth: NPC_FRAME,
      frameHeight: NPC_FRAME,
    });

    for (const [path, url] of Object.entries(itemIconUrls)) {
      const name = path.split('/').pop()!.replace(/\.png$/, '');
      this.load.image(`item-${name}`, url);
    }
    this.load.image('hud-heart-empty', heartEmptyUrl);
    this.load.image('hud-heart-half', heartHalfUrl);
    this.load.image('hud-heart-full', heartFullUrl);
    this.load.image('hud-armor-empty', armorEmptyUrl);
    this.load.image('hud-armor-full', armorFullUrl);
    this.load.image('menu-background', menuBackgroundUrl);
    this.load.image('menu-title', menuTitleUrl);
    this.load.image('menu-heart-full', menuHeartFullUrl);
    this.load.image('menu-heart-empty', menuHeartEmptyUrl);
    this.load.image('menu-armor-full', menuArmorFullUrl);
    this.load.image('menu-armor-empty', menuArmorEmptyUrl);
    this.load.image('menu-drop-full', menuDropFullUrl);
    this.load.audio(MUSIC_COMMON_KEY, scrubSlayerUrl);
    this.load.audio(MUSIC_BOSS_KEY, hardWayUrl);
    this.load.audio(SFX.coin.key, coinSfxUrl);
    this.load.audio(SFX.skeletonDeath.key, crunchQuickSfxUrl);
    this.load.audio(SFX.heartCollect.key, heartCollectSfxUrl);
    this.load.audio(SFX.hurt.key, hurtSfxUrl);
    this.load.audio(SFX.itemEquip.key, itemEquipSfxUrl);
    this.load.audio(SFX.lose.key, loseSfxUrl);
    this.load.audio(SFX.swipe.key, swipeSfxUrl);
  }

  create(): void {
    createTileTextures(this);
    createPlayerAnimations(this);
    createSlimeAnimations(this);
    createSkeletonAnimations(this);
    createGoldAnimations(this);
    createNpcAnimations(this);
    this.scene.start('Menu');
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

function createNpcAnimations(scene: Phaser.Scene): void {
  scene.anims.create({
    key: 'npc-soldier-idle',
    frames: scene.anims.generateFrameNumbers('npc-soldier', {
      start: 0,
      end: 5,
    }),
    frameRate: 5,
    repeat: -1,
  });
  scene.anims.create({
    key: 'npc-soldier-walk',
    frames: scene.anims.generateFrameNumbers('npc-soldier-walk', {
      start: 0,
      end: 7,
    }),
    frameRate: 8,
    repeat: -1,
  });
  scene.anims.create({
    key: 'npc-friendly-slime-idle',
    frames: scene.anims.generateFrameNumbers('npc-friendly-slime', {
      start: 0,
      end: 5,
    }),
    frameRate: 4,
    repeat: -1,
  });
  scene.anims.create({
    key: 'npc-friendly-slime-walk',
    frames: scene.anims.generateFrameNumbers('npc-friendly-slime-walk', {
      start: 0,
      end: 7,
    }),
    frameRate: 8,
    repeat: -1,
  });
  scene.anims.create({
    key: 'npc-soldier-attack',
    frames: scene.anims.generateFrameNumbers('npc-soldier-attack', {
      start: 0,
      end: 7,
    }),
    frameRate: 16,
    repeat: 0,
  });
  scene.anims.create({
    key: 'npc-friendly-slime-attack',
    frames: scene.anims.generateFrameNumbers('npc-friendly-slime-attack', {
      start: 0,
      end: 7,
    }),
    frameRate: 16,
    repeat: 0,
  });
}
