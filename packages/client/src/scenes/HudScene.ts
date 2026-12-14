import Phaser from 'phaser';
import type { PlayerStats, RoomRole } from '@roguelike/engine';
import type { MinimapSnapshot } from '../minimap';
import type { NpcDialogState } from '../npcs';

const HEART_COUNT = 3;
const HEART_SIZE = 16;
const HUD_SCALE = 3;
const HUD_MARGIN = 12;
const HEART_GAP = 2;
const HUD_ROW_GAP = 6;
const HEART_DISPLAY_SIZE = HEART_SIZE * HUD_SCALE;
const HEART_STRIDE = HEART_DISPLAY_SIZE + HEART_GAP;
const COIN_FRAME_SIZE = 25;
const COIN_HUD_SCALE = 2;
const COIN_ICON_SIZE = COIN_FRAME_SIZE * COIN_HUD_SCALE;
const COIN_TEXT_GAP = 6;
const MINIMAP_CELL = 14;
const MINIMAP_GAP = 4;
const MINIMAP_PADDING = 6;
const MINIMAP_ROOM_TEXT_GAP = 8;
const MINIMAP_ROLE_COLORS: Record<RoomRole, number> = {
  start: 0x64d38a,
  combat: 0x9a93b8,
  treasure: 0xe0b84e,
  npc: 0x6fa8ff,
  shop: 0x5fd4c8,
  boss: 0xd45b62,
  exit: 0xb88cff,
};

type HeartState = 'empty' | 'half' | 'full';

export class HudScene extends Phaser.Scene {
  private hearts: Phaser.GameObjects.Image[] = [];
  private shields: Phaser.GameObjects.Image[] = [];
  private coinIcon!: Phaser.GameObjects.Image;
  private coinText!: Phaser.GameObjects.Text;
  private deathText!: Phaser.GameObjects.Text;
  private roomText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private dodgeText!: Phaser.GameObjects.Text;
  private toastText!: Phaser.GameObjects.Text;
  private winText!: Phaser.GameObjects.Text;
  private npcPanel!: Phaser.GameObjects.Rectangle;
  private npcName!: Phaser.GameObjects.Text;
  private npcDialogue!: Phaser.GameObjects.Text;
  private npcPrompt!: Phaser.GameObjects.Text;
  private minimapGraphics!: Phaser.GameObjects.Graphics;
  private minimapKey = '';
  private inventoryObjects: Phaser.GameObjects.GameObject[] = [];
  private inventoryKey = '';

