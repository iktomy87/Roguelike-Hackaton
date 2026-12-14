import Phaser from 'phaser';

export const TILE_SIZE = 16;

/** Clave del spritesheet de 16x16 con todo el tileset del dungeon. */
export const DUNGEON_TEXTURE = 'dungeon';

/** Clave del spritesheet de cofres de `sprites/objects/chest_01.png`. */
export const CHEST_OBJECT_TEXTURE = 'chest-object';

/** Color del vacío del tileset (frame 196), para el fondo fuera de la sala. */
export const VOID_COLOR = '#0f0f26';

/**
 * Texturas auxiliares generadas por código: colisionadores invisibles, brillo
 * de las luces y marcadores provisorios para jefe, salida, NPC y tienda.
 * Todo lo que es tile sale del atlas.
 */
export function createTileTextures(scene: Phaser.Scene): void {
  scene.textures.createCanvas('blocker', TILE_SIZE, TILE_SIZE);

  const light = scene.textures.createCanvas('light', 256, 256);
  if (light) {
    const context = light.getContext();
    const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.35, 'rgba(255,255,255,0.92)');
    gradient.addColorStop(0.65, 'rgba(255,255,255,0.45)');
    gradient.addColorStop(0.88, 'rgba(255,255,255,0.1)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 256);
    light.refresh();
  }

  const fallback = scene.textures.createCanvas('item-fallback', TILE_SIZE, TILE_SIZE);
  if (fallback) {
    const context = fallback.getContext();
    context.fillStyle = '#6b4aa8';
    context.fillRect(2, 2, 12, 12);
    context.fillStyle = '#f4e6ff';
    context.fillRect(7, 5, 2, 4);
    context.fillRect(7, 10, 2, 2);
    fallback.refresh();
  }

  const glow = scene.textures.createCanvas('glow', 64, 64);
  if (glow) {
    const context = glow.getContext();
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255,255,255,0.9)');
    gradient.addColorStop(0.4, 'rgba(255,255,255,0.35)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    glow.refresh();
  }

  const graphics = scene.add.graphics();

  graphics.fillStyle(0x120a16, 0.5);
  graphics.fillEllipse(12, 21, 18, 5);
  graphics.fillStyle(0x521e32, 1);
  graphics.fillEllipse(12, 13, 16, 16);
  graphics.fillStyle(0x8b2c4f, 1);
  graphics.fillEllipse(12, 12, 12, 13);
  graphics.fillStyle(0xc44b6f, 1);
  graphics.fillRect(5, 3, 3, 7);
  graphics.fillRect(16, 3, 3, 7);
  graphics.fillStyle(0xe4d7ff, 1);
  graphics.fillRect(7, 10, 3, 3);
  graphics.fillRect(14, 10, 3, 3);
  graphics.fillStyle(0x2a0b17, 1);
  graphics.fillRect(8, 11, 1, 1);
  graphics.fillRect(15, 11, 1, 1);
  graphics.fillRect(9, 18, 6, 2);
  graphics.fillStyle(0xffffff, 1);
  graphics.fillRect(10, 18, 1, 1);
  graphics.fillRect(13, 18, 1, 1);
  graphics.generateTexture('boss', 24, 24);
  graphics.clear();

  // Portal de salida al siguiente piso.
  graphics.fillStyle(0x1b1230, 1);
  graphics.fillEllipse(8, 8, 15, 15);
  graphics.fillStyle(0x6b4bd6, 1);
  graphics.fillEllipse(8, 8, 11, 11);
  graphics.fillStyle(0xb69cff, 1);
  graphics.fillEllipse(8, 8, 6, 6);
  graphics.fillStyle(0xffffff, 1);
  graphics.fillRect(7, 7, 2, 2);
  graphics.generateTexture('exit', TILE_SIZE, TILE_SIZE);
  graphics.clear();

  // Marcador provisorio de NPC.
  graphics.fillStyle(0x120a16, 0.45);
  graphics.fillEllipse(8, 14, 10, 3);
  graphics.fillStyle(0x2e86a8, 1);
  graphics.fillRect(4, 7, 8, 7);
  graphics.fillStyle(0xf0c9a0, 1);
  graphics.fillRect(5, 2, 6, 5);
  graphics.fillStyle(0x1b1230, 1);
  graphics.fillRect(6, 4, 1, 1);
  graphics.fillRect(9, 4, 1, 1);
  graphics.generateTexture('npc', TILE_SIZE, TILE_SIZE);
  graphics.clear();

  // Marcador provisorio de tienda.
  graphics.fillStyle(0x120a16, 0.45);
  graphics.fillEllipse(8, 14, 10, 3);
  graphics.fillStyle(0x8a5a2b, 1);
  graphics.fillRect(3, 5, 10, 9);
  graphics.fillStyle(0xe3bd58, 1);
  graphics.fillRect(5, 7, 6, 5);
  graphics.fillStyle(0xfff1b8, 1);
  graphics.fillRect(7, 8, 2, 3);
  graphics.generateTexture('shop', TILE_SIZE, TILE_SIZE);

  graphics.destroy();
}
