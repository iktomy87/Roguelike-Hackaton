import Phaser from 'phaser';
import {
  createPlayerStats,
  damagePlayer,
  generateFloor,
  getFloorDoorAt,
  getFloorRoom,
  getFloorTransition,
  healPlayer,
  isPlayerAlive,
  rollAttackDamage,
  type Floor,
  type FloorEnemyKind,
  type FloorRoom,
  type PlacedDecor,
  type PlayerStats,
  type TileCoord,
} from '@roguelike/engine';
import {
  PLAYER_ATTACK_ARC_DOT,
  PLAYER_ATTACK_COOLDOWN_MS,
  PLAYER_ATTACK_DURATION_MS,
  PLAYER_ATTACK_HIT_DELAY_MS,
  PLAYER_ATTACK_RANGE,
} from '../combat';
import { DUNGEON_TEXTURE, TILE_SIZE, VOID_COLOR } from '../textures';

const DEFAULT_SEED = 'demo';
const LIGHT_COLORS: Readonly<Record<string, number>> = {
  torch: 0xffd27a,
  brazier: 0xff7a4a,
  candle: 0x7ab8ff,
  'orb-blue': 0x6ab4ff,
  'orb-green': 0x6aff8c,
};
const PLAYER_SPEED = 96;
const DOOR_COOLDOWN_MS = 450;
const CAMERA_VIEW_WIDTH_TILES = 16;
const CAMERA_VIEW_HEIGHT_TILES = 9;
const CAMERA_FOLLOW_LERP = 0.12;

type EnemyKind = FloorEnemyKind;
type IdlePattern = 'horizontal' | 'vertical' | 'circle';

interface EnemyIdleState {
  anchorX: number;
  anchorY: number;
  pattern: IdlePattern;
  direction: 1 | -1;
  angle: number;
  targetX: number;
  targetY: number;
  stuckMs: number;
  stuckCount: number;
  lastX: number;
  lastY: number;
}

const ENEMY_ORIGIN_Y: Record<EnemyKind, number> = {
  slime: 23 / 32,
  skeleton: 30 / 32,
};

