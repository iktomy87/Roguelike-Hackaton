import Phaser from 'phaser';
import { SFX } from '../audio';

type MenuAction = 'play' | 'controls';

interface MenuItemDefinition {
  action: MenuAction;
  label: string;
  iconFull: string;
  iconEmpty: string;
}

interface MenuItemView {
  action: MenuAction;
  icon: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Zone;
}

const MENU_ITEMS: readonly MenuItemDefinition[] = [
  {
    action: 'play',
    label: 'Jugar',
    iconFull: 'menu-heart-full',
    iconEmpty: 'menu-heart-empty',
  },
  {
    action: 'controls',
    label: 'Controles',
    iconFull: 'menu-armor-full',
    iconEmpty: 'menu-armor-empty',
  },
];

const ICON_SCALE = 3;
const ROW_HEIGHT = 64;
const PANEL_COLOR = 0x0b0b12;
const PANEL_BORDER = 0x4a4366;
const ACCENT = 0x6fa8ff;
const SELECTED_COLOR = '#ffffff';
const UNSELECTED_COLOR = '#77708f';
const HINT_COLOR = '#9a93b8';
const CONTROLS_LINES = [
  'Moverte        WASD / Flechas',
  'Atacar         Espacio / J',
  'Esquivar       Shift / K',
  'Interactuar    E',
  'Hablar         N (compañero)',
  'Cerrar diálogo Esc',
  'Reiniciar      R',
];

export class MenuScene extends Phaser.Scene {
  private background!: Phaser.GameObjects.Image;
  private dimmer!: Phaser.GameObjects.Rectangle;
  private title!: Phaser.GameObjects.Image;
  private panel!: Phaser.GameObjects.Rectangle;
  private items: MenuItemView[] = [];
  private cursor!: Phaser.GameObjects.Image;
  private cursorTween?: Phaser.Tweens.Tween;
  private hint!: Phaser.GameObjects.Text;
  private modalDimmer!: Phaser.GameObjects.Rectangle;
  private controlsPanel!: Phaser.GameObjects.Container;
  private controlsBackground!: Phaser.GameObjects.Rectangle;
  private controlsTitle!: Phaser.GameObjects.Text;
  private controlsText!: Phaser.GameObjects.Text;
  private controlsHint!: Phaser.GameObjects.Text;
  private selectedIndex = 0;
  private controlsOpen = false;
  private starting = false;

  constructor() {
    super('Menu');
  }

