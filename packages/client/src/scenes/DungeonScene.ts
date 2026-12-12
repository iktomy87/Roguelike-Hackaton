import Phaser from 'phaser';
import {
  createLevel,
  getDoorAt,
  getDoorTransition,
  getLevelRoom,
  LEVEL_SEED,
  type GameLevel,
  type LevelRoom,
  type TileCoord,
} from '@roguelike/engine';
import { TILE_SIZE } from '../textures';

const PLAYER_SPEED = 96;
const DOOR_COOLDOWN_MS = 450;
const CAMERA_VIEW_WIDTH_TILES = 16;
const CAMERA_VIEW_HEIGHT_TILES = 9;
const CAMERA_FOLLOW_LERP = 0.12;

const ROOM_LABELS: Record<LevelRoom['type'], string> = {
  enemy: 'combate',
  treasure: 'tesoro',
  boss: 'jefe',
};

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
  private level!: GameLevel;
  private currentRoom!: LevelRoom;
  private roomObjects: Phaser.GameObjects.GameObject[] = [];
  private backdrop!: Phaser.GameObjects.TileSprite;
  private doorCooldownUntil = 0;

  constructor() {
    super('Dungeon');
  }

  create(): void {
    const params = new URLSearchParams(window.location.search);
    const seed = params.get('seed')?.trim() || LEVEL_SEED;
    this.level = createLevel(seed);

    this.walls = this.physics.add.staticGroup();
    this.backdrop = this.add
      .tileSprite(0, 0, TILE_SIZE, TILE_SIZE, 'bedrock')
      .setDepth(-10);

    this.createPlayer();
    this.physics.add.collider(this.player, this.walls);

    const startRoom = getLevelRoom(this.level, this.level.startRoomId);
    this.enterRoom(
      startRoom.id,
      startRoom.spawn ?? this.getRoomCenter(startRoom),
    );

    this.cursors = this.input.keyboard!.createCursorKeys();
    this.wasd = this.input.keyboard!.addKeys({
      up: Phaser.Input.Keyboard.KeyCodes.W,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      left: Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
    }) as MovementKeys;

    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    });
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
    this.checkDoorTransition();
  }

  private createPlayer(): void {
    this.player = this.physics.add.sprite(TILE_SIZE / 2, TILE_SIZE / 2, 'player');
    this.player.setOrigin(0.5, 0.875);
    this.player.setDepth(10);
    this.player.setCollideWorldBounds(true);

    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setSize(12, 8);
    body.setOffset(18, 34);

    this.player.anims.play('player-idle-down');
  }

  private enterRoom(roomId: string, spawn: TileCoord): void {
    this.currentRoom = getLevelRoom(this.level, roomId);
    this.clearRoom();
    this.buildRoom(this.currentRoom);
    this.updateBackdrop(this.currentRoom);
    this.placePlayer(spawn);
    this.configureCamera(this.currentRoom);
    this.updateHud();
  }

  private clearRoom(): void {
    for (const object of this.roomObjects) {
      object.destroy();
    }
    this.roomObjects = [];
    this.walls.clear(true, true);
  }

  private buildRoom(room: LevelRoom): void {
    const worldWidth = room.width * TILE_SIZE;
    const worldHeight = room.height * TILE_SIZE;
    this.physics.world.setBounds(0, 0, worldWidth, worldHeight);

    for (let y = 0; y < room.height; y++) {
      const row = room.rows[y]!;
      for (let x = 0; x < room.width; x++) {
        const tile = row[x]!;
        const centerX = x * TILE_SIZE + TILE_SIZE / 2;
        const centerY = y * TILE_SIZE + TILE_SIZE / 2;

        if (tile === '#') {
          const wall = this.walls.create(centerX, centerY, 'wall');
          wall.setDepth(2);
          continue;
        }

        this.addRoomImage(centerX, centerY, 'floor', 0);

        if (tile === 'C') {
          const cover = this.walls.create(centerX, centerY, 'cover');
          cover.setDepth(2);
        } else if (tile === 'P') {
          const door = getDoorAt(room, x, y);
          const image = this.addRoomImage(centerX, centerY, 'door', 2);
          if (door?.side === 'E' || door?.side === 'O') {
            image.setAngle(90);
          }
        } else if (tile === 'E') {
          this.addRoomImage(centerX, centerY, 'enemy', 5);
        } else if (tile === 'T') {
          this.addRoomImage(centerX, centerY, 'treasure', 5);
        } else if (tile === 'B') {
          this.addRoomImage(centerX, centerY, 'boss', 5);
        }
      }
    }
  }

  private addRoomImage(
    x: number,
    y: number,
    texture: string,
    depth: number,
  ): Phaser.GameObjects.Image {
    const image = this.add.image(x, y, texture).setDepth(depth);
    this.roomObjects.push(image);
    return image;
  }

  private placePlayer(tile: TileCoord): void {
    const x = tile.x * TILE_SIZE + TILE_SIZE / 2;
    const y = tile.y * TILE_SIZE + TILE_SIZE / 2 + 2;

    this.player.setPosition(x, y);
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.reset(x, y);
    this.player.setVelocity(0, 0);
  }

  private checkDoorTransition(): void {
    if (this.time.now < this.doorCooldownUntil) {
      return;
    }

    const body = this.player.body as Phaser.Physics.Arcade.Body;
    const tileX = Math.floor(body.center.x / TILE_SIZE);
    const tileY = Math.floor(body.center.y / TILE_SIZE);
    const door = getDoorAt(this.currentRoom, tileX, tileY);
    if (!door) {
      return;
    }

    const transition = getDoorTransition(
      this.level,
      this.currentRoom.id,
      door.x,
      door.y,
    );
    if (!transition) {
      return;
    }

    this.doorCooldownUntil = this.time.now + DOOR_COOLDOWN_MS;
    this.enterRoom(transition.room.id, transition.spawn);
  }

  private updateBackdrop(room: LevelRoom): void {
    const worldWidth = room.width * TILE_SIZE;
    const worldHeight = room.height * TILE_SIZE;

    this.backdrop.setTexture('bedrock');
    this.backdrop.setPosition(worldWidth / 2, worldHeight / 2);
  }

  private getZoom(): number {
    const zoom = Math.min(
      this.scale.width / (CAMERA_VIEW_WIDTH_TILES * TILE_SIZE),
      this.scale.height / (CAMERA_VIEW_HEIGHT_TILES * TILE_SIZE),
    );
    return Math.max(zoom, 0.25);
  }

  private configureCamera(room: LevelRoom): void {
    const worldWidth = room.width * TILE_SIZE;
    const worldHeight = room.height * TILE_SIZE;

    const camera = this.cameras.main;
    camera.setSize(this.scale.width, this.scale.height);
    const zoom = this.getZoom();
    camera.setZoom(zoom);
    camera.setBounds(0, 0, worldWidth, worldHeight);
    camera.startFollow(
      this.player,
      true,
      CAMERA_FOLLOW_LERP,
      CAMERA_FOLLOW_LERP,
    );
    camera.centerOn(this.player.x, this.player.y);
    camera.setRoundPixels(true);

    const padding = TILE_SIZE * 4;
    this.backdrop.setSize(
      Math.max(worldWidth, this.scale.width / zoom + padding),
      Math.max(worldHeight, this.scale.height / zoom + padding),
    );
    this.backdrop.setPosition(worldWidth / 2, worldHeight / 2);
  }

  private getRoomCenter(room: LevelRoom): TileCoord {
    return {
      x: Math.floor(room.width / 2),
      y: Math.floor(room.height / 2),
    };
  }

  private handleResize(): void {
    this.configureCamera(this.currentRoom);
  }

  private updateHud(): void {
    const hud = document.getElementById('hud');
    if (!hud) {
      return;
    }

    const room = this.currentRoom;
    const doors = room.doors.map((door) => door.side).join(' ');
    hud.textContent = `Semilla: ${this.level.seed}\nSala ${room.id} · ${ROOM_LABELS[room.type]} · ${room.width}x${room.height}\nPuertas: ${doors}`;
  }
}
