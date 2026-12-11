import Phaser from 'phaser';
import {
  generateRoom,
  roomCenterTile,
  type GeneratedRoom,
} from '@roguelike/engine';
import { TILE_SIZE } from '../textures';

const PLAYER_SPEED = 96;

type Facing = 'down' | 'up' | 'side';

interface MovementKeys {
  up: Phaser.Input.Keyboard.Key;
  down: Phaser.Input.Keyboard.Key;
  left: Phaser.Input.Keyboard.Key;
  right: Phaser.Input.Keyboard.Key;
}

export class DungeonScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: MovementKeys;
  private facing: Facing = 'down';

  constructor() {
    super('Dungeon');
  }

  create(): void {
    const seed =
      new URLSearchParams(window.location.search).get('seed')?.trim() || 'demo';
    const generated = generateRoom(seed);

    this.buildRoom(generated);
    this.spawnPlayer(generated);
    this.configureCamera(generated);
    this.buildHud(seed, generated);

    this.cursors = this.input.keyboard!.createCursorKeys();
    this.wasd = this.input.keyboard!.addKeys({
      up: Phaser.Input.Keyboard.KeyCodes.W,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      left: Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
    }) as MovementKeys;
  }

  update(): void {
    const left = this.cursors.left.isDown || this.wasd.left.isDown;
    const right = this.cursors.right.isDown || this.wasd.right.isDown;
    const up = this.cursors.up.isDown || this.wasd.up.isDown;
    const down = this.cursors.down.isDown || this.wasd.down.isDown;

    const direction = new Phaser.Math.Vector2(
      Number(right) - Number(left),
      Number(down) - Number(up),
    );
    const moving = direction.lengthSq() > 0;

    if (moving) {
      if (Math.abs(direction.x) >= Math.abs(direction.y)) {
        this.facing = 'side';
        this.player.setFlipX(direction.x < 0);
      } else {
        this.facing = direction.y < 0 ? 'up' : 'down';
        this.player.setFlipX(false);
      }
      direction.normalize().scale(PLAYER_SPEED);
    }

    this.player.anims.play(
      `player-${moving ? 'walk' : 'idle'}-${this.facing}`,
      true,
    );
    this.player.setVelocity(direction.x, direction.y);
  }

  private buildRoom(generated: GeneratedRoom): void {
    const { grid } = generated;
    const worldWidth = grid.width * TILE_SIZE;
    const worldHeight = grid.height * TILE_SIZE;

    this.physics.world.setBounds(0, 0, worldWidth, worldHeight);

    this.walls = this.physics.add.staticGroup();

    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const centerX = x * TILE_SIZE + TILE_SIZE / 2;
        const centerY = y * TILE_SIZE + TILE_SIZE / 2;

        if (grid.tiles[y]![x] === 'wall') {
          this.walls.create(centerX, centerY, 'wall');
        } else {
          this.add.image(centerX, centerY, 'floor');
        }
      }
    }
  }

  private spawnPlayer(generated: GeneratedRoom): void {
    const spawn = roomCenterTile(generated.room.rect);

    this.player = this.physics.add.sprite(
      spawn.x * TILE_SIZE + TILE_SIZE / 2,
      spawn.y * TILE_SIZE + TILE_SIZE / 2 + 2,
      'player',
    );
    this.player.setOrigin(0.5, 0.875);
    this.player.setDepth(10);
    this.player.setCollideWorldBounds(true);

    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setSize(12, 8);
    body.setOffset(18, 34);

    this.physics.add.collider(this.player, this.walls);
    this.player.anims.play('player-idle-down');
  }

  private configureCamera(generated: GeneratedRoom): void {
    const { grid } = generated;
    const worldWidth = grid.width * TILE_SIZE;
    const worldHeight = grid.height * TILE_SIZE;

    const camera = this.cameras.main;
    camera.centerOn(worldWidth / 2, worldHeight / 2);
    camera.setRoundPixels(true);
  }

  private buildHud(seed: string, generated: GeneratedRoom): void {
    const { room } = generated;

    const hud = this.add
      .text(
        6,
        4,
        `Semilla: ${seed}\nSala ${room.rect.w}x${room.rect.h} · ${room.role}\nWASD / Flechas para moverte`,
        {
          fontFamily: 'monospace',
          fontSize: '8px',
          color: '#e8e4ff',
          lineSpacing: 2,
        },
      )
      .setResolution(2)
      .setScrollFactor(0)
      .setDepth(100);

    this.add
      .rectangle(3, 2, hud.width + 6, hud.height + 4, 0x07070b, 0.72)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(99);
  }
}
