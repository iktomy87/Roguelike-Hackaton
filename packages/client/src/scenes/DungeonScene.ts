import Phaser from 'phaser';
import {
  BOSS_CHARGE,
  DODGE,
  ENEMY_COMBAT,
  ITEM_CATALOG,
  PLAYER_KNOCKBACK,
  acquireRelic,
  applyStatus,
  canUseConsumable,
  createCombatRng,
  createPlayerCharacter,
  createRng,
  createRunState,
  createStatusTracker,
  damagePlayer,
  defeatBoss,
  defeatEnemy,
  directionBetween,
  equipWeapon,
  findPath,
  generateFloor,
  getAttackCooldownMs,
  getAttackRange,
  getAttackSpeedMultiplier,
  getBossStats,
  getFloorDoorAt,
  getFloorRoom,
  getFloorTransition,
  getItem,
  getLivingEnemies,
  getMoveMultiplier,
  getStatusTint,
  isBossEnraged,
  isChestOpened,
  isExitUnlocked,
  isImmobilized,
  isPlayerAlive,
  isRoomCleared,
  markRoomVisited,
  openChest,
  recomputeStats,
  resolveWeaponHit,
  rollItemDrop,
  tickStatuses,
  updateTimedEffects,
  useConsumable,
  useExit,
  type DecorSpawn,
  type Floor,
  type FloorEnemyKind,
  type FloorRoom,
  type FriendlyNpcKind,
  type PlacedDecor,
  type PlayerCharacter,
  type PlayerLoadout,
  type PlayerStats,
  type RunState,
  type SeededRandom,
  type StatusEffectDef,
  type StatusTracker,
  type TileCoord,
} from '@roguelike/engine';
import {
  MUSIC_BOSS_KEY,
  MUSIC_BOSS_VOLUME,
  MUSIC_COMMON_KEY,
  MUSIC_COMMON_VOLUME,
  SFX,
} from '../audio';
import {
  PLAYER_ATTACK_ARC_DOT,
  PLAYER_ATTACK_DURATION_MS,
  PLAYER_ATTACK_HIT_DELAY_MS,
} from '../combat';
import {
  requestCompanionReply,
  type CompanionChatMessage,
} from '../companionChat';
import { CompanionChatOverlay } from '../companionChatOverlay';
import { createMinimapSnapshot } from '../minimap';
import {
  npcDefinition,
  type HiredCompanion,
} from '../npcs';
import {
  CHEST_OBJECT_TEXTURE,
  DUNGEON_TEXTURE,
  TILE_SIZE,
  VOID_COLOR,
} from '../textures';

const DEFAULT_SEED = 'demo';
const LIGHT_COLORS: Readonly<Record<string, number>> = {
  torch: 0xffd27a,
  brazier: 0xff7a4a,
  candle: 0x7ab8ff,
  'orb-blue': 0x6ab4ff,
  'orb-green': 0x6aff8c,
  'orb-red': 0xff6a6a,
};
const PLAYER_SPEED = 96;
const DOOR_COOLDOWN_MS = 450;
const CAMERA_VIEW_WIDTH_TILES = 16;
const CAMERA_VIEW_HEIGHT_TILES = 9;
const CAMERA_FOLLOW_LERP = 0.12;
const CHEST_CLOSED_FRAME = 0;
const CHEST_OPEN_FRAME = 2;
const CHEST_INTERACT_RANGE = TILE_SIZE * 1.6;
const EXIT_INTERACT_RANGE = TILE_SIZE * 0.9;
const TOAST_MS = 2600;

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
  slime: ENEMY_COMBAT.slime.hp,
  skeleton: ENEMY_COMBAT.skeleton.hp,
};
const ENEMY_ATTACK_ANIM_MS = 600;
const PLAYER_HIT_INVULNERABILITY_MS = 700;
const COIN_DROP_CHANCE = 0.6;
const COIN_DROP_SCALE = 0.5;
const FOOD_DROP_CHANCE_WOUNDED = 0.3;
const FOOD_DROP_CHANCE_LOW = 0.6;
const PATH_REFRESH_MS = 280;
const PATH_REACHED_PX = 4;
const DAMAGE_TEXT_MS = 650;
const ENEMY_DETECTION_RANGE = TILE_SIZE * 4;
const ENEMY_IDLE_RADIUS = TILE_SIZE * 1.5;
const ENEMY_IDLE_STUCK_MS = 350;
const ENEMY_IDLE_CIRCLE_PERIOD_SECONDS = 12;
const NPC_INTERACT_RANGE = TILE_SIZE * 1.8;
const COMPANION_SPEED = 112;
const COMPANION_FOLLOW_DISTANCE = 22;
const COMPANION_SPACING = 22;
const COMPANION_STOP_DISTANCE = 4;
const COMPANION_PATH_REFRESH_MS = 300;
const COMPANION_TELEPORT_DISTANCE = TILE_SIZE * 9;
const COMPANION_STEER = 0.35;
// Hitbox del jefe en píxeles de mundo: cubre el torso, no solo los pies.
const BOSS_BODY_W = 20;
const BOSS_BODY_H = 20;
// Pinchos: ciclo oculto -> aviso -> extendido (sólo daña extendido).
const SPIKE_HIDDEN_MS = 1500;
const SPIKE_WARN_MS = 450;
const SPIKE_OUT_MS = 900;
const SPIKE_CYCLE_MS = SPIKE_HIDDEN_MS + SPIKE_WARN_MS + SPIKE_OUT_MS;
const SPIKE_DAMAGE = 8;
const SPIKE_FRAMES = [
  { hidden: 690, warn: 689, out: 688 },
  { hidden: 694, warn: 693, out: 692 },
];
const COMPANION_ATTACK_ANIM_MS = 500;
const COMPANION_AGGRO_PX = TILE_SIZE * 5;
const COMPANION_LEASH_PX = TILE_SIZE * 8;
const COMPANION_ATTACK: Record<
  FriendlyNpcKind,
  { range: number; damage: number; cooldownMs: number }
> = {
  soldier: { range: 22, damage: 5, cooldownMs: 800 },
  'friendly-slime': { range: 18, damage: 3, cooldownMs: 700 },
};
const CHEAT_COIN_REWARD = 100;
const CHEAT_SEQUENCE = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'KeyB',
  'KeyA',
] as const;

const GAME_CAPTURE_KEYS = [
  Phaser.Input.Keyboard.KeyCodes.UP,
  Phaser.Input.Keyboard.KeyCodes.DOWN,
  Phaser.Input.Keyboard.KeyCodes.LEFT,
  Phaser.Input.Keyboard.KeyCodes.RIGHT,
  Phaser.Input.Keyboard.KeyCodes.SPACE,
  Phaser.Input.Keyboard.KeyCodes.J,
];

const CHAT_RELEASE_KEYS = [
  ...GAME_CAPTURE_KEYS,
  Phaser.Input.Keyboard.KeyCodes.W,
  Phaser.Input.Keyboard.KeyCodes.A,
  Phaser.Input.Keyboard.KeyCodes.S,
  Phaser.Input.Keyboard.KeyCodes.D,
  Phaser.Input.Keyboard.KeyCodes.R,
  Phaser.Input.Keyboard.KeyCodes.SHIFT,
  Phaser.Input.Keyboard.KeyCodes.K,
  Phaser.Input.Keyboard.KeyCodes.E,
  Phaser.Input.Keyboard.KeyCodes.ESC,
  Phaser.Input.Keyboard.KeyCodes.N,
  Phaser.Input.Keyboard.KeyCodes.ONE,
  Phaser.Input.Keyboard.KeyCodes.TWO,
  Phaser.Input.Keyboard.KeyCodes.THREE,
  Phaser.Input.Keyboard.KeyCodes.FOUR,
];

const CONSUMABLE_SLOTS = 4;
const FOG_DEPTH = 8;
const FOG_COLOR = 0x070714;
const FOG_ALPHA = 0.93;
/** Radio de visión del personaje (tiles) según el tipo de sala. */
const VISION_RADIUS_TILES = { default: 5.5, safe: 8, boss: 7 } as const;
const LAMP_RADIUS_TILES = 5;
const PORTAL_LIGHT_RADIUS_TILES = 3.5;
const PICKUP_RANGE_PX = 12;
const STATUS_NAMES: Record<string, string> = {
  burn: 'Quemado',
  poison: 'Veneno',
  freeze: 'Congelado',
  chill: 'Ralentizado',
};
const RARITY_COLORS: Record<string, number> = {
  common: 0xdddddd,
  uncommon: 0x6aff8c,
  rare: 0x6ab4ff,
  legendary: 0xffc24a,
};

type Facing = 'down' | 'up' | 'side';

interface MovementKeys {
  up: Phaser.Input.Keyboard.Key;
  down: Phaser.Input.Keyboard.Key;
  left: Phaser.Input.Keyboard.Key;
  right: Phaser.Input.Keyboard.Key;
}

interface CarryState {
  loadout: PlayerLoadout;
  hp: number;
  coins: number;
  consumables: (string | null)[];
  companions?: HiredCompanion[];
  cheats?: boolean;
}

interface PickupEntry {
  id: number;
  itemId: string;
  x: number;
  y: number;
  /** No se puede recoger antes de este instante (arma recién cambiada). */
  notBefore: number;
}

interface ActiveNpc {
  key: string;
  sprite: Phaser.GameObjects.Sprite;
  kind: FriendlyNpcKind;
}

