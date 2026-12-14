export const MUSIC_COMMON_KEY = 'music-common';
export const MUSIC_BOSS_KEY = 'music-boss';
export const MUSIC_COMMON_VOLUME = 0.35;
export const MUSIC_BOSS_VOLUME = 0.45;

export const SFX = {
  coin: { key: 'sfx-coin', volume: 0.45 },
  skeletonDeath: { key: 'sfx-crunch-quick', volume: 0.4 },
  heartCollect: { key: 'sfx-heart-collect', volume: 0.45 },
  hurt: { key: 'sfx-hurt', volume: 0.5 },
  itemEquip: { key: 'sfx-item-equip', volume: 0.45 },
  lose: { key: 'sfx-lose', volume: 0.55 },
  swipe: { key: 'sfx-swipe', volume: 0.35 },
} as const;
