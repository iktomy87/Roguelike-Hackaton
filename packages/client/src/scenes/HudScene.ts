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

type HeartState = 'empty' | 'half' | 'full';

export class HudScene extends Phaser.Scene {
  private hearts: Phaser.GameObjects.Image[] = [];
  private shields: Phaser.GameObjects.Image[] = [];

  constructor() {
    super('Hud');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('rgba(0,0,0,0)');
    this.cameras.main.transparent = true;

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
  }

  private refresh(): void {
    const stats = this.registry.get('playerStats') as PlayerStats | undefined;
    if (!stats) {
      return;
    }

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