export class DungeonScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private enemies!: Phaser.Physics.Arcade.Group;
  private coins!: Phaser.Physics.Arcade.Group;
  private pickups!: Phaser.Physics.Arcade.Group;
  private character!: PlayerCharacter;
  private consumables: (string | null)[] = [];
  private roomPickups = new Map<string, PickupEntry[]>();
  private nextPickupId = 1;
  private bossPortalPos: { x: number; y: number } | null = null;
  private slotKeys: Phaser.Input.Keyboard.Key[] = [];
  private companions!: Phaser.Physics.Arcade.Group;
  private npcsGroup!: Phaser.Physics.Arcade.Group;
  private npcs = new Map<string, Phaser.Physics.Arcade.Sprite>();
  private hiredCompanions = new Map<string, HiredCompanion>();
  private activeNpc?: ActiveNpc;
  private escapeKey!: Phaser.Input.Keyboard.Key;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: MovementKeys;
  private attackKeySpace!: Phaser.Input.Keyboard.Key;
  private attackKeyJ!: Phaser.Input.Keyboard.Key;
  private restartKey!: Phaser.Input.Keyboard.Key;
  private facing: Facing = 'down';
  private floor!: Floor;
  private run!: RunState;
  private interactKey!: Phaser.Input.Keyboard.Key;
  private nextFloorKey!: Phaser.Input.Keyboard.Key;
  private chestSprites = new Map<string, Phaser.GameObjects.Image>();
  private exitPortal?: Phaser.GameObjects.Image;
  private bossPortalSprite?: Phaser.GameObjects.Image;
  private bossTile?: TileCoord;
  private fogEnabled = true;
  private darkness?: Phaser.GameObjects.RenderTexture;
  private lightStamp?: Phaser.GameObjects.Image;
  private visionRadiusPx = VISION_RADIUS_TILES.default * TILE_SIZE;
  private roomLights: { x: number; y: number }[] = [];
  private spikeTraps: {
    image: Phaser.GameObjects.Image;
    x: number;
    y: number;
    offsetMs: number;
    lastHitCycle: number;
    frames: { hidden: number; warn: number; out: number };
  }[] = [];
  private combatRng!: SeededRandom;
  private dodgeKeyShift!: Phaser.Input.Keyboard.Key;
  private dodgeKeyK!: Phaser.Input.Keyboard.Key;
  private dodgeUntil = 0;
  private dodgeCooldownUntil = 0;
  private dodgeDirection = new Phaser.Math.Vector2(0, 0);
  private playerKnockUntil = 0;
  private playerKnock = new Phaser.Math.Vector2(0, 0);
  private currentRoom!: FloorRoom;
  private roomObjects: Phaser.GameObjects.GameObject[] = [];
  private roomTweens: Phaser.Tweens.Tween[] = [];
  private playerStats!: PlayerStats;
  private doorCooldownUntil = 0;
  private attackUntil = 0;
  private attackCooldownUntil = 0;
  private playerHitUntil = 0;
  private playerDead = false;
  private minimapRevision = 0;
  private cheatsEnabled = false;
  private cheatBuffer: string[] = [];
  private companionChatOverlay?: CompanionChatOverlay;
  private pauseRoot?: HTMLDivElement;
  private paused = false;
  private activeCompanionKind?: FriendlyNpcKind;
  private currentMusicKey?: string;

  constructor() {
    super('Dungeon');
  }

  create(): void {
    const params = new URLSearchParams(window.location.search);
    const seed = params.get('seed')?.trim() || DEFAULT_SEED;
    const carriedFloor = this.registry.get('floorNumber') as number | undefined;
    const floorNumber =
      carriedFloor ??
      Math.max(1, Math.floor(Number(params.get('floor'))) || 1);
    this.playerDead = false;
    this.playerHitUntil = 0;
    this.minimapRevision = 0;
    this.cheatBuffer = [];
    this.activeCompanionKind = undefined;
    this.currentMusicKey = undefined;
    this.doorCooldownUntil = 0;
    this.facing = 'down';
    this.fogEnabled = params.get('fog') !== 'off';
    this.darkness = undefined;
    this.lightStamp = undefined;
    this.floor = generateFloor(seed, { floor: floorNumber });
    this.run = createRunState(this.floor);
    this.combatRng = createCombatRng(seed, floorNumber);
    this.dodgeUntil = 0;
    this.dodgeCooldownUntil = 0;
    this.playerKnockUntil = 0;
    this.registry.set('runStatus', 'playing');
    this.registry.set('hint', '');
    this.registry.set('toast', null);
    this.registry.set('minimap', null);
    this.registry.set('npcDialog', null);
    this.chestSprites = new Map();
    this.npcs = new Map();
    this.activeNpc = undefined;
    this.exitPortal = undefined;
    this.cameras.main.setBackgroundColor(VOID_COLOR);
    const carry = this.registry.get('carry') as CarryState | undefined;
    this.hiredCompanions = new Map(
      (carry?.companions ?? []).map((companion) => [companion.key, companion]),
    );
    this.character = createPlayerCharacter(ITEM_CATALOG);
    if (carry) {
      this.character.loadout = JSON.parse(JSON.stringify(carry.loadout));
      recomputeStats(this.character, ITEM_CATALOG);
      this.character.stats.hp = Math.min(carry.hp, this.character.stats.maxHp);
    }
    this.playerStats = this.character.stats;
    this.consumables = carry?.consumables
      ? [...carry.consumables]
      : Array<string | null>(CONSUMABLE_SLOTS).fill(null);
    this.roomPickups = new Map();
    this.bossPortalPos = null;
    this.cheatsEnabled = carry?.cheats ?? false;
    this.registry.set('playerStats', this.playerStats);
    this.registry.set('coins', carry?.coins ?? 0);
    this.publishInventory();
    this.scene.launch('Hud');

    this.walls = this.physics.add.staticGroup();
    this.enemies = this.physics.add.group();
    this.coins = this.physics.add.group();
    this.pickups = this.physics.add.group();
    this.companions = this.physics.add.group();
    this.npcsGroup = this.physics.add.group();

    this.createPlayer();
    this.setupDarkness();
    this.physics.add.collider(this.player, this.walls);
    this.physics.add.collider(this.player, this.enemies);
    this.physics.add.collider(this.player, this.npcsGroup);
    this.physics.add.collider(this.enemies, this.walls);
    this.physics.add.collider(this.enemies, this.enemies);
    this.physics.add.collider(this.companions, this.walls);
    this.physics.add.collider(this.companions, this.npcsGroup);
    this.physics.add.overlap(this.player, this.coins, (_player, coin) => {
      this.collectCoin(coin as Phaser.Physics.Arcade.Sprite);
    });
    this.physics.add.overlap(this.player, this.pickups, (_player, pickup) => {
      this.collectPickup(pickup as Phaser.Physics.Arcade.Sprite);
    });

    const startRoom = getFloorRoom(this.floor, this.floor.startRoomId);
    this.enterRoom(startRoom.id, this.getPlayerSpawn(startRoom));

    this.cursors = this.input.keyboard!.createCursorKeys();
    this.wasd = this.input.keyboard!.addKeys(
      {
        up: Phaser.Input.Keyboard.KeyCodes.W,
        down: Phaser.Input.Keyboard.KeyCodes.S,
        left: Phaser.Input.Keyboard.KeyCodes.A,
        right: Phaser.Input.Keyboard.KeyCodes.D,
      },
      false,
    ) as MovementKeys;
    this.attackKeySpace = this.input.keyboard!.addKey(
      Phaser.Input.Keyboard.KeyCodes.SPACE,
      false,
    );
    this.attackKeyJ = this.input.keyboard!.addKey(
      Phaser.Input.Keyboard.KeyCodes.J,
      false,
    );
    this.restartKey = this.input.keyboard!.addKey(
      Phaser.Input.Keyboard.KeyCodes.R,
      false,
    );
    this.dodgeKeyShift = this.input.keyboard!.addKey(
      Phaser.Input.Keyboard.KeyCodes.SHIFT,
      false,
    );
    this.dodgeKeyK = this.input.keyboard!.addKey(
      Phaser.Input.Keyboard.KeyCodes.K,
      false,
    );
    this.interactKey = this.input.keyboard!.addKey(
      Phaser.Input.Keyboard.KeyCodes.E,
      false,
    );
    this.escapeKey = this.input.keyboard!.addKey(
      Phaser.Input.Keyboard.KeyCodes.ESC,
      false,
    );
    this.slotKeys = [
      Phaser.Input.Keyboard.KeyCodes.ONE,
      Phaser.Input.Keyboard.KeyCodes.TWO,
      Phaser.Input.Keyboard.KeyCodes.THREE,
      Phaser.Input.Keyboard.KeyCodes.FOUR,
    ].map((code) => this.input.keyboard!.addKey(code, false));
    this.nextFloorKey = this.input.keyboard!.addKey(
      Phaser.Input.Keyboard.KeyCodes.N,
      false,
    );
    this.input.keyboard!.addCapture(GAME_CAPTURE_KEYS);
    this.input.keyboard!.enabled = true;
    this.input.mouse?.disableContextMenu();
    this.input.on(
      Phaser.Input.Events.POINTER_DOWN,
      this.handlePointerDown,
      this,
    );
    this.input.keyboard!.on('keydown', this.handleCheatKey, this);
    this.companionChatOverlay = new CompanionChatOverlay({
      onSend: (message, history) =>
        this.sendCompanionMessage(message, history),
      onClose: () => this.closeCompanionChat(),
    });

    this.paused = false;
    this.buildPauseMenu();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize, this);
      this.input.off(
        Phaser.Input.Events.POINTER_DOWN,
        this.handlePointerDown,
        this,
      );
      this.input.keyboard?.off('keydown', this.handleCheatKey, this);
      this.companionChatOverlay?.destroy();
      this.companionChatOverlay = undefined;
      this.pauseRoot?.remove();
      this.pauseRoot = undefined;
      this.paused = false;
      if (this.currentMusicKey) {
        this.sound.stopByKey(this.currentMusicKey);
      }
    });
  }

  update(_time: number, delta: number): void {
    // ESC abre/cierra el menú de pausa (salvo con un diálogo o chat abierto,
    // donde ESC ya cierra ese diálogo). OJO: JustDown consume la pulsación,
    // así que se evalúa al final; si no, "se come" el Esc del diálogo del NPC.
    if (
      !this.activeNpc &&
      !this.activeCompanionKind &&
      isPlayerAlive(this.playerStats) &&
      this.run.status !== 'won' &&
      Phaser.Input.Keyboard.JustDown(this.escapeKey)
    ) {
      this.setPaused(!this.paused);
    }
    if (this.paused) {
      return;
    }

    if (!isPlayerAlive(this.playerStats)) {
      this.handlePlayerDeath();
      if (Phaser.Input.Keyboard.JustDown(this.restartKey)) {
        this.registry.set('carry', undefined);
        this.registry.set('floorNumber', undefined);
        this.scene.stop('Hud');
        this.scene.restart();
      }
      return;
    }

    if (this.run.status === 'won') {
      this.player.setVelocity(0, 0);
      this.player.anims.play(`player-idle-${this.facing}`, true);
      if (Phaser.Input.Keyboard.JustDown(this.nextFloorKey)) {
        this.registry.set('carry', {
          loadout: JSON.parse(JSON.stringify(this.character.loadout)),
          hp: this.playerStats.hp,
          coins: (this.registry.get('coins') as number | undefined) ?? 0,
          consumables: [...this.consumables],
          companions: [...this.hiredCompanions.values()],
          cheats: this.cheatsEnabled,
        } satisfies CarryState);
        this.registry.set('floorNumber', this.floor.floor + 1);
        this.scene.stop('Hud');
        this.scene.restart();
      } else if (Phaser.Input.Keyboard.JustDown(this.restartKey)) {
        this.registry.set('carry', undefined);
        this.registry.set('floorNumber', undefined);
        this.scene.stop('Hud');
        this.scene.restart();
      }
      return;
    }

    if (this.activeNpc) {
      this.updateNpcDialog();
      return;
    }

    if (this.activeCompanionKind) {
      return;
    }

    this.updateTimedItemEffects(delta);
    this.slotKeys.forEach((key, index) => {
      if (Phaser.Input.Keyboard.JustDown(key)) {
        this.useConsumableSlot(index);
      }
    });

    const left = this.cursors.left.isDown || this.wasd.left.isDown;
    const right = this.cursors.right.isDown || this.wasd.right.isDown;
    const up = this.cursors.up.isDown || this.wasd.up.isDown;
    const down = this.cursors.down.isDown || this.wasd.down.isDown;
    const wasAttacking = this.time.now < this.attackUntil;
    const now = this.time.now;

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
      direction.normalize().scale(PLAYER_SPEED * this.character.stats.moveSpeed);
    } else if (!wasAttacking) {
      direction.set(0, 0);
    }

    const dodgePressed =
      Phaser.Input.Keyboard.JustDown(this.dodgeKeyShift) ||
      Phaser.Input.Keyboard.JustDown(this.dodgeKeyK);
    if (dodgePressed && now >= this.dodgeCooldownUntil && now >= this.dodgeUntil) {
      this.startDodge(moving ? direction.clone().normalize() : undefined);
    }

    const attackPressedSpace = Phaser.Input.Keyboard.JustDown(
      this.attackKeySpace,
    );
    const attackPressedJ = Phaser.Input.Keyboard.JustDown(this.attackKeyJ);
    if ((attackPressedSpace || attackPressedJ) && now >= this.dodgeUntil) {
      this.tryAttack();
    }

    if (now < this.dodgeUntil) {
      this.player.setVelocity(
        this.dodgeDirection.x * DODGE.speed,
        this.dodgeDirection.y * DODGE.speed,
      );
      this.player.setAlpha(0.45);
    } else if (now < this.playerKnockUntil) {
      this.player.setVelocity(this.playerKnock.x, this.playerKnock.y);
      this.player.setAlpha(1);
    } else if (this.time.now < this.attackUntil) {
      this.player.setAlpha(1);
      this.player.setVelocity(0, 0);
    } else {
      this.player.setAlpha(1);
      this.player.anims.play(
        `player-${moving ? 'walk' : 'idle'}-${this.facing}`,
        true,
      );
      this.player.setVelocity(direction.x, direction.y);
    }
    this.registry.set(
      'dodgeReady',
      now >= this.dodgeCooldownUntil ? 1 : 0,
    );

    this.updateEnemies(delta);
    this.updateCompanions(delta);
    this.sortActorDepths();
    this.updateSpikeTraps();

    if (!isPlayerAlive(this.playerStats)) {
      this.handlePlayerDeath();
      return;
    }

    this.checkDoorTransition();
    this.updateInteractions();
    this.updateFog();
  }

  // ───────────────────────── Niebla de guerra ─────────────────────────

  private setupDarkness(): void {
    if (!this.fogEnabled || this.darkness) {
      return;
    }
    const { width, height } = this.scale;
    this.darkness = this.add
      .renderTexture(0, 0, width, height)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(FOG_DEPTH);
    this.lightStamp = this.make.image({ key: 'light', add: false });
    const onResize = (size: Phaser.Structs.Size): void => {
      this.darkness?.resize(size.width, size.height);
    };
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, onResize);
      this.lightStamp?.destroy();
      this.lightStamp = undefined;
      this.darkness = undefined;
    });
  }

  private buildFog(room: FloorRoom): void {
    const radius =
      room.role === 'start' || room.role === 'npc' || room.role === 'shop'
        ? VISION_RADIUS_TILES.safe
        : room.role === 'boss'
          ? VISION_RADIUS_TILES.boss
          : VISION_RADIUS_TILES.default;
    this.visionRadiusPx = radius * TILE_SIZE;
  }

  /** Fuentes de luz de la sala: lámparas del decorado y portales. */
  private getLightSources(): { x: number; y: number; radius: number; intensity: number }[] {
    const lamps = this.roomLights.map((light, index) => ({
      x: light.x * TILE_SIZE,
      y: light.y * TILE_SIZE,
      radius: LAMP_RADIUS_TILES * TILE_SIZE,
      intensity: 0.92,
      phase: index * 1.7,
    }));
    const sources = lamps.map((lamp) => {
      // Parpadeo suave y distinto por lámpara.
      const flicker = Math.sin(this.time.now / 140 + lamp.phase) * 0.025 +
        Math.sin(this.time.now / 53 + lamp.phase * 2) * 0.012;
      return {
        x: lamp.x,
        y: lamp.y,
        radius: lamp.radius * (1 + flicker),
        intensity: lamp.intensity,
      };
    });
    if (this.bossPortalSprite && this.bossPortalPos) {
      sources.push({
        ...this.bossPortalPos,
        radius: PORTAL_LIGHT_RADIUS_TILES * TILE_SIZE,
        intensity: 0.95,
      });
    }
    if (this.exitPortal) {
      sources.push({
        x: this.exitPortal.x,
        y: this.exitPortal.y,
        radius: PORTAL_LIGHT_RADIUS_TILES * TILE_SIZE,
        intensity: this.exitPortal.alpha > 0.9 ? 0.95 : 0.3,
      });
    }
    return sources;
  }

  /** Un enemigo se ve si está dentro del radio de visión con línea libre, o bajo una luz. */
  private isEnemyIlluminated(enemy: Phaser.Physics.Arcade.Sprite): boolean {
    if (!this.fogEnabled) {
      return true;
    }
    const distance = Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y);
    if (distance <= this.visionRadiusPx * 0.9 && this.hasClearPathToPlayer(enemy)) {
      return true;
    }
    return this.getLightSources().some(
      (light) => Math.hypot(enemy.x - light.x, enemy.y - light.y) <= light.radius * 0.8,
    );
  }

  private updateFog(): void {
    const darkness = this.darkness;
    const stamp = this.lightStamp;
    if (!this.fogEnabled || !darkness || !stamp) {
      return;
    }
    const camera = this.cameras.main;
    const view = camera.worldView;
    const zoom = camera.zoom;

    // El RenderTexture vive en espacio de pantalla: se compensa el zoom de la
    // cámara para que cada píxel suyo coincida con uno de la pantalla.
    const centerX = camera.width / 2;
    const centerY = camera.height / 2;
    darkness
      .setScale(1 / zoom)
      .setPosition(centerX * (1 - 1 / zoom), centerY * (1 - 1 / zoom));

    darkness.fill(FOG_COLOR, FOG_ALPHA);
    const carve = (x: number, y: number, radius: number, intensity: number): void => {
      const size = radius * 2 * zoom;
      stamp.setDisplaySize(size, size).setAlpha(intensity);
      darkness.erase(stamp, (x - view.x) * zoom, (y - view.y) * zoom);
    };

    const breathing = 1 + Math.sin(this.time.now / 600) * 0.012;
    carve(this.player.x, this.player.y - 6, this.visionRadiusPx * breathing, 1);
    for (const light of this.getLightSources()) {
      carve(light.x, light.y, light.radius, light.intensity);
    }
  }

  private startDodge(input?: Phaser.Math.Vector2): void {
    const now = this.time.now;
    const dir = input ?? this.getFacingVector().clone();
    if (dir.lengthSq() === 0) {
      dir.set(0, 1);
    }
    this.dodgeDirection.copy(dir.normalize());
    this.dodgeUntil = now + DODGE.durationMs;
    this.dodgeCooldownUntil = now + DODGE.cooldownMs;
    this.playerHitUntil = Math.max(this.playerHitUntil, now + DODGE.invulnerableMs);
    this.attackUntil = 0;
    this.attackCooldownUntil = 0;
  }

  private spawnDamageText(
    x: number,
    y: number,
    text: string,
    color: string,
    big = false,
  ): void {
    const label = this.add
      .text(x, y - 10, text, {
        fontFamily: 'monospace',
        fontSize: big ? '10px' : '8px',
        color,
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(20);
    this.tweens.add({
      targets: label,
      y: label.y - 14,
      alpha: 0,
      duration: DAMAGE_TEXT_MS,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.activeCompanionKind) {
      return;
    }
    if (pointer.leftButtonDown()) {
      this.tryAttack(pointer);
    }
  }

  private handleCheatKey(event: KeyboardEvent): void {
    if (this.activeCompanionKind || event.repeat) {
      return;
    }
    if (
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLTextAreaElement
    ) {
      return;
    }

    const code =
      event.code === 'KeyW'
        ? 'ArrowUp'
        : event.code === 'KeyS'
          ? 'ArrowDown'
          : event.code;
    this.cheatBuffer.push(code);
    if (this.cheatBuffer.length > CHEAT_SEQUENCE.length) {
      this.cheatBuffer.shift();
    }
    if (this.cheatBuffer.length !== CHEAT_SEQUENCE.length) {
      return;
    }

    for (let index = 0; index < CHEAT_SEQUENCE.length; index++) {
      if (this.cheatBuffer[index] !== CHEAT_SEQUENCE[index]) {
        return;
      }
    }

    this.cheatBuffer = [];
    this.activateCheat();
  }

  private activateCheat(): void {
    this.cheatsEnabled = true;
    const coins = (this.registry.get('coins') as number | undefined) ?? 0;
    this.registry.set('coins', coins + CHEAT_COIN_REWARD);
    this.playSfx(SFX.itemEquip);
    this.showToast(
      `TRUCO ACTIVADO · invulnerable · +${CHEAT_COIN_REWARD} monedas · un golpe`,
    );
  }

  private tryAttack(pointer?: Phaser.Input.Pointer): void {
    if (this.activeCompanionKind || !isPlayerAlive(this.playerStats)) {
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
    this.attackCooldownUntil =
      this.time.now +
      Math.max(
        getAttackCooldownMs(this.character, ITEM_CATALOG),
        PLAYER_ATTACK_HIT_DELAY_MS + 60,
      );
    this.attackUntil = this.time.now + PLAYER_ATTACK_DURATION_MS;
    this.player.anims.play(`player-attack-${this.facing}`, true);
    this.playSfx(SFX.swipe);
    this.time.delayedCall(PLAYER_ATTACK_HIT_DELAY_MS, () => {
      this.resolveSwordHit();
    });
  }

  private resolveSwordHit(): void {
    if (!isPlayerAlive(this.playerStats)) {
      return;
    }

    const facing = this.getFacingVector();
    const range = getAttackRange(this.character, ITEM_CATALOG);

    for (const child of this.enemies.getChildren()) {
      const enemy = child as Phaser.Physics.Arcade.Sprite;
      if (!enemy.active || enemy.getData('dead')) {
        continue;
      }

      const offsetX = enemy.x - this.player.x;
      const offsetY = enemy.y - this.player.y;
      const distance = Math.hypot(offsetX, offsetY);
      if (distance <= 0 || distance > range) {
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
      if (this.cheatsEnabled) {
        const hp = (enemy.getData('hp') as number | undefined) ?? 1;
        this.damageEnemy(enemy, kind, Math.max(1, hp), true);
        continue;
      }

      const hit = resolveWeaponHit(this.character, ITEM_CATALOG, this.combatRng);
      this.damageEnemy(enemy, kind, hit.damage, hit.critical);
      if (hit.status && enemy.active && !enemy.getData('dead')) {
        this.applyStatusToEnemy(enemy, hit.status);
      }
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
    source: { x: number; y: number } = this.player,
  ): void {
    const hp = (enemy.getData('hp') as number) - damage;
    enemy.setData('hp', hp);
    enemy.setTint(critical ? 0xffdf6e : 0xff7676);
    this.spawnDamageText(
      enemy.x,
      enemy.y - enemy.displayHeight * 0.5,
      String(damage),
      critical ? '#ffd84a' : '#ffffff',
      critical,
    );
    if (critical) {
      this.cameras.main.shake(70, 0.002);
    }

    if (hp > 0 && !enemy.getData('boss')) {
      const stats = ENEMY_COMBAT[kind];
      const push = directionBetween(source, enemy);
      enemy.setVelocity(push.x * stats.knockback, push.y * stats.knockback);
      enemy.setData('stunUntil', this.time.now + stats.stunMs);
      enemy.setData('windupUntil', 0);
      enemy.setData('idleState', null);
    }

    this.time.delayedCall(90, () => {
      if (enemy.active && !enemy.getData('dead')) {
        enemy.clearTint();
        enemy.setData('statusTinted', false);
        if (enemy.getData('bossState') === 'windup') {
          enemy.setTint(0xff4040);
        } else if (((enemy.getData('windupUntil') as number | undefined) ?? 0) > 0) {
          enemy.setTint(0xffe066);
        } else {
          this.applyStatusTint(enemy, enemy.getData('statuses') as StatusTracker);
        }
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
    this.onEnemyDefeated(enemy);
    enemy.setVelocity(0, 0);

    const body = enemy.body as Phaser.Physics.Arcade.Body;
    body.enable = false;

    if (kind === 'skeleton') {
      this.playSfx(SFX.skeletonDeath);
    }

    if (this.combatRng.next() < COIN_DROP_CHANCE) {
      this.spawnCoin(enemy.x, enemy.y);
    }

    if (this.combatRng.next() < this.getFoodDropChance()) {
      const drop = rollItemDrop(ITEM_CATALOG, this.combatRng, {
        floor: this.floor.floor,
        source: 'enemy',
        ownedRelics: this.character.loadout.relics,
      });
      if (drop) {
        this.dropItem(drop.id, enemy.x + 6, enemy.y);
      }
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

  private onEnemyDefeated(enemy: Phaser.Physics.Arcade.Sprite): void {
    const roomId = enemy.getData('roomId') as string;
    const wasCleared = isRoomCleared(this.run, this.currentRoom);
    if (enemy.getData('boss')) {
      defeatBoss(this.run, roomId);
      const reward = getBossStats(this.floor.floor).coinReward;
      const coins = (this.registry.get('coins') as number | undefined) ?? 0;
      this.registry.set('coins', coins + reward);
      this.exitPortal?.clearTint().setAlpha(1);
      this.bossPortalPos = { x: enemy.x, y: enemy.y };
      this.openBossPortal(this.bossPortalPos);
      const bossDrop = rollItemDrop(ITEM_CATALOG, this.combatRng, {
        floor: this.floor.floor,
        source: 'boss',
        ownedRelics: this.character.loadout.relics,
        equippedWeaponId: this.character.loadout.weaponId,
      });
      if (bossDrop) {
        this.dropItem(bossDrop.id, enemy.x - 14, enemy.y + 6);
      }
      this.showToast(`¡Jefe derrotado! +${reward} monedas · entrá al portal`);
    } else {
      defeatEnemy(
        this.run,
        roomId,
        enemy.getData('roomEnemyIndex') as number,
      );
    }
    if (!wasCleared && isRoomCleared(this.run, this.currentRoom)) {
      if (!enemy.getData('boss')) {
        this.showToast('Sala despejada');
      }
      this.updateRoomInfo();
    }
  }

  private updateInteractions(): void {
    let hint = '';
    const px = this.player.x;
    const py = this.player.y - 4;

    const nearbyNpc = this.findNearestNpc();
    if (nearbyNpc) {
      const definition = npcDefinition(nearbyNpc.kind);
      hint = `E · Hablar con ${definition.name}`;
      if (Phaser.Input.Keyboard.JustDown(this.interactKey)) {
        this.openNpcDialog(nearbyNpc);
        hint = '';
      }
      this.registry.set('hint', hint);
      return;
    }

    let nearestChest: { key: string; tile: TileCoord } | undefined;
    let nearestDistance = CHEST_INTERACT_RANGE;
    for (const spawn of this.currentRoom.decorated.spawns) {
      if (spawn.kind !== 'chest') {
        continue;
      }
      if (isChestOpened(this.run, this.currentRoom.id, spawn)) {
        continue;
      }
      const distance = Math.hypot(
        spawn.x * TILE_SIZE + TILE_SIZE / 2 - px,
        spawn.y * TILE_SIZE + TILE_SIZE / 2 - py,
      );
      if (distance <= nearestDistance) {
        nearestDistance = distance;
        nearestChest = { key: `${spawn.x},${spawn.y}`, tile: { x: spawn.x, y: spawn.y } };
      }
    }

    if (nearestChest) {
      hint = 'E · Abrir cofre';
      if (Phaser.Input.Keyboard.JustDown(this.interactKey)) {
        this.openChestAt(nearestChest.tile);
        hint = '';
      }
    }

    if (this.bossPortalSprite && this.bossPortalPos) {
      const distance = Math.hypot(
        this.bossPortalPos.x - px,
        this.bossPortalPos.y - py,
      );
      if (distance <= EXIT_INTERACT_RANGE) {
        if (useExit(this.run)) {
          this.registry.set('runStatus', 'won');
          this.registry.set('hint', '');
          return;
        }
      } else if (distance <= TILE_SIZE * 3 && !hint) {
        hint = 'Entrá al portal';
      }
    }

    const exit = this.currentRoom.decorated.spawns.find((s) => s.kind === 'exit');
    if (exit) {
      const distance = Math.hypot(
        exit.x * TILE_SIZE + TILE_SIZE / 2 - px,
        exit.y * TILE_SIZE + TILE_SIZE / 2 - py,
      );
      if (distance <= EXIT_INTERACT_RANGE) {
        if (useExit(this.run)) {
          this.registry.set('runStatus', 'won');
          this.registry.set('hint', '');
          return;
        }
        hint = 'Portal sellado: derrota al jefe';
      }
    }

    if (!nearestChest && hint === '') {
      const companion = this.findNearestCompanion();
      if (companion) {
        if (Phaser.Input.Keyboard.JustDown(this.interactKey)) {
          this.openCompanionChat(companion);
          return;
        }
        const body = this.player.body as Phaser.Physics.Arcade.Body | null;
        if (!body || body.velocity.lengthSq() === 0) {
          const kind =
            (companion.getData('npcKind') as FriendlyNpcKind | undefined) ??
            'soldier';
          hint = `E · Hablar con ${npcDefinition(kind).name}`;
        }
      }
    }

    if (this.registry.get('hint') !== hint) {
      this.registry.set('hint', hint);
    }
  }

  private findNearestCompanion():
    | Phaser.Physics.Arcade.Sprite
    | undefined {
    let nearest: Phaser.Physics.Arcade.Sprite | undefined;
    let nearestDistance = NPC_INTERACT_RANGE;
    for (const child of this.companions.getChildren()) {
      const companion = child as Phaser.Physics.Arcade.Sprite;
      if (!companion.active) {
        continue;
      }
      const distance = Math.hypot(
        companion.x - this.player.x,
        companion.y - (this.player.y - 4),
      );
      if (distance > nearestDistance) {
        continue;
      }
      nearestDistance = distance;
      nearest = companion;
    }
    return nearest;
  }

  private findNearestNpc(): ActiveNpc | undefined {
    let nearest: ActiveNpc | undefined;
    let nearestDistance = NPC_INTERACT_RANGE;
    for (const [key, sprite] of this.npcs) {
      if (!sprite.active) {
        continue;
      }
      const distance = Math.hypot(
        sprite.x - this.player.x,
        sprite.y - (this.player.y - 4),
      );
      if (distance > nearestDistance) {
        continue;
      }
      nearestDistance = distance;
      nearest = {
        key,
        sprite,
        kind:
          (sprite.getData('npcKind') as FriendlyNpcKind | undefined) ??
          'soldier',
      };
    }
    return nearest;
  }

  private openNpcDialog(npc: ActiveNpc): void {
    this.activeNpc = npc;
    this.player.setVelocity(0, 0);
    this.player.anims.play(`player-idle-${this.facing}`, true);
    this.setCompanionsIdle();
    this.refreshNpcDialog();
  }

  private updateNpcDialog(): void {
    const npc = this.activeNpc;
    if (!npc) {
      return;
    }
    const distance = Math.hypot(
      npc.sprite.x - this.player.x,
      npc.sprite.y - (this.player.y - 4),
    );
    if (!npc.sprite.active || distance > NPC_INTERACT_RANGE * 1.4) {
      this.closeNpcDialog();
      return;
    }

    this.player.setVelocity(0, 0);
    this.player.anims.play(`player-idle-${this.facing}`, true);

    if (Phaser.Input.Keyboard.JustDown(this.escapeKey)) {
      this.closeNpcDialog();
      return;
    }
    if (Phaser.Input.Keyboard.JustDown(this.interactKey)) {
      this.hireActiveNpc();
    }
  }

  private refreshNpcDialog(): void {
    const npc = this.activeNpc;
    if (!npc) {
      return;
    }
    const definition = npcDefinition(npc.kind);
    const coins = (this.registry.get('coins') as number | undefined) ?? 0;
    this.registry.set('npcDialog', {
      name: definition.name,
      dialogue: definition.dialogue,
      cost: definition.cost,
      coins,
      affordable: coins >= definition.cost,
    });
  }

  private hireActiveNpc(): void {
    const npc = this.activeNpc;
    if (!npc) {
      return;
    }
    const definition = npcDefinition(npc.kind);
    const coins = (this.registry.get('coins') as number | undefined) ?? 0;
    if (coins < definition.cost) {
      this.showToast(`Faltan ${definition.cost - coins} monedas`);
      this.refreshNpcDialog();
      return;
    }

    this.registry.set('coins', coins - definition.cost);
    this.hiredCompanions.set(npc.key, { key: npc.key, kind: npc.kind });
    npc.sprite.destroy();
    this.npcs.delete(npc.key);
    this.closeNpcDialog();
    this.spawnHiredCompanions();
    this.playSfx(SFX.itemEquip);
    this.showToast(`${definition.name} se une a ti`);
  }

  private closeNpcDialog(): void {
    this.activeNpc = undefined;
    this.registry.set('npcDialog', null);
  }

  private openCompanionChat(
    companion: Phaser.Physics.Arcade.Sprite,
  ): void {
    if (!this.companionChatOverlay) {
      return;
    }
    const kind =
      (companion.getData('npcKind') as FriendlyNpcKind | undefined) ??
      'soldier';
    const definition = npcDefinition(kind);
    this.activeCompanionKind = kind;
    this.player.setVelocity(0, 0);
    this.player.anims.play(`player-idle-${this.facing}`, true);
    this.attackUntil = 0;
    this.attackCooldownUntil = 0;
    this.dodgeUntil = 0;
    this.playerKnockUntil = 0;
    this.setCompanionsIdle();
    this.registry.set('npcDialog', null);
    this.registry.set('hint', '');
    this.input.keyboard!.removeCapture(CHAT_RELEASE_KEYS);
    this.input.keyboard!.enabled = false;
    this.physics.pause();
    this.companionChatOverlay.show(
      definition.name,
      definition.chatGreeting,
      definition.chatFallback,
    );
  }

  private buildPauseMenu(): void {
    this.pauseRoot?.remove();
    const root = document.createElement('div');
    root.hidden = true;
    root.style.cssText =
      'position:fixed;inset:0;z-index:50;display:none;align-items:center;' +
      'justify-content:center;background:rgba(5,5,16,0.72);' +
      'font-family:ui-monospace,Menlo,Consolas,monospace;color:#e8e4ff;';
    const panel = document.createElement('div');
    panel.style.cssText =
      'min-width:280px;padding:24px 28px;background:#14122a;' +
      'border:3px solid #6f63b8;box-shadow:0 0 0 3px #0a0918;' +
      'text-align:center;image-rendering:pixelated;';
    const title = document.createElement('div');
    title.textContent = 'PAUSA';
    title.style.cssText = 'font-size:26px;letter-spacing:6px;margin-bottom:18px;';
    panel.appendChild(title);

    const makeButton = (label: string, onClick: () => void): HTMLButtonElement => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.style.cssText =
        'display:block;width:100%;margin:8px 0;padding:10px 14px;font:inherit;' +
        'font-size:16px;color:#e8e4ff;background:#2a2550;border:2px solid #6f63b8;' +
        'cursor:pointer;';
      button.addEventListener('mouseenter', () => {
        button.style.background = '#3b3470';
      });
      button.addEventListener('mouseleave', () => {
        button.style.background = '#2a2550';
      });
      button.addEventListener('click', () => {
        button.blur();
        onClick();
      });
      return button;
    };
    panel.appendChild(makeButton('Reanudar (Esc)', () => this.setPaused(false)));
    panel.appendChild(
      makeButton('Reiniciar partida', () => {
        this.setPaused(false);
        this.registry.set('carry', undefined);
        this.registry.set('floorNumber', undefined);
        this.scene.stop('Hud');
        this.scene.restart();
      }),
    );
    const help = document.createElement('div');
    help.style.cssText = 'margin-top:14px;font-size:12px;line-height:1.6;opacity:0.75;';
    help.innerHTML =
      'WASD / flechas · mover<br>Espacio / J · atacar<br>Shift / K · esquivar<br>' +
      'E · interactuar<br>1-4 · consumibles';
    panel.appendChild(help);
    root.appendChild(panel);
    document.body.appendChild(root);
    this.pauseRoot = root;
  }

  private setPaused(paused: boolean): void {
    if (paused === this.paused) {
      return;
    }
    this.paused = paused;
    if (paused) {
      this.player.setVelocity(0, 0);
      this.physics.pause();
      this.anims.pauseAll();
      this.tweens.pauseAll();
      this.time.paused = true;
      this.sound.pauseAll();
    } else {
      this.physics.resume();
      this.anims.resumeAll();
      this.tweens.resumeAll();
      this.time.paused = false;
      this.sound.resumeAll();
    }
    if (this.pauseRoot) {
      this.pauseRoot.hidden = !paused;
      this.pauseRoot.style.display = paused ? 'flex' : 'none';
    }
  }

  private closeCompanionChat(): void {
    if (!this.activeCompanionKind) {
      return;
    }
    this.activeCompanionKind = undefined;
    this.companionChatOverlay?.hide();
    this.input.keyboard!.enabled = true;
    this.input.keyboard!.addCapture(GAME_CAPTURE_KEYS);
    this.input.keyboard!.resetKeys();
    this.physics.resume();
    this.player.setVelocity(0, 0);
    this.setCompanionsIdle();
  }

  private sendCompanionMessage(
    message: string,
    history: CompanionChatMessage[],
  ): Promise<string> {
    const kind = this.activeCompanionKind;
    if (!kind) {
      return Promise.reject(new Error('No hay compañero activo'));
    }
    const stats = this.playerStats;
    const coins = (this.registry.get('coins') as number | undefined) ?? 0;
    return requestCompanionReply({
      kind,
      message,
      history,
      context: {
        floor: this.floor.floor,
        hp: stats.hp,
        maxHp: stats.maxHp,
        coins,
      },
    });
  }

  private setCompanionsIdle(): void {
    for (const child of this.companions.getChildren()) {
      const companion = child as Phaser.Physics.Arcade.Sprite;
      companion.setVelocity(0, 0);
      const kind =
        (companion.getData('npcKind') as FriendlyNpcKind | undefined) ??
        'soldier';
      companion.anims.play(npcDefinition(kind).idleAnimation, true);
    }
  }

  private openChestAt(tile: TileCoord): void {
    const loot = openChest(this.run, this.currentRoom.id, tile);
    if (!loot) {
      return;
    }
    this.chestSprites.get(`${tile.x},${tile.y}`)?.setVisible(true);

    const coins = (this.registry.get('coins') as number | undefined) ?? 0;
    this.registry.set('coins', coins + loot.coins);

    const rng = createRng(
      `${this.floor.seed}::floor:${this.floor.floor}::chest-item:${this.currentRoom.id}:${tile.x},${tile.y}`,
    );
    const item = rollItemDrop(ITEM_CATALOG, rng, {
      floor: this.floor.floor,
      source: 'chest',
      ownedRelics: this.character.loadout.relics,
      equippedWeaponId: this.character.loadout.weaponId,
    });
    const cx = tile.x * TILE_SIZE + TILE_SIZE / 2;
    const cy = tile.y * TILE_SIZE + TILE_SIZE / 2;
    if (item) {
      // El ítem cae entre el cofre y el jugador, donde se puede pisar.
      this.dropItem(item.id, (cx + this.player.x) / 2, (cy + this.player.y) / 2, 700);
    }
    this.playSfx(SFX.itemEquip);
    this.showToast(
      item
        ? `Cofre: +${loot.coins} monedas · ${item.name}`
        : `Cofre: +${loot.coins} monedas`,
    );
  }

  // ───────────────────────────── Ítems ─────────────────────────────

  private getItemTexture(icon: string): string {
    const key = `item-${icon}`;
    return this.textures.exists(key) ? key : 'item-fallback';
  }

  private publishInventory(): void {
    const weapon = getItem(ITEM_CATALOG, this.character.loadout.weaponId);
    this.registry.set('inventory', {
      weapon: { icon: this.getItemTexture(weapon.icon), name: weapon.name },
      relics: Object.entries(this.character.loadout.relics).map(([id, stacks]) => {
        const relic = getItem(ITEM_CATALOG, id);
        return { icon: this.getItemTexture(relic.icon), name: relic.name, stacks };
      }),
      consumables: this.consumables.map((id) => {
        if (!id) {
          return null;
        }
        const item = getItem(ITEM_CATALOG, id);
        return { icon: this.getItemTexture(item.icon), name: item.name };
      }),
    });
    this.registry.set('playerStats', this.playerStats);
  }

  private dropItem(itemId: string, x: number, y: number, delayMs = 0): void {
    const entry: PickupEntry = {
      id: this.nextPickupId++,
      itemId,
      x,
      y,
      notBefore: this.time.now + delayMs,
    };
    const list = this.roomPickups.get(this.currentRoom.id) ?? [];
    list.push(entry);
    this.roomPickups.set(this.currentRoom.id, list);
    this.spawnPickupSprite(entry);
  }

  private restoreRoomPickups(): void {
    for (const entry of this.roomPickups.get(this.currentRoom.id) ?? []) {
      this.spawnPickupSprite(entry);
    }
  }

  private spawnPickupSprite(entry: PickupEntry): void {
    const item = getItem(ITEM_CATALOG, entry.itemId);
    const sprite = this.pickups.create(
      entry.x,
      entry.y,
      this.getItemTexture(item.icon),
    ) as Phaser.Physics.Arcade.Sprite;
    sprite.setDepth(4);
    sprite.setData('pickupId', entry.id);
    const body = sprite.body as Phaser.Physics.Arcade.Body;
    body.setSize(16, 16);
    body.setAllowGravity(false);
    body.setImmovable(true);

    const glow = this.add
      .image(entry.x, entry.y, 'glow')
      .setDepth(3.9)
      .setScale(0.9)
      .setAlpha(0.45)
      .setTint(RARITY_COLORS[item.rarity] ?? 0xffffff)
      .setBlendMode(Phaser.BlendModes.ADD);
    const bob = this.tweens.add({
      targets: sprite,
      y: entry.y - 2,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    sprite.once(Phaser.GameObjects.Events.DESTROY, () => {
      bob.remove();
      glow.destroy();
    });
  }

  private removePickupEntry(id: number): void {
    const list = this.roomPickups.get(this.currentRoom.id);
    if (list) {
      this.roomPickups.set(
        this.currentRoom.id,
        list.filter((entry) => entry.id !== id),
      );
    }
  }

  private collectPickup(sprite: Phaser.Physics.Arcade.Sprite): void {
    if (!sprite.active || !isPlayerAlive(this.playerStats)) {
      return;
    }
    const id = sprite.getData('pickupId') as number;
    const entry = this.roomPickups
      .get(this.currentRoom.id)
      ?.find((candidate) => candidate.id === id);
    if (!entry || this.time.now < entry.notBefore) {
      return;
    }
    if (
      Math.hypot(sprite.x - this.player.x, sprite.y - (this.player.y - 4)) >
      PICKUP_RANGE_PX + 4
    ) {
      return;
    }

    const item = getItem(ITEM_CATALOG, entry.itemId);
    let taken = false;

    if (item.kind === 'relic') {
      const result = acquireRelic(this.character, ITEM_CATALOG, item.id);
      taken = result.ok;
      this.showToast(
        result.ok
          ? `${item.name}${result.stacks > 1 ? ` ×${result.stacks}` : ''}: ${item.description}`
          : `${item.name}: ya tenés el máximo`,
      );
      if (result.ok && result.hpGained > 0) {
        this.spawnDamageText(this.player.x, this.player.y - 14, `+${result.hpGained}`, '#7dff8a', true);
      }
    } else if (item.kind === 'weapon') {
      const { previousId } = equipWeapon(this.character, ITEM_CATALOG, item.id);
      taken = true;
      this.dropItem(previousId, this.player.x + 18, this.player.y, 1800);
      this.showToast(`Arma: ${item.name} · ${item.description}`);
    } else {
      const slot = this.consumables.indexOf(null);
      if (slot >= 0) {
        this.consumables[slot] = item.id;
        taken = true;
        this.showToast(`${item.name} guardado en [${slot + 1}]`);
      } else if (
        this.playerStats.hp < this.playerStats.maxHp &&
        canUseConsumable(this.character, item)
      ) {
        useConsumable(this.character, ITEM_CATALOG, item.id);
        taken = true;
        this.showToast(`Usaste ${item.name}`);
      } else {
        this.showToast('Inventario lleno');
        entry.notBefore = this.time.now + 1500;
      }
    }

    if (!taken) {
      return;
    }
    this.playSfx(item.kind === 'consumable' ? SFX.heartCollect : SFX.itemEquip);
    this.removePickupEntry(id);
    const body = sprite.body as Phaser.Physics.Arcade.Body;
    body.enable = false;
    this.tweens.add({
      targets: sprite,
      y: sprite.y - 8,
      alpha: 0,
      duration: 180,
      onComplete: () => sprite.destroy(),
    });
    this.publishInventory();
  }

  private useConsumableSlot(index: number): void {
    const id = this.consumables[index];
    if (!id || !isPlayerAlive(this.playerStats)) {
      return;
    }
    const item = getItem(ITEM_CATALOG, id);
    const result = useConsumable(this.character, ITEM_CATALOG, id);
    if (!result.ok) {
      this.showToast('Ya tenés la vida llena');
      return;
    }
    this.consumables[index] = null;
    this.playSfx(SFX.heartCollect);
    const parts: string[] = [];
    if (result.healed > 0) {
      parts.push(`+${result.healed} vida`);
      this.spawnDamageText(this.player.x, this.player.y - 14, `+${result.healed}`, '#7dff8a', true);
    }
    if (result.regen) {
      parts.push('regeneración');
    }
    parts.push(...result.buffs);
    this.showToast(`${item.name}: ${parts.join(' · ')}`);
    this.publishInventory();
  }

  private updateTimedItemEffects(delta: number): void {
    const result = updateTimedEffects(this.character, ITEM_CATALOG, delta);
    if (result.healed > 0) {
      this.spawnDamageText(this.player.x, this.player.y - 14, `+${result.healed}`, '#7dff8a');
    }
    if (result.expiredBuffs.length > 0) {
      this.showToast(`Terminó: ${result.expiredBuffs.join(', ')}`);
    }
    if (result.expiredBuffs.length > 0 || result.healed > 0) {
      this.registry.set('playerStats', this.playerStats);
    }
  }

  // ───────────────────────── Portal del jefe ─────────────────────────

  private openBossPortal(pos: { x: number; y: number }): void {
    if (this.bossPortalSprite) {
      return;
    }
    const portal = this.addRoomImage(pos.x, pos.y, 'exit', 1.5).setDepth(5);
    const glow = this.add
      .image(pos.x, pos.y, 'glow')
      .setDepth(6)
      .setScale(2.2)
      .setAlpha(0.55)
      .setTint(0x7ad0ff)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.roomObjects.push(glow);
    this.roomTweens.push(
      this.tweens.add({
        targets: glow,
        alpha: { from: 0.35, to: 0.7 },
        scale: { from: 2, to: 2.5 },
        duration: 650,
        yoyo: true,
        repeat: -1,
      }),
    );
    this.roomTweens.push(
      this.tweens.add({ targets: portal, angle: 360, duration: 4000, repeat: -1 }),
    );
    this.bossPortalSprite = portal;
  }

  private restoreBossPortal(): void {
    if (
      this.currentRoom.role === 'boss' &&
      this.bossPortalPos &&
      this.run.rooms.get(this.currentRoom.id)?.bossDefeated
    ) {
      this.openBossPortal(this.bossPortalPos);
    }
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
    this.playSfx(SFX.coin);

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
    markRoomVisited(this.run, roomId);
    this.buildRoom(this.currentRoom);
    this.restoreRoomPickups();
    this.restoreBossPortal();
    this.buildFog(this.currentRoom);
    this.updateRoomInfo();
    this.updateMusic();
    this.placePlayer(spawn);
    this.configureCamera(this.currentRoom);
    this.spawnHiredCompanions();
  }

  private updateRoomInfo(): void {
    const room = this.currentRoom;
    const cleared = isRoomCleared(this.run, room) ? ' · despejada' : '';
    this.registry.set(
      'roomInfo',
      `Piso ${this.floor.floor} · ${room.id} · ${room.decorated.archetype.name}${cleared}`,
    );
    this.minimapRevision += 1;
    this.registry.set(
      'minimap',
      createMinimapSnapshot(
        this.floor,
        this.run,
        this.currentRoom.id,
        this.minimapRevision,
      ),
    );
  }

  private updateMusic(): void {
    const key =
      this.currentRoom.role === 'boss' ? MUSIC_BOSS_KEY : MUSIC_COMMON_KEY;
    if (this.currentMusicKey === key) {
      return;
    }
    if (this.currentMusicKey) {
      this.sound.stopByKey(this.currentMusicKey);
    }
    this.currentMusicKey = key;
    this.sound.play(key, {
      loop: true,
      volume: key === MUSIC_BOSS_KEY ? MUSIC_BOSS_VOLUME : MUSIC_COMMON_VOLUME,
    });
  }

  private playSfx(effect: { key: string; volume: number }): void {
    this.sound.play(effect.key, { volume: effect.volume });
  }

  private showToast(text: string): void {
    this.registry.set('toast', { text, until: Date.now() + TOAST_MS });
  }

  private clearRoom(): void {
    this.chestSprites.clear();
    this.exitPortal = undefined;
    this.bossPortalSprite = undefined;
    this.bossTile = undefined;
    this.closeNpcDialog();
    this.npcs.clear();
    this.npcsGroup.clear(true, true);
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
    this.pickups.clear(true, true);
    this.companions.clear(true, true);
    this.roomLights = [];
    this.spikeTraps = [];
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
        this.bossTile = { x: spawn.x, y: spawn.y };
      } else if (spawn.kind === 'chest') {
        this.registerChest({ x: spawn.x, y: spawn.y });
      } else if (spawn.kind === 'exit') {
        const portal = this.addRoomImage(centerX, centerY, 'exit', 1.5);
        if (!isExitUnlocked(this.run)) {
          portal.setAlpha(0.35).setTint(0x888888);
        }
        this.exitPortal = portal;
      } else if (spawn.kind === 'npc') {
        this.spawnRoomNpc(spawn);
      } else if (spawn.kind === 'shop') {
        this.addRoomImage(centerX, centerY, 'shop', 5);
      }
    }

    this.spawnEnemies(room);
  }

  private spawnRoomNpc(spawn: DecorSpawn): void {
    const key = this.npcKey(spawn);
    if (this.hiredCompanions.has(key)) {
      return;
    }
    const kind = spawn.npcKind ?? 'soldier';
    const definition = npcDefinition(kind);
    const npc = this.npcsGroup.create(
      spawn.x * TILE_SIZE + TILE_SIZE / 2,
      spawn.y * TILE_SIZE + TILE_SIZE / 2 + 2,
      definition.texture,
    ) as Phaser.Physics.Arcade.Sprite;
    npc.setOrigin(0.5, definition.originY);
    npc.setScale(definition.scale);
    npc.setDepth(5);

    const body = npc.body as Phaser.Physics.Arcade.Body;
    body.setSize(definition.body.width, definition.body.height);
    body.setOffset(definition.body.offsetX, definition.body.offsetY);
    body.setAllowGravity(false);
    body.setImmovable(true);

    npc.setData('npcKind', kind);
    npc.play(definition.idleAnimation);
    this.npcs.set(key, npc);
  }

  private npcKey(spawn: DecorSpawn): string {
    return `${this.floor.floor}:${this.currentRoom.id}:${spawn.x},${spawn.y}`;
  }

  private addTileImage(
    x: number,
    y: number,
    frame: number,
    depth: number,
    texture = DUNGEON_TEXTURE,
  ): Phaser.GameObjects.Image {
    const image = this.add.image(x, y, texture, frame).setDepth(depth);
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
    if (placed.catalogId === 'trap-spikes') {
      const frames = SPIKE_FRAMES[(placed.x + placed.y) % 2]!;
      const image = this.addTileImage(
        placed.x * TILE_SIZE + TILE_SIZE / 2,
        placed.y * TILE_SIZE + TILE_SIZE / 2,
        frames.hidden,
        1.5,
        DUNGEON_TEXTURE,
      );
      this.spikeTraps.push({
        image,
        x: placed.x,
        y: placed.y,
        offsetMs: ((placed.x * 7 + placed.y * 13) % 5) * 400,
        lastHitCycle: -1,
        frames,
      });
      return;
    }
    const cells = placed.w * placed.h;
    const isChest = placed.catalogId === 'chest';
    const texture = isChest ? CHEST_OBJECT_TEXTURE : DUNGEON_TEXTURE;
    for (let yy = 0; yy < placed.h; yy++) {
      for (let xx = 0; xx < placed.w; xx++) {
        const frame = isChest
          ? CHEST_CLOSED_FRAME
          : placed.frames.length === cells
            ? placed.frames[yy * placed.w + xx]!
            : placed.frame;
        const depth = placed.blocksMovement ? 3 + (placed.y + yy) * 0.01 : 1;
        this.addTileImage(
          (placed.x + xx) * TILE_SIZE + TILE_SIZE / 2,
          (placed.y + yy) * TILE_SIZE + TILE_SIZE / 2,
          frame,
          depth,
          texture,
        );
      }
    }

    if (placed.emitsLight) {
      this.roomLights.push({
        x: placed.x + placed.w / 2,
        y: placed.y + placed.h / 2,
      });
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
      .setTint(
        LIGHT_COLORS[placed.catalogId] ??
          LIGHT_COLORS[placed.catalogId.replace(/-(rose|grey|violet)$/, '')] ??
          0xffffff,
      )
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
    for (const enemy of getLivingEnemies(this.run, room)) {
      this.spawnEnemy(enemy.kind, { x: enemy.x, y: enemy.y }, enemy.index);
    }
    const progress = this.run.rooms.get(room.id)!;
    if (room.role === 'boss' && this.bossTile && !progress.bossDefeated) {
      this.spawnBoss(this.bossTile);
    }
  }

  private spawnHiredCompanions(): void {
    this.companions.clear(true, true);
    const hired = [...this.hiredCompanions.values()];
    hired.forEach((companion, index) => {
      this.spawnCompanion(companion, index);
    });
  }

  private spawnCompanion(state: HiredCompanion, index: number): void {
    const definition = npcDefinition(state.kind);
    const point = this.companionPoint(index);
    const companion = this.companions.create(
      point.x,
      point.y,
      definition.texture,
    ) as Phaser.Physics.Arcade.Sprite;

    companion.setOrigin(0.5, definition.originY);
    companion.setScale(definition.scale);
    companion.setDepth(9);
    companion.setCollideWorldBounds(true);
    companion.setData('npcKind', state.kind);
    companion.setData('companionKey', state.key);
    companion.setData('path', null);
    companion.setData('pathRefreshAt', 0);

    const body = companion.body as Phaser.Physics.Arcade.Body;
    body.setSize(10, 6);
    body.setOffset(43, 51);
    body.setAllowGravity(false);
    body.setCollideWorldBounds(true);

    companion.play(definition.idleAnimation);
  }

  private getBehindVector(): Phaser.Math.Vector2 {
    if (this.facing === 'up') {
      return new Phaser.Math.Vector2(0, 1);
    }
    if (this.facing === 'down') {
      return new Phaser.Math.Vector2(0, -1);
    }
    return new Phaser.Math.Vector2(this.player.flipX ? 1 : -1, 0);
  }

  private companionPoint(index: number): { x: number; y: number } {
    const behind = this.getBehindVector();
    const distance = COMPANION_FOLLOW_DISTANCE + index * COMPANION_SPACING;
    return this.freeCompanionPoint(
      this.player.x + behind.x * distance,
      this.player.y + behind.y * distance,
    );
  }

  private freeCompanionPoint(x: number, y: number): { x: number; y: number } {
    const tileX = Math.floor(x / TILE_SIZE);
    const tileY = Math.floor(y / TILE_SIZE);
    if (!this.isBlockedTile(tileX, tileY)) {
      return { x, y };
    }

    const playerTileX = Math.floor(this.player.x / TILE_SIZE);
    const playerTileY = Math.floor(this.player.y / TILE_SIZE);
    for (let radius = 1; radius <= 4; radius++) {
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) {
            continue;
          }
          const nx = tileX + dx;
          const ny = tileY + dy;
          if (nx === playerTileX && ny === playerTileY) {
            continue;
          }
          if (!this.isBlockedTile(nx, ny)) {
            return {
              x: nx * TILE_SIZE + TILE_SIZE / 2,
              y: ny * TILE_SIZE + TILE_SIZE / 2 + 2,
            };
          }
        }
      }
    }
    return { x: this.player.x, y: this.player.y };
  }

  private hasClearLine(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
  ): boolean {
    const dx = toX - fromX;
    const dy = toY - fromY;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (TILE_SIZE / 2)));
    for (let i = 1; i <= steps; i++) {
      const x = fromX + (dx * i) / steps;
      const y = fromY + (dy * i) / steps;
      if (this.isBlockedTile(Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE))) {
        return false;
      }
    }
    return true;
  }

  private findCompanionTarget(
    companion: Phaser.Physics.Arcade.Sprite,
  ): Phaser.Physics.Arcade.Sprite | undefined {
    if (this.chatOpenForCompanions()) {
      return undefined;
    }
    let best: Phaser.Physics.Arcade.Sprite | undefined;
    let bestDistance = Infinity;
    for (const enemy of this.enemies.getChildren() as Phaser.Physics.Arcade.Sprite[]) {
      if (!enemy.active || enemy.getData('dead')) {
        continue;
      }
      const d = Math.hypot(enemy.x - companion.x, enemy.y - companion.y);
      const dPlayer = Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y);
      if (d > COMPANION_AGGRO_PX && dPlayer > COMPANION_AGGRO_PX) {
        continue;
      }
      if (dPlayer > COMPANION_LEASH_PX) {
        continue;
      }
      if (d < bestDistance) {
        best = enemy;
        bestDistance = d;
      }
    }
    return best;
  }

  private chatOpenForCompanions(): boolean {
    return Boolean(this.activeCompanionKind);
  }

  private companionAttack(
    companion: Phaser.Physics.Arcade.Sprite,
    enemy: Phaser.Physics.Arcade.Sprite,
    damage: number,
  ): void {
    const kind = enemy.getData('enemyKind') as EnemyKind;
    const companionKind =
      (companion.getData('npcKind') as FriendlyNpcKind | undefined) ?? 'soldier';
    const definition = npcDefinition(companionKind);
    // La animación de ataque (8 frames a 16 fps = 500 ms) manda sobre idle/walk;
    // el golpe conecta a mitad de la animación.
    companion.setVelocity(0, 0);
    companion.setFlipX(enemy.x < companion.x);
    companion.setData('attackingUntil', this.time.now + COMPANION_ATTACK_ANIM_MS);
    companion.anims.play(definition.attackAnimation, true);
    this.playSfx(SFX.swipe);
    this.time.delayedCall(COMPANION_ATTACK_ANIM_MS * 0.45, () => {
      if (
        !companion.active ||
        !enemy.active ||
        enemy.getData('dead') ||
        Math.hypot(enemy.x - companion.x, enemy.y - companion.y) >
          COMPANION_ATTACK[companionKind].range * 1.6
      ) {
        return;
      }
      this.damageEnemy(enemy, kind, damage, false, companion);
    });
  }

  private updateSpikeTraps(): void {
    if (this.spikeTraps.length === 0) {
      return;
    }
    const now = this.time.now;
    // Hitbox de los pies del jugador.
    const feetX = this.player.x;
    const feetY = this.player.y + 2;
    for (const trap of this.spikeTraps) {
      const phase = (now + trap.offsetMs) % SPIKE_CYCLE_MS;
      const state =
        phase < SPIKE_HIDDEN_MS
          ? 'hidden'
          : phase < SPIKE_HIDDEN_MS + SPIKE_WARN_MS
            ? 'warn'
            : 'out';
      const frame = trap.frames[state];
      if (trap.image.frame.name !== String(frame)) {
        trap.image.setFrame(frame);
      }
      if (state !== 'out' || this.playerDead) {
        continue;
      }
      const cx = trap.x * TILE_SIZE + TILE_SIZE / 2;
      const cy = trap.y * TILE_SIZE + TILE_SIZE / 2;
      const cycle = Math.floor((now + trap.offsetMs) / SPIKE_CYCLE_MS);
      if (
        cycle !== trap.lastHitCycle &&
        Math.abs(feetX - cx) <= 6 &&
        Math.abs(feetY - cy) <= 6
      ) {
        // Un solo golpe por extensión de pinchos.
        trap.lastHitCycle = cycle;
        this.damagePlayerFromEnemy(SPIKE_DAMAGE);
      }
    }
  }

  /** Ordena por Y: quien está más al sur se dibuja delante (no se pisa la cabeza). */
  private sortActorDepths(): void {
    const sort = (sprite: Phaser.GameObjects.Sprite): void => {
      sprite.setDepth(6.5 + sprite.y * 0.0005);
    };
    sort(this.player);
    for (const e of this.enemies.getChildren() as Phaser.GameObjects.Sprite[]) {
      sort(e);
    }
    for (const c of this.companions.getChildren() as Phaser.GameObjects.Sprite[]) {
      sort(c);
    }
  }

  private updateCompanions(delta: number): void {
    const now = this.time.now;
    const children = this.companions.getChildren() as Phaser.Physics.Arcade.Sprite[];
    const steer = 1 - Math.pow(1 - COMPANION_STEER, delta / 16.67);

    children.forEach((companion, index) => {
      if (!companion.active) {
        return;
      }
      const kind =
        (companion.getData('npcKind') as FriendlyNpcKind | undefined) ??
        'soldier';
      const definition = npcDefinition(kind);
      const followPoint = this.companionPoint(index);
      if (now < ((companion.getData('attackingUntil') as number | undefined) ?? 0)) {
        companion.setVelocity(0, 0);
        return;
      }
      const toPlayer = Math.hypot(
        this.player.x - companion.x,
        this.player.y - companion.y,
      );
      if (toPlayer > COMPANION_TELEPORT_DISTANCE) {
        companion.setPosition(followPoint.x, followPoint.y);
        companion.setVelocity(0, 0);
        companion.anims.play(definition.idleAnimation, true);
        return;
      }

      let point: { x: number; y: number } = followPoint;
      let stopDistance = COMPANION_STOP_DISTANCE;
      const foe = this.findCompanionTarget(companion);
      if (foe) {
        const attack = COMPANION_ATTACK[kind];
        const distance = Math.hypot(foe.x - companion.x, foe.y - companion.y);
        point = { x: foe.x, y: foe.y };
        stopDistance = attack.range * 0.8;
        companion.setFlipX(foe.x < companion.x);
        if (
          distance <= attack.range &&
          now >= ((companion.getData('attackReadyAt') as number | undefined) ?? 0)
        ) {
          companion.setData('attackReadyAt', now + attack.cooldownMs);
          this.companionAttack(companion, foe, attack.damage);
          return;
        }
      }

      const toTarget = Math.hypot(point.x - companion.x, point.y - companion.y);
      if (toTarget <= stopDistance) {
        companion.setVelocity(0, 0);
        companion.anims.play(definition.idleAnimation, true);
        return;
      }

      let direction: { x: number; y: number } | undefined;
      if (this.hasClearLine(companion.x, companion.y, point.x, point.y)) {
        direction = directionBetween(companion, point);
        companion.setData('path', null);
      } else {
        let path = companion.getData('path') as TileCoord[] | null | undefined;
        if (
          !path ||
          path.length === 0 ||
          now >=
            ((companion.getData('pathRefreshAt') as number | undefined) ?? 0)
        ) {
          path = findPath(
            this.currentRoom.decorated.grid.width,
            this.currentRoom.decorated.grid.height,
            (x, y) => this.isBlockedTile(x, y),
            {
              x: Math.floor(companion.x / TILE_SIZE),
              y: Math.floor(companion.y / TILE_SIZE),
            },
            {
              x: Math.floor(point.x / TILE_SIZE),
              y: Math.floor(point.y / TILE_SIZE),
            },
            { maxNodes: 600 },
          );
          companion.setData('path', path);
          companion.setData('pathRefreshAt', now + COMPANION_PATH_REFRESH_MS);
        }

        while (path && path.length > 0) {
          const next = path[0]!;
          const nextX = next.x * TILE_SIZE + TILE_SIZE / 2;
          const nextY = next.y * TILE_SIZE + TILE_SIZE / 2;
          if (
            Math.hypot(nextX - companion.x, nextY - companion.y) <=
            PATH_REACHED_PX
          ) {
            path.shift();
            continue;
          }
          break;
        }

        const next = path?.[0];
        direction = next
          ? directionBetween(companion, {
              x: next.x * TILE_SIZE + TILE_SIZE / 2,
              y: next.y * TILE_SIZE + TILE_SIZE / 2,
            })
          : directionBetween(companion, point);
      }

      if (!direction || (direction.x === 0 && direction.y === 0)) {
        companion.setVelocity(0, 0);
        companion.anims.play(definition.idleAnimation, true);
        return;
      }

      const body = companion.body as Phaser.Physics.Arcade.Body;
      const vx = Phaser.Math.Linear(
        body.velocity.x,
        direction.x * COMPANION_SPEED,
        steer,
      );
      const vy = Phaser.Math.Linear(
        body.velocity.y,
        direction.y * COMPANION_SPEED,
        steer,
      );
      if (Math.hypot(vx, vy) < 4) {
        companion.setVelocity(0, 0);
        companion.anims.play(definition.idleAnimation, true);
        return;
      }

      companion.setVelocity(vx, vy);
      companion.anims.play(definition.walkAnimation, true);
      if (Math.abs(direction.x) >= Math.abs(direction.y)) {
        companion.setFlipX(direction.x < 0);
      } else {
        companion.setFlipX(false);
      }
    });
  }

  private spawnBoss(tile: TileCoord): void {
    const stats = getBossStats(this.floor.floor);
    this.spawnEnemy('skeleton', tile, -1);
    const boss = this.enemies.getChildren().at(-1) as Phaser.Physics.Arcade.Sprite;
    boss.setScale(stats.scale);
    // Con el sprite escalado el hitbox se desplaza: se recentra en los pies.
    const body = boss.body as Phaser.Physics.Arcade.Body;
    body.setSize(BOSS_BODY_W / stats.scale, BOSS_BODY_H / stats.scale);
    body.updateFromGameObject();
    const dx = boss.x - body.center.x;
    const dy = boss.y + 2 - BOSS_BODY_H / 2 - body.center.y;
    body.setOffset(
      body.offset.x + dx / stats.scale,
      body.offset.y + dy / stats.scale,
    );
    body.updateFromGameObject();
    boss.setData('boss', true);
    boss.setData('hp', stats.hp);
    boss.setData('maxHp', stats.hp);
    boss.setData('damage', stats.damage);
    boss.setData('attackCooldownMs', stats.attackCooldownMs);
    boss.setData('idleState', null);
  }

  private registerChest(tile: TileCoord): void {
    const opened = isChestOpened(this.run, this.currentRoom.id, tile);
    const image = this.addTileImage(
      tile.x * TILE_SIZE + TILE_SIZE / 2,
      tile.y * TILE_SIZE + TILE_SIZE / 2,
      CHEST_OPEN_FRAME,
      3.5,
      CHEST_OBJECT_TEXTURE,
    );
    image.setVisible(opened);
    this.chestSprites.set(`${tile.x},${tile.y}`, image);
  }

  private spawnEnemy(kind: EnemyKind, tile: TileCoord, index: number): void {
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
    enemy.setData('statuses', createStatusTracker());
    enemy.setData('roomEnemyIndex', index);
    enemy.setData('roomId', this.currentRoom.id);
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
    const now = this.time.now;
    for (const child of this.enemies.getChildren()) {
      const enemy = child as Phaser.Physics.Arcade.Sprite;
      if (!enemy.active || enemy.getData('dead')) {
        continue;
      }

      const kind = enemy.getData('enemyKind') as EnemyKind;
      enemy.setVisible(this.isEnemyIlluminated(enemy));
      const tracker = enemy.getData('statuses') as StatusTracker;
      if (tracker.active.length > 0) {
        const tick = tickStatuses(tracker, delta);
        if (tick.damage > 0) {
          this.damageEnemyOverTime(enemy, kind, tick.damage);
          if (enemy.getData('dead')) {
            continue;
          }
        }
      }
      const moveMultiplier = getMoveMultiplier(tracker);
      enemy.setData('attackMultiplier', getAttackSpeedMultiplier(tracker));

      if (isImmobilized(tracker)) {
        enemy.setVelocity(0, 0);
        if (((enemy.getData('windupUntil') as number | undefined) ?? 0) > 0) {
          enemy.setData('windupUntil', 0);
        }
        this.applyStatusTint(enemy, tracker);
        continue;
      }

      if (enemy.getData('boss')) {
        this.updateBoss(enemy, delta);
      } else if (now >= ((enemy.getData('stunUntil') as number | undefined) ?? 0)) {
        this.updateChaser(enemy, kind, delta);
      }

      if (moveMultiplier < 1 && enemy.body) {
        (enemy.body as Phaser.Physics.Arcade.Body).velocity.scale(moveMultiplier);
      }
      this.applyStatusTint(enemy, tracker);
    }
  }

  private applyStatusTint(
    enemy: Phaser.Physics.Arcade.Sprite,
    tracker: StatusTracker,
  ): void {
    const telegraphing =
      ((enemy.getData('windupUntil') as number | undefined) ?? 0) > 0 ||
      enemy.getData('bossState') === 'windup';
    if (telegraphing) {
      return;
    }
    const tint = getStatusTint(tracker);
    if (tint !== undefined) {
      enemy.setTint(tint);
      enemy.setData('statusTinted', true);
    } else if (enemy.getData('statusTinted')) {
      enemy.clearTint();
      enemy.setData('statusTinted', false);
    }
  }

  private applyStatusToEnemy(
    enemy: Phaser.Physics.Arcade.Sprite,
    status: StatusEffectDef,
  ): void {
    const isBoss = !!enemy.getData('boss');
    const result = applyStatus(
      enemy.getData('statuses') as StatusTracker,
      status,
      isBoss ? { durationScale: 0.5, allowFreeze: false } : {},
    );
    if (result === 'applied' || result === 'stacked') {
      this.spawnDamageText(
        enemy.x,
        enemy.y - enemy.displayHeight * 0.7,
        STATUS_NAMES[status.id] ?? status.id,
        '#ffb35a',
      );
    }
  }

  private damageEnemyOverTime(
    enemy: Phaser.Physics.Arcade.Sprite,
    kind: EnemyKind,
    damage: number,
  ): void {
    const hp = (enemy.getData('hp') as number) - damage;
    enemy.setData('hp', hp);
    this.spawnDamageText(
      enemy.x,
      enemy.y - enemy.displayHeight * 0.4,
      String(Math.round(damage)),
      '#ff9a4a',
    );
    if (hp <= 0) {
      this.killEnemy(enemy, kind);
    }
  }

  private getDetectionRange(enemy: Phaser.Physics.Arcade.Sprite): number {
    return enemy.getData('boss')
      ? BOSS_CHARGE.detectionRange
      : ENEMY_DETECTION_RANGE;
  }

  private getEnemySpeed(
    enemy: Phaser.Physics.Arcade.Sprite,
    kind: EnemyKind,
  ): number {
    const multiplier =
      (enemy.getData('speedMultiplier') as number | undefined) ?? 1;
    return ENEMY_COMBAT[kind].speed * multiplier;
  }

  /** Dirección de persecución: línea recta si hay visión, si no A* por los tiles. */
  private getChaseDirection(
    enemy: Phaser.Physics.Arcade.Sprite,
  ): { x: number; y: number } | null {
    if (this.hasClearPathToPlayer(enemy)) {
      enemy.setData('path', null);
      return directionBetween(enemy, this.player);
    }

    const now = this.time.now;
    let path = enemy.getData('path') as TileCoord[] | null | undefined;
    if (!path || now >= ((enemy.getData('pathRefreshAt') as number | undefined) ?? 0)) {
      const { grid } = this.currentRoom.decorated;
      path = findPath(
        grid.width,
        grid.height,
        (x, y) => this.isBlockedTile(x, y),
        {
          x: Math.floor(enemy.x / TILE_SIZE),
          y: Math.floor(enemy.y / TILE_SIZE),
        },
        {
          x: Math.floor(this.player.x / TILE_SIZE),
          y: Math.floor(this.player.y / TILE_SIZE),
        },
        { maxNodes: 600 },
      );
      if (path && path.length > 14) {
        path = null;
      }
      enemy.setData('path', path);
      enemy.setData('pathRefreshAt', now + PATH_REFRESH_MS);
    }

    while (path && path.length > 0) {
      const next = path[0]!;
      const targetX = next.x * TILE_SIZE + TILE_SIZE / 2;
      const targetY = next.y * TILE_SIZE + TILE_SIZE / 2;
      if (Math.hypot(targetX - enemy.x, targetY - enemy.y) <= PATH_REACHED_PX) {
        path.shift();
        continue;
      }
      return directionBetween(enemy, { x: targetX, y: targetY });
    }

    return null;
  }

  private updateChaser(
    enemy: Phaser.Physics.Arcade.Sprite,
    kind: EnemyKind,
    delta: number,
  ): void {
    const now = this.time.now;
    const offsetX = this.player.x - enemy.x;
    const offsetY = this.player.y - enemy.y;
    const distance = Math.hypot(offsetX, offsetY);

    const windupUntil = (enemy.getData('windupUntil') as number | undefined) ?? 0;
    if (windupUntil > 0) {
      enemy.setVelocity(0, 0);
      this.playEnemyAnimation(enemy, kind, offsetX, offsetY, false);
      if (now >= windupUntil) {
        this.resolveEnemyStrike(enemy, kind);
      }
      return;
    }

    if (distance > 0 && distance <= ENEMY_COMBAT[kind].attackRange) {
      enemy.setData('idleState', null);
      enemy.setVelocity(0, 0);
      this.updateEnemyAttack(enemy, kind, offsetX, offsetY);
      return;
    }

    if (distance > 0 && distance <= this.getDetectionRange(enemy)) {
      const direction = this.getChaseDirection(enemy);
      if (direction) {
        enemy.setData('idleState', null);
        const speed = this.getEnemySpeed(enemy, kind);
        enemy.setVelocity(direction.x * speed, direction.y * speed);
        this.playEnemyAnimation(enemy, kind, direction.x, direction.y, true);
        return;
      }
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
    if (now < nextAttackAt || !this.hasClearPathToPlayer(enemy)) {
      return;
    }

    // Aviso: el enemigo se tiñe y se frena antes de golpear. Se puede esquivar
    // o cancelar pegándole.
    enemy.setData('windupUntil', now + ENEMY_COMBAT[kind].windupMs);
    enemy.setTint(0xffe066);
  }

  private resolveEnemyStrike(
    enemy: Phaser.Physics.Arcade.Sprite,
    kind: EnemyKind,
  ): void {
    const now = this.time.now;
    enemy.setData('windupUntil', 0);
    enemy.clearTint();
    enemy.setData(
      'nextAttackAt',
      now +
        ((enemy.getData('attackCooldownMs') as number | undefined) ??
          ENEMY_COMBAT[kind].cooldownMs) /
          Math.max(0.2, (enemy.getData('attackMultiplier') as number | undefined) ?? 1),
    );
    enemy.setData('attackAnimUntil', now + ENEMY_ATTACK_ANIM_MS);
    this.playEnemyAttackAnimation(
      enemy,
      kind,
      this.player.x - enemy.x,
      this.player.y - enemy.y,
    );

    const reach = ENEMY_COMBAT[kind].attackRange * 1.3;
    const distance = Math.hypot(this.player.x - enemy.x, this.player.y - enemy.y);
    if (distance <= reach && this.hasClearPathToPlayer(enemy)) {
      this.damagePlayerFromEnemy(
        (enemy.getData('damage') as number | undefined) ??
          ENEMY_COMBAT[kind].damage,
        enemy,
      );
    }
  }

  private updateBoss(enemy: Phaser.Physics.Arcade.Sprite, delta: number): void {
    const now = this.time.now;
    const hp = enemy.getData('hp') as number;
    const maxHp = enemy.getData('maxHp') as number;
    const state = (enemy.getData('bossState') as string | undefined) ?? 'chase';
    const body = enemy.body as Phaser.Physics.Arcade.Body;

    if (!enemy.getData('enraged') && isBossEnraged(hp, maxHp)) {
      enemy.setData('enraged', true);
      enemy.setData('speedMultiplier', BOSS_CHARGE.enragedSpeedMultiplier);
      this.showToast('¡El jefe se enfurece!');
      this.cameras.main.shake(220, 0.004);
    }
    const enraged = !!enemy.getData('enraged');

    if (state === 'windup') {
      enemy.setVelocity(0, 0);
      this.playEnemyAnimation(enemy, 'skeleton', 0, 0, false);
      if (now >= (enemy.getData('bossUntil') as number)) {
        enemy.setData('bossState', 'charge');
        enemy.setData('bossUntil', now + BOSS_CHARGE.durationMs);
        enemy.setData('chargeHit', false);
        enemy.clearTint();
      }
      return;
    }

    if (state === 'charge') {
      const dir = enemy.getData('chargeDir') as { x: number; y: number };
      enemy.setVelocity(dir.x * BOSS_CHARGE.speed, dir.y * BOSS_CHARGE.speed);
      this.playEnemyAnimation(enemy, 'skeleton', dir.x, dir.y, true);

      const distance = Math.hypot(this.player.x - enemy.x, this.player.y - enemy.y);
      if (!enemy.getData('chargeHit') && distance <= 20) {
        enemy.setData('chargeHit', true);
        this.damagePlayerFromEnemy(
          ((enemy.getData('damage') as number) ?? 20) * BOSS_CHARGE.damageMultiplier,
          enemy,
        );
      }

      // Solo cuenta como choque si ya arrancó y el bloqueo es en la dirección de la embestida.
      const started =
        now >=
        (enemy.getData('bossUntil') as number) - BOSS_CHARGE.durationMs + 120;
      const blocked =
        started &&
        ((dir.x > 0.3 && body.blocked.right) ||
          (dir.x < -0.3 && body.blocked.left) ||
          (dir.y > 0.3 && body.blocked.down) ||
          (dir.y < -0.3 && body.blocked.up));
      if (now >= (enemy.getData('bossUntil') as number) || blocked) {
        enemy.setVelocity(0, 0);
        enemy.setData('bossState', 'recover');
        enemy.setData('bossUntil', now + (blocked ? 900 : 550));
        enemy.setData(
          'nextChargeAt',
          now +
            (enraged ? BOSS_CHARGE.enragedCooldownMs : BOSS_CHARGE.cooldownMs),
        );
        if (blocked) {
          this.cameras.main.shake(120, 0.003);
        }
      }
      return;
    }

    if (state === 'recover') {
      enemy.setVelocity(0, 0);
      this.playEnemyAnimation(enemy, 'skeleton', 0, 0, false);
      if (now >= (enemy.getData('bossUntil') as number)) {
        enemy.setData('bossState', 'chase');
      }
      return;
    }

    const distance = Math.hypot(this.player.x - enemy.x, this.player.y - enemy.y);
    const nextChargeAt = (enemy.getData('nextChargeAt') as number | undefined) ?? now + 1500;
    if (
      enemy.getData('nextChargeAt') === undefined
    ) {
      enemy.setData('nextChargeAt', nextChargeAt);
    }
    const windupUntil = (enemy.getData('windupUntil') as number | undefined) ?? 0;
    if (
      windupUntil === 0 &&
      now >= nextChargeAt &&
      distance >= BOSS_CHARGE.minDistance &&
      distance <= BOSS_CHARGE.detectionRange &&
      this.hasClearPathToPlayer(enemy)
    ) {
      enemy.setData('bossState', 'windup');
      enemy.setData('bossUntil', now + BOSS_CHARGE.windupMs);
      enemy.setData('chargeDir', directionBetween(enemy, this.player));
      enemy.setData('idleState', null);
      enemy.setTint(0xff4040);
      this.showToast('¡El jefe se prepara para embestir!');
      return;
    }

    this.updateChaser(enemy, 'skeleton', delta);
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

  private damagePlayerFromEnemy(
    rawDamage: number,
    source?: Phaser.Physics.Arcade.Sprite,
  ): void {
    if (!isPlayerAlive(this.playerStats)) {
      return;
    }

    if (this.cheatsEnabled) {
      return;
    }

    const now = this.time.now;
    if (now < this.playerHitUntil) {
      return;
    }

    const damage = damagePlayer(this.playerStats, rawDamage);
    if (damage <= 0) {
      return;
    }

    this.playerHitUntil = now + PLAYER_HIT_INVULNERABILITY_MS;
    this.registry.set('playerStats', this.playerStats);
    this.playSfx(SFX.hurt);
    this.player.setTint(0xff6666);
    this.spawnDamageText(this.player.x, this.player.y - 14, `-${damage}`, '#ff6b6b', true);
    this.cameras.main.shake(90, 0.0025);
    if (source) {
      const away = directionBetween(source, this.player);
      this.playerKnock.set(
        away.x * PLAYER_KNOCKBACK.speed,
        away.y * PLAYER_KNOCKBACK.speed,
      );
      this.playerKnockUntil = now + PLAYER_KNOCKBACK.durationMs;
    }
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
    this.closeNpcDialog();
    this.playSfx(SFX.lose);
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
    const speed = ENEMY_COMBAT[kind].idleSpeed;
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