  constructor() {
    super('Hud');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('rgba(0,0,0,0)');
    this.cameras.main.transparent = true;
    this.hearts = [];
    this.shields = [];
    this.minimapGraphics = this.add.graphics().setDepth(10);

    for (let index = 0; index < HEART_COUNT; index++) {
      this.hearts.push(
        this.add
          .image(0, 0, 'hud-heart-empty')
          .setOrigin(0)
          .setScale(HUD_SCALE),
      );
    }

    for (let index = 0; index < HEART_COUNT; index++) {
      this.shields.push(
        this.add
          .image(0, 0, 'hud-armor-empty')
          .setOrigin(0)
          .setScale(HUD_SCALE),
      );
    }

    this.coinIcon = this.add
      .image(0, 0, 'gold', 0)
      .setOrigin(0)
      .setScale(COIN_HUD_SCALE);

    this.coinText = this.add
      .text(0, 0, '0', {
        fontFamily: 'monospace',
        fontSize: '24px',
        color: '#ffd66b',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0, 0.5);

    this.roomText = this.add
      .text(0, 0, '', {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: '#d9d4f2',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(1, 0);

    const overlayStyle = {
      fontFamily: 'monospace',
      fontSize: '20px',
      color: '#fff3c4',
      align: 'center',
      stroke: '#000000',
      strokeThickness: 4,
    };
    this.hintText = this.add.text(0, 0, '', overlayStyle).setOrigin(0.5, 1);
    this.dodgeText = this.add
      .text(0, 0, 'Shift/K · Esquivar', { ...overlayStyle, fontSize: '14px', strokeThickness: 3 })
      .setOrigin(0, 1);
    this.toastText = this.add
      .text(0, 0, '', { ...overlayStyle, color: '#9be7a0' })
      .setOrigin(0.5, 0)
      .setVisible(false);
    this.winText = this.add
      .text(0, 0, '', { ...overlayStyle, fontSize: '28px', color: '#ffe08a' })
      .setOrigin(0.5)
      .setVisible(false);

    this.deathText = this.add
      .text(0, 0, 'Has muerto\nPulsa R para reiniciar', {
        fontFamily: 'monospace',
        fontSize: '24px',
        color: '#f4e9ff',
        align: 'center',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setVisible(false);

    this.npcPanel = this.add
      .rectangle(0, 0, 100, 100, 0x0b0b12, 0.94)
      .setStrokeStyle(3, 0x6fa8ff, 1)
      .setOrigin(0)
      .setDepth(25)
      .setVisible(false);
    this.npcName = this.add
      .text(0, 0, '', {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#8fc1ff',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setDepth(26)
      .setVisible(false);
    this.npcDialogue = this.add
      .text(0, 0, '', {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: '#f4e9ff',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setDepth(26)
      .setVisible(false);
    this.npcPrompt = this.add
      .text(0, 0, '', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#9be7a0',
        align: 'right',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(1, 1)
      .setDepth(26)
      .setVisible(false);

    this.scene.bringToTop();
    this.layout();
    this.refresh();

    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this);
    });
  }

  update(): void {
    this.refresh();
  }

  private layout(): void {
    this.cameras.main.setSize(this.scale.width, this.scale.height);

    this.hearts.forEach((heart, index) => {
      heart.setPosition(HUD_MARGIN + index * HEART_STRIDE, HUD_MARGIN);
    });

    const shieldY = HUD_MARGIN + HEART_DISPLAY_SIZE + HUD_ROW_GAP;
    this.shields.forEach((shield, index) => {
      shield.setPosition(HUD_MARGIN + index * HEART_STRIDE, shieldY);
    });

    const coinY = shieldY + HEART_DISPLAY_SIZE + HUD_ROW_GAP;
    this.coinIcon.setPosition(HUD_MARGIN, coinY);
    this.coinText.setPosition(
      HUD_MARGIN + COIN_ICON_SIZE + COIN_TEXT_GAP,
      coinY + COIN_ICON_SIZE / 2,
    );

    this.roomText.setPosition(this.scale.width - HUD_MARGIN, HUD_MARGIN);
    this.deathText.setPosition(
      this.scale.width / 2,
      this.scale.height / 2,
    );
    this.winText.setPosition(this.scale.width / 2, this.scale.height / 2);
    this.hintText.setPosition(this.scale.width / 2, this.scale.height - 24);
    this.dodgeText.setPosition(HUD_MARGIN, this.scale.height - HUD_MARGIN);
    this.toastText.setPosition(this.scale.width / 2, HUD_MARGIN + 28);

    const dialogWidth = Math.min(720, this.scale.width - 40);
    const dialogHeight = 128;
    const dialogX = (this.scale.width - dialogWidth) / 2;
    const dialogY = this.scale.height - dialogHeight - 64;
    this.npcPanel.setPosition(dialogX, dialogY).setSize(dialogWidth, dialogHeight);
    this.npcName.setPosition(dialogX + 18, dialogY + 12);
    this.npcDialogue
      .setPosition(dialogX + 18, dialogY + 42)
      .setWordWrapWidth(dialogWidth - 36);
    this.npcPrompt.setPosition(
      dialogX + dialogWidth - 18,
      dialogY + dialogHeight - 12,
    );

    this.renderMinimap(true);
  }

  private refresh(): void {
    const stats = this.registry.get('playerStats') as PlayerStats | undefined;
    if (!stats) {
      return;
    }

    this.deathText.setVisible(stats.hp <= 0);

    this.refreshInventory();
    this.dodgeText.setAlpha(this.registry.get('dodgeReady') === 0 ? 0.35 : 1);
    const won = this.registry.get('runStatus') === 'won';
    if (won) {
      const coins = (this.registry.get('coins') as number | undefined) ?? 0;
      this.winText
        .setText(
          `¡Victoria!\nPiso superado · ${coins} monedas\n\nN · piso siguiente    R · reiniciar`,
        )
        .setVisible(true);
    } else {
      this.winText.setVisible(false);
    }
    this.hintText.setText(
      stats.hp > 0 && !won
        ? ((this.registry.get('hint') as string | undefined) ?? '')
        : '',
    );
    const toast = this.registry.get('toast') as
      | { text: string; until: number }
      | null
      | undefined;
    const toastVisible = !!toast && Date.now() < toast.until;
    this.toastText.setVisible(toastVisible);
    if (toastVisible) {
      this.toastText.setText(toast.text);
    }
    this.roomText.setText((this.registry.get('roomInfo') as string | undefined) ?? '');

    const npcDialog = this.registry.get('npcDialog') as
      | NpcDialogState
      | null
      | undefined;
    const npcDialogVisible = !!npcDialog;
    this.npcPanel.setVisible(npcDialogVisible);
    this.npcName.setVisible(npcDialogVisible);
    this.npcDialogue.setVisible(npcDialogVisible);
    this.npcPrompt.setVisible(npcDialogVisible);
    if (npcDialog) {
      this.npcName.setText(npcDialog.name);
      this.npcDialogue.setText(npcDialog.dialogue);
      this.npcPrompt.setColor(
        npcDialog.affordable ? '#9be7a0' : '#ff8a8a',
      );
      this.npcPrompt.setText(
        npcDialog.affordable
          ? `E · Contratar por ${npcDialog.cost} monedas    Esc · Cerrar`
          : `Faltan ${npcDialog.cost - npcDialog.coins} monedas    Esc · Cerrar`,
      );
    }

    const coins =
      (this.registry.get('coins') as number | undefined) ?? 0;
    this.coinText.setText(String(coins));

    const hpPerHeart = stats.maxHp / HEART_COUNT;
    this.hearts.forEach((heart, index) => {
      const fill = Phaser.Math.Clamp(
        stats.hp - index * hpPerHeart,
        0,
        hpPerHeart,
      );
      const state: HeartState =
        fill >= hpPerHeart ? 'full' : fill > 0 ? 'half' : 'empty';
      const key = `hud-heart-${state}`;
      if (heart.texture.key !== key) {
        heart.setTexture(key);
      }
    });

    const shieldCount = Phaser.Math.Clamp(
      Math.max(1, Math.ceil(stats.defense)),
      1,
      HEART_COUNT,
    );
    this.shields.forEach((shield, index) => {
      const visible = index < shieldCount;
      shield.setVisible(visible);
      if (!visible) {
        return;
      }

      const key =
        index < stats.defense ? 'hud-armor-full' : 'hud-armor-empty';
      if (shield.texture.key !== key) {
        shield.setTexture(key);
      }
    });

    this.renderMinimap();
  }

  private renderMinimap(force = false): void {
    const snapshot = this.registry.get('minimap') as
      | MinimapSnapshot
      | null
      | undefined;
    const width = this.scale.width;
    const key = snapshot
      ? `${snapshot.floor}:${snapshot.revision}:${width}x${this.scale.height}`
      : `none:${width}x${this.scale.height}`;
    if (!force && key === this.minimapKey) {
      return;
    }
    this.minimapKey = key;

    this.minimapGraphics.clear();
    if (!snapshot) {
      this.minimapGraphics.setVisible(false);
      this.roomText.setPosition(width - HUD_MARGIN, HUD_MARGIN);
      return;
    }

    const mapWidth =
      snapshot.columns * MINIMAP_CELL +
      (snapshot.columns - 1) * MINIMAP_GAP +
      MINIMAP_PADDING * 2;
    const mapHeight =
      snapshot.rows * MINIMAP_CELL +
      (snapshot.rows - 1) * MINIMAP_GAP +
      MINIMAP_PADDING * 2;
    const originX = width - HUD_MARGIN - mapWidth;
    const originY = HUD_MARGIN;
    const cellX = (x: number): number =>
      MINIMAP_PADDING + x * (MINIMAP_CELL + MINIMAP_GAP);
    const cellY = (y: number): number =>
      MINIMAP_PADDING + y * (MINIMAP_CELL + MINIMAP_GAP);

    this.minimapGraphics.setVisible(true).setPosition(originX, originY);
    this.minimapGraphics
      .fillStyle(0x0b0b12, 0.82)
      .fillRoundedRect(0, 0, mapWidth, mapHeight, 6);
    this.minimapGraphics
      .lineStyle(2, 0x4a4366, 0.9)
      .strokeRoundedRect(0, 0, mapWidth, mapHeight, 6);

    for (const link of snapshot.links) {
      this.minimapGraphics.lineStyle(4, 0x2a243a, 1);
      this.minimapGraphics.lineBetween(
        cellX(link.x1) + MINIMAP_CELL / 2,
        cellY(link.y1) + MINIMAP_CELL / 2,
        cellX(link.x2) + MINIMAP_CELL / 2,
        cellY(link.y2) + MINIMAP_CELL / 2,
      );
      this.minimapGraphics.lineStyle(2, 0x5c5478, 1);
      this.minimapGraphics.lineBetween(
        cellX(link.x1) + MINIMAP_CELL / 2,
        cellY(link.y1) + MINIMAP_CELL / 2,
        cellX(link.x2) + MINIMAP_CELL / 2,
        cellY(link.y2) + MINIMAP_CELL / 2,
      );
    }

    for (const room of snapshot.rooms) {
      const x = cellX(room.x);
      const y = cellY(room.y);
      this.minimapGraphics.fillStyle(
        MINIMAP_ROLE_COLORS[room.role],
        room.current ? 1 : 0.7,
      );
      this.minimapGraphics.fillRoundedRect(x, y, MINIMAP_CELL, MINIMAP_CELL, 3);
      this.minimapGraphics.lineStyle(
        room.current ? 2 : 1,
        room.current ? 0xffffff : 0x1c1828,
        1,
      );
      this.minimapGraphics.strokeRoundedRect(
        x,
        y,
        MINIMAP_CELL,
        MINIMAP_CELL,
        3,
      );
      if (room.cleared && !room.current) {
        this.minimapGraphics
          .fillStyle(0xffffff, 0.55)
          .fillCircle(
            x + MINIMAP_CELL / 2,
            y + MINIMAP_CELL / 2,
            1.5,
          );
      }
    }

    this.roomText.setPosition(
      width - HUD_MARGIN,
      originY + mapHeight + MINIMAP_ROOM_TEXT_GAP,
    );
  }

  private refreshInventory(): void {
    const inventory = this.registry.get('inventory') as
      | {
          weapon: { icon: string; name: string };
          relics: { icon: string; name: string; stacks: number }[];
          consumables: ({ icon: string; name: string } | null)[];
        }
      | undefined;
    const key =
      JSON.stringify(inventory ?? null) +
      `|${this.scale.width}x${this.scale.height}`;
    if (!inventory || key === this.inventoryKey) {
      return;
    }
    this.inventoryKey = key;
    for (const object of this.inventoryObjects) {
      object.destroy();
    }
    this.inventoryObjects = [];

    const size = 16 * 2;
    const gap = 6;
    const y = this.scale.height - HUD_MARGIN - size - 28;
    const textStyle = {
      fontFamily: 'monospace',
      fontSize: '12px',
      color: '#ffffff',
      stroke: '#000000',
      strokeThickness: 3,
    };
    const add = <T extends Phaser.GameObjects.GameObject>(object: T): T => {
      this.inventoryObjects.push(object);
      return object;
    };
    const slot = (
      x: number,
      icon: string | null,
      label: string,
      badge?: string,
    ) => {
      add(
        this.add
          .rectangle(x, y, size + 6, size + 6, 0x101026, 0.75)
          .setOrigin(0)
          .setStrokeStyle(1, 0x55558a),
      );
      if (icon) {
        add(
          this.add
            .image(x + 3 + size / 2, y + 3 + size / 2, icon)
            .setScale(2),
        );
      }
      if (badge) {
        add(
          this.add
            .text(x + size - 4, y + size - 8, badge, textStyle)
            .setOrigin(0),
        );
      }
      add(
        this.add.text(x + 2, y - 14, label, {
          ...textStyle,
          fontSize: '10px',
          strokeThickness: 2,
        }),
      );
    };

    const stride = size + 6 + gap;
    // Consumibles a la izquierda (teclas 1–4), arma y reliquias a la derecha.
    let x = HUD_MARGIN;
    inventory.consumables.forEach((item, index) => {
      slot(x, item?.icon ?? null, String(index + 1));
      x += stride;
    });
    x += gap * 2;
    slot(x, inventory.weapon.icon, 'arma');
    x += stride + gap;
    for (const relic of inventory.relics) {
      slot(
        x,
        relic.icon,
        '',
        relic.stacks > 1 ? `×${relic.stacks}` : undefined,
      );
      x += stride;
    }
  }
}
