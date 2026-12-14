import type { FriendlyNpcKind } from '@roguelike/engine';

export interface NpcDefinition {
  name: string;
  dialogue: string;
  cost: number;
  texture: string;
  idleAnimation: string;
  walkAnimation: string;
  scale: number;
  originY: number;
  body: {
    width: number;
    height: number;
    offsetX: number;
    offsetY: number;
  };
}

export interface HiredCompanion {
  key: string;
  kind: FriendlyNpcKind;
}

export interface NpcDialogState {
  name: string;
  dialogue: string;
  cost: number;
  coins: number;
  affordable: boolean;
}

export const NPC_DEFINITIONS: Readonly<
  Record<FriendlyNpcKind, NpcDefinition>
> = {
  soldier: {
    name: 'Soldier',
    dialogue:
      'He sobrevivido a tres incursiones. Paga y te cubro la espalda.',
    cost: 5,
    texture: 'npc-soldier',
    idleAnimation: 'npc-soldier-idle',
    walkAnimation: 'npc-soldier-walk',
    scale: 1.1,
    originY: 0.6,
    body: { width: 21, height: 20, offsetX: 34, offsetY: 38 },
  },
  'friendly-slime': {
    name: 'Friendly Slime',
    dialogue:
      '¡Blub! No soy como los otros slimes. Págame y te sigo a donde vayas.',
    cost: 5,
    texture: 'npc-friendly-slime',
    idleAnimation: 'npc-friendly-slime-idle',
    walkAnimation: 'npc-friendly-slime-walk',
    scale: 1,
    originY: 0.6,
    body: { width: 17, height: 13, offsetX: 39, offsetY: 44 },
  },
};

export function npcDefinition(kind: FriendlyNpcKind): NpcDefinition {
  return NPC_DEFINITIONS[kind];
}