  create(): void {
    this.items = [];
    this.selectedIndex = 0;
    this.controlsOpen = false;
    this.starting = false;
    this.cameras.main.setBackgroundColor('#07070b');

    this.background = this.add.image(0, 0, 'menu-background').setDepth(0);
    this.dimmer = this.add
      .rectangle(0, 0, 1, 1, 0x07070b, 0.35)
      .setOrigin(0)
      .setDepth(1);
    this.title = this.add.image(0, 0, 'menu-title').setDepth(2);
    this.panel = this.add
      .rectangle(0, 0, 1, 1, PANEL_COLOR, 0.8)
      .setStrokeStyle(3, PANEL_BORDER, 0.95)
      .setDepth(3);

    for (const definition of MENU_ITEMS) {
      const icon = this.add
        .image(0, 0, definition.iconEmpty)
        .setScale(ICON_SCALE)
        .setDepth(4);
      const label = this.add
        .text(0, 0, definition.label, {
          fontFamily: 'monospace',
          fontSize: '28px',
          color: UNSELECTED_COLOR,
          stroke: '#000000',
          strokeThickness: 4,
        })
        .setOrigin(0, 0.5)
        .setDepth(4);
      const hit = this.add
        .zone(0, 0, 1, 1)
        .setOrigin(0, 0.5)
        .setDepth(5)
        .setInteractive({ useHandCursor: true });
      const index = this.items.length;

      hit.on('pointerover', () => {
        if (!this.controlsOpen) {
          this.select(index);
        }
      });
      hit.on('pointerdown', () => {
        if (!this.controlsOpen) {
          this.select(index);
          this.activate();
        }
      });

      this.items.push({ action: definition.action, icon, label, hit });
    }

    this.cursor = this.add
      .image(0, 0, 'menu-drop-full')
      .setScale(ICON_SCALE)
      .setDepth(5);
    this.tweens.add({
      targets: this.cursor,
      scale: ICON_SCALE + 0.45,
      yoyo: true,
      repeat: -1,
      duration: 700,
      ease: 'Sine.easeInOut',
    });

    this.hint = this.add
      .text(0, 0, '↑ ↓ · Elegir     Enter · Confirmar', {
        fontFamily: 'monospace',
        fontSize: '15px',
        color: HINT_COLOR,
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(4);

    this.modalDimmer = this.add
      .rectangle(0, 0, 1, 1, 0x000000, 0.58)
      .setOrigin(0)
      .setDepth(8)
      .setVisible(false);

    this.createControlsPanel();

    this.layout();
    this.select(0, true);

    this.scale.on('resize', this.layout, this);
    this.input.keyboard?.on('keydown', this.handleKey, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', this.layout, this);
      this.input.keyboard?.off('keydown', this.handleKey, this);
    });
  }

  private createControlsPanel(): void {
    this.controlsBackground = this.add
      .rectangle(0, 0, 1, 1, PANEL_COLOR, 0.98)
      .setStrokeStyle(3, ACCENT, 1);
    this.controlsTitle = this.add
      .text(0, 0, 'Controles', {
        fontFamily: 'monospace',
        fontSize: '28px',
        color: '#8fc1ff',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    this.controlsText = this.add
      .text(0, 0, CONTROLS_LINES.join('\n'), {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#e7ddff',
        lineSpacing: 8,
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0);
    this.controlsHint = this.add
      .text(0, 0, 'Esc · Volver', {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: '#9be7a0',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.controlsHint.on('pointerdown', () => this.closeControls());

    this.controlsPanel = this.add
      .container(0, 0, [
        this.controlsBackground,
        this.controlsTitle,
        this.controlsText,
        this.controlsHint,
      ])
      .setDepth(9)
      .setVisible(false);
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;

    const backgroundScale = Math.max(
      width / this.background.width,
      height / this.background.height,
    );
    this.background
      .setPosition(width / 2, height / 2)
      .setScale(backgroundScale);
    this.dimmer.setSize(width, height);

    const titleScale = Math.min(
      (width * 0.72) / this.title.width,
      (height * 0.24) / this.title.height,
    );
    this.title
      .setPosition(width / 2, height * 0.22)
      .setScale(titleScale);

    const panelWidth = Math.min(460, width - 32);
    const panelHeight = this.items.length * ROW_HEIGHT + 48;
    const menuCenterY = height * 0.58;
    const firstY = menuCenterY - ((this.items.length - 1) * ROW_HEIGHT) / 2;
    const iconX = width / 2 - panelWidth / 2 + 64;
    const labelX = iconX + 38;
    const hitX = width / 2 - panelWidth / 2 + 16;
    const hitWidth = panelWidth - 32;
    const labelSize = width < 520 ? 24 : 28;

    this.panel
      .setPosition(width / 2, menuCenterY)
      .setSize(panelWidth, panelHeight);

    this.items.forEach((item, index) => {
      const y = firstY + index * ROW_HEIGHT;
      item.icon.setPosition(iconX, y);
      item.label.setPosition(labelX, y).setFontSize(labelSize);
      item.hit.setPosition(hitX, y).setSize(hitWidth, ROW_HEIGHT);
    });

    this.cursor.setPosition(
      iconX - 46,
      firstY + this.selectedIndex * ROW_HEIGHT,
    );
    this.hint
      .setPosition(width / 2, height - 36)
      .setFontSize(width < 520 ? 13 : 15);

    this.layoutControls(width, height);
  }

  private layoutControls(width: number, height: number): void {
    this.modalDimmer.setSize(width, height);

    const panelWidth = Math.min(560, width - 32);
    const panelHeight = Math.min(360, height - 32);
    this.controlsBackground.setSize(panelWidth, panelHeight);
    this.controlsTitle.setPosition(0, -panelHeight / 2 + 30);
    this.controlsText
      .setPosition(-panelWidth / 2 + 28, -panelHeight / 2 + 72)
      .setWordWrapWidth(panelWidth - 56);
    this.controlsHint.setPosition(0, panelHeight / 2 - 26);
    this.controlsPanel.setPosition(width / 2, height / 2);
  }

  private handleKey(event: KeyboardEvent): void {
    if (this.controlsOpen) {
      if (
        event.code === 'Escape' ||
        event.code === 'Enter' ||
        event.code === 'Space'
      ) {
        event.preventDefault();
        this.closeControls();
      }
      return;
    }

    switch (event.code) {
      case 'ArrowUp':
      case 'KeyW':
        event.preventDefault();
        this.moveSelection(-1);
        break;
      case 'ArrowDown':
      case 'KeyS':
        event.preventDefault();
        this.moveSelection(1);
        break;
      case 'Enter':
      case 'Space':
        event.preventDefault();
        this.activate();
        break;
      default:
        break;
    }
  }

  private moveSelection(delta: number): void {
    if (this.items.length === 0) {
      return;
    }
    const next =
      (this.selectedIndex + delta + this.items.length) % this.items.length;
    this.select(next);
  }

  private select(index: number, immediate = false): void {
    this.selectedIndex = index;
    this.items.forEach((item, itemIndex) => {
      const selected = itemIndex === index;
      const definition = MENU_ITEMS[itemIndex]!;
      item.icon.setTexture(selected ? definition.iconFull : definition.iconEmpty);
      item.icon.setAlpha(selected ? 1 : 0.72);
      item.label.setColor(selected ? SELECTED_COLOR : UNSELECTED_COLOR);
      item.label.setAlpha(selected ? 1 : 0.78);
    });

    const targetY = this.items[index]?.icon.y ?? this.cursor.y;
    this.cursorTween?.stop();
    if (immediate) {
      this.cursor.setY(targetY);
      return;
    }
    this.cursorTween = this.tweens.add({
      targets: this.cursor,
      y: targetY,
      duration: 120,
      ease: 'Sine.easeOut',
    });
  }

  private activate(): void {
    if (this.starting || this.controlsOpen) {
      return;
    }
    const item = this.items[this.selectedIndex];
    if (!item) {
      return;
    }

    this.sound.play(SFX.itemEquip.key, { volume: SFX.itemEquip.volume });

    if (item.action === 'play') {
      this.starting = true;
      this.scene.start('Dungeon');
      return;
    }

    this.openControls();
  }

  private openControls(): void {
    this.controlsOpen = true;
    this.modalDimmer.setVisible(true);
    this.controlsPanel.setVisible(true);
  }

  private closeControls(): void {
    this.controlsOpen = false;
    this.modalDimmer.setVisible(false);
    this.controlsPanel.setVisible(false);
  }
}