const ENEMY_MAX_HP: Record<EnemyKind, number> = {
  slime: 60,
  skeleton: 100,
};
const ENEMY_DAMAGE: Record<EnemyKind, number> = {
  slime: 10,
  skeleton: 20,
};
const ENEMY_ATTACK_RANGE: Record<EnemyKind, number> = {
  slime: 20,
  skeleton: 34,
};
const ENEMY_ATTACK_COOLDOWN_MS: Record<EnemyKind, number> = {
  slime: 900,
  skeleton: 1400,
};
const ENEMY_ATTACK_ANIM_MS = 600;
const PLAYER_HIT_INVULNERABILITY_MS = 700;
const COIN_DROP_CHANCE = 0.6;
const COIN_DROP_SCALE = 0.5;
const FOOD_DROP_CHANCE_WOUNDED = 0.3;
const FOOD_DROP_CHANCE_LOW = 0.6;
const FOOD_DROP_SCALE = 0.75;
const HEART_COUNT = 3;
const ENEMY_SPEED: Record<EnemyKind, number> = {
  slime: 36,
  skeleton: 12,
};
const ENEMY_IDLE_SPEED: Record<EnemyKind, number> = {
  slime: 20,
  skeleton: 10,
};
const ENEMY_DETECTION_RANGE = TILE_SIZE * 4;
const ENEMY_IDLE_RADIUS = TILE_SIZE * 1.5;
const ENEMY_IDLE_STUCK_MS = 350;
const ENEMY_IDLE_CIRCLE_PERIOD_SECONDS = 12;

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
  private enemies!: Phaser.Physics.Arcade.Group;
  private coins!: Phaser.Physics.Arcade.Group;
  private foods!: Phaser.Physics.Arcade.Group;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: MovementKeys;
  private attackKeySpace!: Phaser.Input.Keyboard.Key;
  private attackKeyJ!: Phaser.Input.Keyboard.Key;
  private restartKey!: Phaser.Input.Keyboard.Key;
  private facing: Facing = 'down';
  private floor!: Floor;
  private currentRoom!: FloorRoom;
  private roomObjects: Phaser.GameObjects.GameObject[] = [];
  private roomTweens: Phaser.Tweens.Tween[] = [];
  private playerStats!: PlayerStats;
  private doorCooldownUntil = 0;
  private attackUntil = 0;
  private attackCooldownUntil = 0;
  private playerHitUntil = 0;
  private playerDead = false;

  constructor() {
    super('Dungeon');
  }

  create(): void {
    const params = new URLSearchParams(window.location.search);
    const seed = params.get('seed')?.trim() || DEFAULT_SEED;
    const floorNumber = Math.max(1, Math.floor(Number(params.get('floor'))) || 1);
    this.playerDead = false;
    this.playerHitUntil = 0;
    this.doorCooldownUntil = 0;
    this.facing = 'down';
    this.floor = generateFloor(seed, { floor: floorNumber });
    this.cameras.main.setBackgroundColor(VOID_COLOR);
    this.playerStats = createPlayerStats();
    this.registry.set('playerStats', this.playerStats);
    this.registry.set('coins', 0);
    this.scene.launch('Hud');

    this.walls = this.physics.add.staticGroup();
    this.enemies = this.physics.add.group();
    this.coins = this.physics.add.group();
    this.foods = this.physics.add.group();

    this.createPlayer();
    this.physics.add.collider(this.player, this.walls);
    this.physics.add.collider(this.player, this.enemies);
    this.physics.add.collider(this.enemies, this.walls);
    this.physics.add.collider(this.enemies, this.enemies);
    this.physics.add.overlap(this.player, this.coins, (_player, coin) => {
      this.collectCoin(coin as Phaser.Physics.Arcade.Sprite);
    });
    this.physics.add.overlap(this.player, this.foods, (_player, food) => {
      this.collectFood(food as Phaser.Physics.Arcade.Sprite);
    });

    const startRoom = getFloorRoom(this.floor, this.floor.startRoomId);
    this.enterRoom(startRoom.id, this.getPlayerSpawn(startRoom));

    this.cursors = this.input.keyboard!.createCursorKeys();
    this.wasd = this.input.keyboard!.addKeys({
      up: Phaser.Input.Keyboard.KeyCodes.W,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      left: Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
    }) as MovementKeys;
    this.attackKeySpace = this.input.keyboard!.addKey(
      Phaser.Input.Keyboard.KeyCodes.SPACE,
    );
    this.attackKeyJ = this.input.keyboard!.addKey(
      Phaser.Input.Keyboard.KeyCodes.J,
    );
    this.restartKey = this.input.keyboard!.addKey(
      Phaser.Input.Keyboard.KeyCodes.R,
    );
    this.input.keyboard!.addCapture([
      Phaser.Input.Keyboard.KeyCodes.SPACE,
      Phaser.Input.Keyboard.KeyCodes.J,
    ]);
    this.input.mouse?.disableContextMenu();
    this.input.on(
      Phaser.Input.Events.POINTER_DOWN,
      this.handlePointerDown,
      this,
    );

    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize, this);
      this.input.off(
        Phaser.Input.Events.POINTER_DOWN,
        this.handlePointerDown,
        this,
      );
    });
  }

  update(_time: number, delta: number): void {
    if (!isPlayerAlive(this.playerStats)) {
      this.handlePlayerDeath();
      if (Phaser.Input.Keyboard.JustDown(this.restartKey)) {
        this.scene.stop('Hud');
        this.scene.restart();
      }
      return;
    }

    const left = this.cursors.left.isDown || this.wasd.left.isDown;
    const right = this.cursors.right.isDown || this.wasd.right.isDown;
    const up = this.cursors.up.isDown || this.wasd.up.isDown;
    const down = this.cursors.down.isDown || this.wasd.down.isDown;
    const wasAttacking = this.time.now < this.attackUntil;

    const direction = new Phaser.Math.Vector2(
      Number(right) - Number(left),
      Number(down) - Number(up),
    );
    const moving = direction.lengthSq() > 0;

    if (!wasAttacking && moving) {
      if (Math.abs(direction.x) >= Math.abs(direction.y)) {
        this.facing = 'side';
        this.player.setFlipX(direction.x < 0);
      } else {
        this.facing = direction.y < 0 ? 'up' : 'down';
        this.player.setFlipX(false);
      }
      direction.normalize().scale(PLAYER_SPEED);
    } else if (!wasAttacking) {
      direction.set(0, 0);
    }

    const attackPressedSpace = Phaser.Input.Keyboard.JustDown(
      this.attackKeySpace,
    );
    const attackPressedJ = Phaser.Input.Keyboard.JustDown(this.attackKeyJ);
    if (attackPressedSpace || attackPressedJ) {
      this.tryAttack();
    }

    if (this.time.now < this.attackUntil) {
      this.player.setVelocity(0, 0);
    } else {
      this.player.anims.play(
        `player-${moving ? 'walk' : 'idle'}-${this.facing}`,
        true,
      );
      this.player.setVelocity(direction.x, direction.y);
    }

    this.updateEnemies(delta);

    if (!isPlayerAlive(this.playerStats)) {
      this.handlePlayerDeath();
      return;
    }

    this.checkDoorTransition();
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (pointer.leftButtonDown()) {
      this.tryAttack(pointer);
    }
  }

  private tryAttack(pointer?: Phaser.Input.Pointer): void {
    if (!isPlayerAlive(this.playerStats)) {
      return;
    }

    if (this.time.now < this.attackCooldownUntil) {
      return;
    }

    if (pointer) {
      this.facePointer(pointer);
    }

    this.startAttack();
  }

  private facePointer(pointer: Phaser.Input.Pointer): void {
    const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const offsetX = worldPoint.x - this.player.x;
    const offsetY = worldPoint.y - this.player.y;

    if (Math.abs(offsetX) >= Math.abs(offsetY)) {
      this.facing = 'side';
      this.player.setFlipX(offsetX < 0);
      return;
    }

    this.facing = offsetY < 0 ? 'up' : 'down';
    this.player.setFlipX(false);
  }

  private startAttack(): void {
    this.attackCooldownUntil = this.time.now + PLAYER_ATTACK_COOLDOWN_MS;
    this.attackUntil = this.time.now + PLAYER_ATTACK_DURATION_MS;
    this.player.anims.play(`player-attack-${this.facing}`, true);
    this.time.delayedCall(PLAYER_ATTACK_HIT_DELAY_MS, () => {
      this.resolveSwordHit();
    });
  }

  private resolveSwordHit(): void {
    if (!isPlayerAlive(this.playerStats)) {
      return;
    }

    const facing = this.getFacingVector();

    for (const child of this.enemies.getChildren()) {
      const enemy = child as Phaser.Physics.Arcade.Sprite;
      if (!enemy.active || enemy.getData('dead')) {
        continue;
      }

      const offsetX = enemy.x - this.player.x;
      const offsetY = enemy.y - this.player.y;
      const distance = Math.hypot(offsetX, offsetY);
      if (distance <= 0 || distance > PLAYER_ATTACK_RANGE) {
        continue;
      }

      const alignment = (offsetX * facing.x + offsetY * facing.y) / distance;
      if (alignment < PLAYER_ATTACK_ARC_DOT) {
        continue;
      }

      if (this.isSwordPathBlocked(offsetX, offsetY, distance)) {
        continue;
      }

      const kind = enemy.getData('enemyKind') as EnemyKind;
      const roll = rollAttackDamage(this.playerStats);
      this.damageEnemy(enemy, kind, roll.damage, roll.critical);
    }
  }

  private getFacingVector(): Phaser.Math.Vector2 {
    if (this.facing === 'up') {
      return new Phaser.Math.Vector2(0, -1);
    }

    if (this.facing === 'down') {
      return new Phaser.Math.Vector2(0, 1);
    }

    return new Phaser.Math.Vector2(this.player.flipX ? -1 : 1, 0);
  }

  private isSwordPathBlocked(
    offsetX: number,
    offsetY: number,
    distance: number,
  ): boolean {
    const steps = Math.ceil(distance / (TILE_SIZE / 2));

    for (let step = 1; step < steps; step++) {
      const ratio = step / steps;
      const tileX = Math.floor(
        (this.player.x + offsetX * ratio) / TILE_SIZE,
      );
      const tileY = Math.floor(
        (this.player.y + offsetY * ratio) / TILE_SIZE,
      );
      if (this.isBlockedTile(tileX, tileY)) {
        return true;
      }
    }

    return false;
  }

  private hasClearPathToPlayer(
    enemy: Phaser.Physics.Arcade.Sprite,
  ): boolean {
    const offsetX = this.player.x - enemy.x;
    const offsetY = this.player.y - enemy.y;
    const distance = Math.hypot(offsetX, offsetY);
    const steps = Math.max(1, Math.ceil(distance / (TILE_SIZE / 2)));

    for (let step = 1; step < steps; step++) {
      const ratio = step / steps;
      const tileX = Math.floor(
        (enemy.x + offsetX * ratio) / TILE_SIZE,
      );
      const tileY = Math.floor(
        (enemy.y + offsetY * ratio) / TILE_SIZE,
      );
      if (this.isBlockedTile(tileX, tileY)) {
        return false;
      }
    }

    return true;
  }

  private damageEnemy(
    enemy: Phaser.Physics.Arcade.Sprite,
    kind: EnemyKind,
    damage: number,
    critical: boolean,
  ): void {
    const hp = (enemy.getData('hp') as number) - damage;
    enemy.setData('hp', hp);
    enemy.setTint(critical ? 0xffdf6e : 0xff7676);

    this.time.delayedCall(90, () => {
      if (enemy.active) {
        enemy.clearTint();
      }
    });

    if (hp <= 0) {
      this.killEnemy(enemy, kind);
    }
  }

  private killEnemy(
    enemy: Phaser.Physics.Arcade.Sprite,
    kind: EnemyKind,
  ): void {
    if (enemy.getData('dead')) {
      return;
    }

    enemy.setData('dead', true);
    enemy.setData('idleState', null);
    enemy.setVelocity(0, 0);

    const body = enemy.body as Phaser.Physics.Arcade.Body;
    body.enable = false;

    if (Math.random() < COIN_DROP_CHANCE) {
      this.spawnCoin(enemy.x, enemy.y);
    }

    if (Math.random() < this.getFoodDropChance()) {
      this.spawnFood(enemy.x + 6, enemy.y);
    }

    enemy.clearTint();
    enemy.anims.play(
      kind === 'skeleton' ? 'skeleton-death' : 'slime-death',
      true,
    );
    enemy.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      enemy.destroy();
    });
  }

  private spawnCoin(x: number, y: number): void {
    const coin = this.coins.create(
      x,
      y - 6,
      'gold',
    ) as Phaser.Physics.Arcade.Sprite;
    coin.setDepth(4);
    coin.setScale(COIN_DROP_SCALE);
    coin.setData('collected', false);

    const body = coin.body as Phaser.Physics.Arcade.Body;
    body.setSize(25, 25);
    body.setAllowGravity(false);
    body.setImmovable(true);

    coin.anims.play('gold-spin');
  }

  private collectCoin(coin: Phaser.Physics.Arcade.Sprite): void {
    if (!coin.active || coin.getData('collected')) {
      return;
    }

    coin.setData('collected', true);
    const body = coin.body as Phaser.Physics.Arcade.Body;
    body.enable = false;

    const coins =
      (this.registry.get('coins') as number | undefined) ?? 0;
    this.registry.set('coins', coins + 1);

    coin.anims.play('gold-collect', true);
    coin.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (coin.active) {
        coin.destroy();
      }
    });
  }

  private getFoodDropChance(): number {
    const { hp, maxHp } = this.playerStats;
    if (hp >= maxHp) {
      return 0;
    }

    return hp <= maxHp / 2
      ? FOOD_DROP_CHANCE_LOW
      : FOOD_DROP_CHANCE_WOUNDED;
  }

  private spawnFood(x: number, y: number): void {
    const food = this.foods.create(
      x,
      y - 4,
      'food-meat',
    ) as Phaser.Physics.Arcade.Sprite;
    food.setDepth(4);
    food.setScale(FOOD_DROP_SCALE);
    food.setData('collected', false);

    const body = food.body as Phaser.Physics.Arcade.Body;
    body.setSize(16, 16);
    body.setAllowGravity(false);
    body.setImmovable(true);
  }

  private collectFood(food: Phaser.Physics.Arcade.Sprite): void {
    if (
      !food.active ||
      food.getData('collected') ||
      !isPlayerAlive(this.playerStats)
    ) {
      return;
    }

    food.setData('collected', true);
    const body = food.body as Phaser.Physics.Arcade.Body;
    body.enable = false;

    const healAmount = Math.ceil(
      this.playerStats.maxHp / HEART_COUNT,
    );
    const healed = healPlayer(this.playerStats, healAmount);
    if (healed > 0) {
      this.registry.set('playerStats', this.playerStats);
    }

    this.tweens.add({
      targets: food,
      y: food.y - 8,
      alpha: 0,
      duration: 180,
      onComplete: () => {
        if (food.active) {
          food.destroy();
        }
      },
    });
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
    this.currentRoom = getFloorRoom(this.floor, roomId);
    this.attackUntil = 0;
    this.attackCooldownUntil = 0;
    this.clearRoom();
    this.buildRoom(this.currentRoom);
    this.registry.set(
      'roomInfo',
      `Piso ${this.floor.floor} · ${this.currentRoom.id} · ${this.currentRoom.decorated.archetype.name}`,
    );
    this.placePlayer(spawn);
    this.configureCamera(this.currentRoom);
  }

  private clearRoom(): void {
    for (const tween of this.roomTweens) {
      tween.remove();
    }
    this.roomTweens = [];
    for (const object of this.roomObjects) {
      object.destroy();
    }
    this.roomObjects = [];
    this.walls.clear(true, true);
    this.enemies.clear(true, true);
    this.coins.clear(true, true);
    this.foods.clear(true, true);
  }

  private buildRoom(room: FloorRoom): void {
    const decorated = room.decorated;
    const { grid } = decorated;
    this.physics.world.setBounds(
      0,
      0,
      grid.width * TILE_SIZE,
      grid.height * TILE_SIZE,
    );

    const isOpen = (x: number, y: number): boolean => {
      const tile = grid.tiles[y]?.[x];
      return tile !== undefined && tile !== 'wall';
    };
    // Los muros que no tocan espacio transitable no necesitan colisionador.
    const touchesOpenSpace = (x: number, y: number): boolean => {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (isOpen(x + dx, y + dy)) {
            return true;
          }
        }
      }
      return false;
    };

    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const tile = grid.tiles[y]![x]!;
        const centerX = x * TILE_SIZE + TILE_SIZE / 2;
        const centerY = y * TILE_SIZE + TILE_SIZE / 2;

        if (tile === 'wall') {
          this.addTileImage(centerX, centerY, decorated.wallFrames[y]![x]!, 2);
          if (touchesOpenSpace(x, y)) {
            this.addBlocker(centerX, centerY);
          }
          continue;
        }

        this.addTileImage(centerX, centerY, decorated.floorFrames[y]![x]!, 0);

        if (tile === 'door') {
          const shade = this.add
            .rectangle(centerX, centerY, TILE_SIZE, TILE_SIZE, 0x000000, 0.4)
            .setDepth(1);
          this.roomObjects.push(shade);
        }
        if (decorated.blockedMovement[y]![x]) {
          this.addBlocker(centerX, centerY);
        }
      }
    }

    for (const placed of decorated.decor) {
      this.addDecor(placed);
    }

    for (const spawn of decorated.spawns) {
      const centerX = spawn.x * TILE_SIZE + TILE_SIZE / 2;
      const centerY = spawn.y * TILE_SIZE + TILE_SIZE / 2;
      if (spawn.kind === 'boss') {
        this.addRoomImage(centerX, centerY, 'boss', 5);
      } else if (spawn.kind === 'exit') {
        this.addRoomImage(centerX, centerY, 'exit', 1.5);
      } else if (spawn.kind === 'npc') {
        this.addRoomImage(centerX, centerY, 'npc', 5);
      } else if (spawn.kind === 'shop') {
        this.addRoomImage(centerX, centerY, 'shop', 5);
      }
    }

    this.spawnEnemies(room);
  }

  private addTileImage(
    x: number,
    y: number,
    frame: number,
    depth: number,
  ): Phaser.GameObjects.Image {
    const image = this.add
      .image(x, y, DUNGEON_TEXTURE, frame)
      .setDepth(depth);
    this.roomObjects.push(image);
    return image;
  }

  private addBlocker(x: number, y: number): void {
    const blocker = this.walls.create(
      x,
      y,
      'blocker',
    ) as Phaser.Physics.Arcade.Sprite;
    blocker.setVisible(false);
  }

  private addDecor(placed: PlacedDecor): void {
    const cells = placed.w * placed.h;
    for (let yy = 0; yy < placed.h; yy++) {
      for (let xx = 0; xx < placed.w; xx++) {
        const frame =
          placed.frames.length === cells
            ? placed.frames[yy * placed.w + xx]!
            : placed.frame;
        const depth = placed.blocksMovement ? 3 + (placed.y + yy) * 0.01 : 1;
        this.addTileImage(
          (placed.x + xx) * TILE_SIZE + TILE_SIZE / 2,
          (placed.y + yy) * TILE_SIZE + TILE_SIZE / 2,
          frame,
          depth,
        );
      }
    }

    if (placed.emitsLight) {
      this.addGlow(placed);
    }
  }

  private addGlow(placed: PlacedDecor): void {
    const x = (placed.x + placed.w / 2) * TILE_SIZE;
    const y = (placed.y + placed.h / 2) * TILE_SIZE;
    const glow = this.add
      .image(x, y, 'glow')
      .setDepth(6)
      .setScale(1.6)
      .setAlpha(0.4)
      .setTint(LIGHT_COLORS[placed.catalogId] ?? 0xffffff)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.roomObjects.push(glow);
    this.roomTweens.push(
      this.tweens.add({
        targets: glow,
        alpha: { from: 0.28, to: 0.5 },
        duration: 700 + ((placed.x * 31 + placed.y * 17) % 500),
        yoyo: true,
        repeat: -1,
      }),
    );
  }

  private isBlockedTile(x: number, y: number): boolean {
    const { grid, blockedMovement } = this.currentRoom.decorated;
    const tile = grid.tiles[y]?.[x];
    return tile === undefined || tile === 'wall' || blockedMovement[y]![x]!;
  }

  private getPlayerSpawn(room: FloorRoom): TileCoord {
    const spawn = room.decorated.spawns.find((s) => s.kind === 'player');
    return spawn
      ? { x: spawn.x, y: spawn.y }
      : {
          x: Math.floor(room.decorated.grid.width / 2),
          y: Math.floor(room.decorated.grid.height / 2),
        };
  }

  private spawnEnemies(room: FloorRoom): void {
    for (const enemy of room.enemies) {
      this.spawnEnemy(enemy.kind, { x: enemy.x, y: enemy.y });
    }
  }

  private spawnEnemy(kind: EnemyKind, tile: TileCoord): void {
    const x = tile.x * TILE_SIZE + TILE_SIZE / 2;
    const y = tile.y * TILE_SIZE + TILE_SIZE / 2 + 2;
    const enemy = this.enemies.create(
      x,
      y,
      kind,
    ) as Phaser.Physics.Arcade.Sprite;

    enemy.setOrigin(0.5, ENEMY_ORIGIN_Y[kind]);
    enemy.setDepth(5);
    enemy.setCollideWorldBounds(true);
    enemy.setData('enemyKind', kind);
    enemy.setData('facing', 'down');
    enemy.setData('flipX', false);
    enemy.setData('hp', ENEMY_MAX_HP[kind]);
    enemy.setData('maxHp', ENEMY_MAX_HP[kind]);
    enemy.setData('dead', false);
    enemy.setData('nextAttackAt', 0);
    enemy.setData('attackAnimUntil', 0);

    const idlePattern: IdlePattern =
      kind === 'skeleton'
        ? 'circle'
        : (tile.x + tile.y) % 2 === 0
          ? 'horizontal'
          : 'vertical';
    enemy.setData('idlePattern', idlePattern);

    const body = enemy.body as Phaser.Physics.Arcade.Body;
    body.setSize(10, kind === 'slime' ? 6 : 8);
    body.setOffset(kind === 'slime' ? 11 : 12, kind === 'slime' ? 17 : 21);

    enemy.anims.play(kind === 'skeleton' ? 'skeleton-idle' : 'slime-idle-down');
  }

  private updateEnemies(delta: number): void {
    for (const child of this.enemies.getChildren()) {
      const enemy = child as Phaser.Physics.Arcade.Sprite;
      if (!enemy.active || enemy.getData('dead')) {
        continue;
      }

      const kind = enemy.getData('enemyKind') as EnemyKind;
      this.updateChaser(enemy, kind, delta);
    }
  }

  private updateChaser(
    enemy: Phaser.Physics.Arcade.Sprite,
    kind: EnemyKind,
    delta: number,
  ): void {
    const offsetX = this.player.x - enemy.x;
    const offsetY = this.player.y - enemy.y;
    const distance = Math.hypot(offsetX, offsetY);

    if (distance > 0 && distance <= ENEMY_ATTACK_RANGE[kind]) {
      enemy.setData('idleState', null);
      enemy.setVelocity(0, 0);
      this.updateEnemyAttack(enemy, kind, offsetX, offsetY);
      return;
    }

    if (distance > 0 && distance <= ENEMY_DETECTION_RANGE) {
      enemy.setData('idleState', null);
      const speed = ENEMY_SPEED[kind];
      const velocityX = (offsetX / distance) * speed;
      const velocityY = (offsetY / distance) * speed;
      enemy.setVelocity(velocityX, velocityY);
      this.playEnemyAnimation(enemy, kind, velocityX, velocityY, true);
      return;
    }

    this.updateIdleMovement(enemy, kind, delta);
  }

  private updateEnemyAttack(
    enemy: Phaser.Physics.Arcade.Sprite,
    kind: EnemyKind,
    offsetX: number,
    offsetY: number,
  ): void {
    const now = this.time.now;
    const attackAnimUntil =
      (enemy.getData('attackAnimUntil') as number | undefined) ?? 0;

    if (now < attackAnimUntil) {
      this.playEnemyAttackAnimation(enemy, kind, offsetX, offsetY);
    } else {
      this.playEnemyAnimation(enemy, kind, offsetX, offsetY, false);
    }

    const nextAttackAt =
      (enemy.getData('nextAttackAt') as number | undefined) ?? 0;
    if (now < nextAttackAt) {
      return;
    }

    if (!this.hasClearPathToPlayer(enemy)) {
      return;
    }

    enemy.setData('nextAttackAt', now + ENEMY_ATTACK_COOLDOWN_MS[kind]);
    enemy.setData('attackAnimUntil', now + ENEMY_ATTACK_ANIM_MS);
    this.playEnemyAttackAnimation(enemy, kind, offsetX, offsetY);
    this.damagePlayerFromEnemy(kind);
  }

  private playEnemyAttackAnimation(
    enemy: Phaser.Physics.Arcade.Sprite,
    kind: EnemyKind,
    offsetX: number,
    offsetY: number,
  ): void {
    if (kind === 'skeleton') {
      if (offsetX !== 0) {
        const flipX = offsetX < 0;
        enemy.setData('flipX', flipX);
        enemy.setFlipX(flipX);
      }
      enemy.anims.play('skeleton-attack', true);
      return;
    }

    this.playEnemyAnimation(enemy, kind, offsetX, offsetY, false);
  }

  private damagePlayerFromEnemy(kind: EnemyKind): void {
    if (!isPlayerAlive(this.playerStats)) {
      return;
    }

    const now = this.time.now;
    if (now < this.playerHitUntil) {
      return;
    }

    const damage = damagePlayer(this.playerStats, ENEMY_DAMAGE[kind]);
    if (damage <= 0) {
      return;
    }

    this.playerHitUntil = now + PLAYER_HIT_INVULNERABILITY_MS;
    this.registry.set('playerStats', this.playerStats);
    this.player.setTint(0xff6666);
    this.time.delayedCall(120, () => {
      if (this.player.active && !this.playerDead) {
        this.player.clearTint();
      }
    });
  }

  private handlePlayerDeath(): void {
    if (this.playerDead) {
      return;
    }

    this.playerDead = true;
    this.player.setVelocity(0, 0);
    this.player.clearTint();
    this.player.anims.play('player-death', true);
    this.attackUntil = 0;
    this.attackCooldownUntil = 0;
  }

  private updateIdleMovement(
    enemy: Phaser.Physics.Arcade.Sprite,
    kind: EnemyKind,
    delta: number,
  ): void {
    let state = enemy.getData('idleState') as EnemyIdleState | null | undefined;
    if (!state) {
      state = this.startIdleMovement(enemy);
    }

    const frameDelta = Math.min(delta, 50);
    const speed = ENEMY_IDLE_SPEED[kind];
    const body = enemy.body as Phaser.Physics.Arcade.Body;
    const blocked =
      body.blocked.left ||
      body.blocked.right ||
      body.blocked.up ||
      body.blocked.down;
    const expectedMovement = speed * (frameDelta / 1000);
    const moved = Math.hypot(enemy.x - state.lastX, enemy.y - state.lastY);

    if (blocked || moved < Math.max(0.04, expectedMovement * 0.25)) {
      state.stuckMs += frameDelta;
    } else {
      state.stuckMs = 0;
      state.stuckCount = 0;
    }

    state.lastX = enemy.x;
    state.lastY = enemy.y;

    if (state.stuckMs >= ENEMY_IDLE_STUCK_MS) {
      this.breakIdleStuck(enemy, state);
    }

    if (state.pattern === 'circle') {
      const angularSpeed = (Math.PI * 2) / ENEMY_IDLE_CIRCLE_PERIOD_SECONDS;
      state.angle += angularSpeed * (frameDelta / 1000) * state.direction;
      state.targetX =
        state.anchorX + Math.cos(state.angle) * ENEMY_IDLE_RADIUS;
      state.targetY =
        state.anchorY + Math.sin(state.angle) * ENEMY_IDLE_RADIUS;
    } else {
      const targetDistance = Math.hypot(
        state.targetX - enemy.x,
        state.targetY - enemy.y,
      );
      if (targetDistance < 0.75) {
        this.reverseIdlePatrol(state);
      }
    }

    const offsetX = state.targetX - enemy.x;
    const offsetY = state.targetY - enemy.y;
    const distance = Math.hypot(offsetX, offsetY);

    if (distance > 0.01) {
      const velocityX = (offsetX / distance) * speed;
      const velocityY = (offsetY / distance) * speed;
      enemy.setVelocity(velocityX, velocityY);
      this.playEnemyAnimation(enemy, kind, velocityX, velocityY, true);
      return;
    }

    enemy.setVelocity(0, 0);
    this.playEnemyAnimation(enemy, kind, 0, 0, false);
  }

  private startIdleMovement(
    enemy: Phaser.Physics.Arcade.Sprite,
  ): EnemyIdleState {
    const pattern =
      (enemy.getData('idlePattern') as IdlePattern | undefined) ?? 'horizontal';
    const bounds = this.physics.world.bounds;
    const margin = ENEMY_IDLE_RADIUS;
    const state: EnemyIdleState = {
      anchorX: Phaser.Math.Clamp(
        enemy.x,
        bounds.left + margin,
        bounds.right - margin,
      ),
      anchorY: Phaser.Math.Clamp(
        enemy.y,
        bounds.top + margin,
        bounds.bottom - margin,
      ),
      pattern,
      direction: 1,
      angle: 0,
      targetX: 0,
      targetY: 0,
      stuckMs: 0,
      stuckCount: 0,
      lastX: enemy.x,
      lastY: enemy.y,
    };

    this.setIdleTarget(state);
    enemy.setData('idleState', state);
    return state;
  }

  private setIdleTarget(state: EnemyIdleState): void {
    if (state.pattern === 'horizontal') {
      state.targetX = state.anchorX + state.direction * ENEMY_IDLE_RADIUS;
      state.targetY = state.anchorY;
      return;
    }

    if (state.pattern === 'vertical') {
      state.targetX = state.anchorX;
      state.targetY = state.anchorY + state.direction * ENEMY_IDLE_RADIUS;
      return;
    }

    state.targetX = state.anchorX + Math.cos(state.angle) * ENEMY_IDLE_RADIUS;
    state.targetY = state.anchorY + Math.sin(state.angle) * ENEMY_IDLE_RADIUS;
  }

  private reverseIdlePatrol(state: EnemyIdleState): void {
    state.direction = state.direction === 1 ? -1 : 1;
    state.stuckMs = 0;
    state.stuckCount = 0;
    this.setIdleTarget(state);
  }

  private breakIdleStuck(
    enemy: Phaser.Physics.Arcade.Sprite,
    state: EnemyIdleState,
  ): void {
    state.stuckMs = 0;
    state.stuckCount += 1;

    if (state.pattern === 'circle') {
      state.direction = state.direction === 1 ? -1 : 1;
      state.angle += Math.PI / 2;

      if (state.stuckCount >= 3) {
        state.pattern = 'horizontal';
        state.anchorX = enemy.x;
        state.anchorY = enemy.y;
        state.direction = 1;
        state.angle = 0;
        state.stuckCount = 0;
      }
    } else {
      state.direction = state.direction === 1 ? -1 : 1;

      if (state.stuckCount >= 3) {
        state.pattern =
          state.pattern === 'horizontal' ? 'vertical' : 'horizontal';
        state.anchorX = enemy.x;
        state.anchorY = enemy.y;
        state.direction = 1;
        state.stuckCount = 0;
      }
    }

    this.setIdleTarget(state);
  }

  private playEnemyAnimation(
    enemy: Phaser.Physics.Arcade.Sprite,
    kind: EnemyKind,
    directionX: number,
    directionY: number,
    moving: boolean,
  ): void {
    if (kind === 'skeleton') {
      if (directionX !== 0) {
        enemy.setData('flipX', directionX < 0);
      }
      const flipX = (enemy.getData('flipX') as boolean | undefined) ?? false;
      enemy.setFlipX(flipX);
      enemy.anims.play(`skeleton-${moving ? 'walk' : 'idle'}`, true);
      return;
    }

    let facing: Facing;
    let flipX: boolean;

    if (directionX === 0 && directionY === 0) {
      facing = (enemy.getData('facing') as Facing | undefined) ?? 'down';
      flipX = (enemy.getData('flipX') as boolean | undefined) ?? false;
    } else if (Math.abs(directionX) >= Math.abs(directionY)) {
      facing = 'side';
      flipX = directionX < 0;
      enemy.setData('facing', facing);
      enemy.setData('flipX', flipX);
    } else {
      facing = directionY < 0 ? 'up' : 'down';
      flipX = false;
      enemy.setData('facing', facing);
      enemy.setData('flipX', flipX);
    }

    enemy.setFlipX(flipX);
    enemy.anims.play(`slime-${moving ? 'walk' : 'idle'}-${facing}`, true);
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
    const door = getFloorDoorAt(this.currentRoom, tileX, tileY);
    if (!door) {
      return;
    }

    const transition = getFloorTransition(
      this.floor,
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

  private getZoom(): number {
    const zoom = Math.min(
      this.scale.width / (CAMERA_VIEW_WIDTH_TILES * TILE_SIZE),
      this.scale.height / (CAMERA_VIEW_HEIGHT_TILES * TILE_SIZE),
    );
    // Zoom entero: evita costuras entre tiles sin extruir el atlas.
    return zoom >= 1 ? Math.floor(zoom) : Math.max(zoom, 0.25);
  }

  private configureCamera(room: FloorRoom): void {
    const { grid } = room.decorated;
    const worldWidth = grid.width * TILE_SIZE;
    const worldHeight = grid.height * TILE_SIZE;

    const camera = this.cameras.main;
    camera.setSize(this.scale.width, this.scale.height);
    camera.setZoom(this.getZoom());
    camera.setBounds(0, 0, worldWidth, worldHeight);
    camera.startFollow(
      this.player,
      true,
      CAMERA_FOLLOW_LERP,
      CAMERA_FOLLOW_LERP,
    );
    camera.centerOn(this.player.x, this.player.y);
    camera.setRoundPixels(true);
  }

  private handleResize(): void {
    this.configureCamera(this.currentRoom);
  }
}
