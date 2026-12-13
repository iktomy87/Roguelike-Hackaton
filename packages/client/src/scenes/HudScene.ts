import Phaser from 'phaser';
import type { PlayerStats } from '@roguelike/engine';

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

  constructor() {
    super('Hud');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('rgba(0,0,0,0)');
    this.cameras.main.transparent = true;
    this.hearts = [];
    this.shields = [];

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
  }

  private refresh(): void {
    const stats = this.registry.get('playerStats') as PlayerStats | undefined;
    if (!stats) {
      return;
    }

    this.deathText.setVisible(stats.hp <= 0);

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
  }
}
