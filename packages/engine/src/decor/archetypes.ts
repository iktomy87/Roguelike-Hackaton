import type { ArchetypeDefinition } from './types';

export const ARCHETYPES: readonly ArchetypeDefinition[] = [
  {
    id: 'arena-cover',
    name: 'Arena con cobertura',
    roles: ['combat'],
    shapes: ['rect', 'cross', 'octagon'],
    floorIds: ['floor-slate', 'floor-steel'],
    wallIds: ['wall-stone'],
    focalIds: ['statue'],
    focalPlacement: 'center',
    structure: [
      { ids: ['pillar-stone', 'pillar-blue'], count: 2, required: true, placement: 'free' },
    ],
    props: [
      { ids: ['crate', 'barrel'], count: 4, required: true },
      { ids: ['crate', 'barrel', 'urn'], count: 6, required: false },
    ],
    lightIds: ['torch', 'orb-red'],
    lightRange: [2, 4],
    density: 0.14,
    symmetry: 'both',
    enemyRange: [2, 4],
  },
  {
    id: 'library',
    name: 'Biblioteca',
    roles: ['npc', 'combat', 'shop'],
    shapes: ['rect', 'L'],
    floorIds: ['floor-wood'],
    wallIds: ['wall-blue'],
    focalIds: ['table'],
    focalPlacement: 'center',
    structure: [
      { ids: ['bookshelf'], count: 3, required: true, placement: 'wall_adjacent' },
      { ids: ['table'], count: 1, required: true, placement: 'center' },
    ],
    props: [
      { ids: ['bench', 'table'], count: 3, required: false },
      { ids: ['chain'], count: 2, required: false },
    ],
    lightIds: ['orb-blue-rose'],
    lightRange: [2, 3],
    density: 0.18,
    symmetry: 'horizontal',
    enemyRange: [0, 2],
  },
  {
    id: 'sanctuary',
    name: 'Santuario',
    roles: ['start', 'npc', 'shop'],
    shapes: ['rect', 'octagon'],
    floorIds: ['floor-violet', 'floor-rose'],
    wallIds: ['wall-blue', 'wall-stone'],
    focalIds: ['altar'],
    focalPlacement: 'center',
    structure: [
      { ids: ['pillar-stone', 'pillar-blue'], count: 2, required: true, placement: 'free' },
    ],
    props: [
      { ids: ['orb-green', 'orb-blue', 'orb-green-violet', 'orb-blue-violet'], count: 2, required: true, placement: 'wall_adjacent' },
      { ids: ['rug-brown', 'rug-hide'], count: 1, required: false },
      { ids: ['chain'], count: 2, required: false },
    ],
    lightIds: ['orb-blue', 'orb-blue-violet', 'orb-green'],
    lightRange: [2, 4],
    density: 0.16,
    symmetry: 'both',
    enemyRange: [0, 0],
  },
  {
    id: 'crypt',
    name: 'Cripta',
    roles: ['combat', 'boss'],
    shapes: ['rect', 'cross'],
    floorIds: ['floor-rose', 'floor-violet'],
    wallIds: ['wall-crypt'],
    focalIds: ['tomb'],
    focalPlacement: 'wall_adjacent',
    structure: [
      { ids: ['pillar-shadow', 'pillar-stone'], count: 2, required: true, placement: 'free' },
    ],
    props: [
      { ids: ['tomb'], count: 2, required: true, placement: 'wall_adjacent' },
      { ids: ['urn', 'sack'], count: 2, required: false },
      { ids: ['rune'], count: 3, required: false },
    ],
    lightIds: ['orb-blue-rose'],
    lightRange: [1, 3],
    density: 0.2,
    symmetry: 'vertical',
    enemyRange: [1, 3],
  },
  {
    id: 'warehouse',
    name: 'Almacén',
    roles: ['shop', 'treasure'],
    shapes: ['rect', 'L'],
    floorIds: ['floor-wood', 'floor-brown'],
    wallIds: ['wall-stone'],
    focalIds: ['crate'],
    focalPlacement: 'center',
    structure: [
      { ids: ['crate', 'crate-stack', 'barrel-stack', 'crate-barrel-stack'], count: 4, required: true, placement: 'free' },
    ],
    props: [
      { ids: ['barrel', 'crate', 'urn'], count: 4, required: false },
      { ids: ['sack'], count: 2, required: false },
    ],
    lightIds: ['torch'],
    lightRange: [1, 2],
    density: 0.24,
    symmetry: 'none',
    enemyRange: [0, 2],
  },
  {
    id: 'boss-arena',
    name: 'Arena de jefe',
    roles: ['boss'],
    shapes: ['octagon', 'cross', 'rect'],
    floorIds: ['floor-azure', 'floor-steel'],
    wallIds: ['wall-stone'],
    focalIds: ['statue', 'altar'],
    focalPlacement: 'center',
    structure: [
      { ids: ['pillar-stone'], count: 2, required: true, placement: 'free' },
      { ids: ['orb-red'], count: 2, required: true, placement: 'wall_adjacent' },
    ],
    props: [
      { ids: ['weapon-rack'], count: 2, required: false },
      { ids: ['rug-hide', 'rug-brown'], count: 1, required: false },
    ],
    lightIds: ['orb-red', 'torch'],
    lightRange: [2, 4],
    density: 0.12,
    symmetry: 'both',
    enemyRange: [1, 1],
  },
  {
    id: 'guarded-treasure',
    name: 'Tesoro vigilado',
    roles: ['treasure'],
    shapes: ['rect', 'L', 'octagon'],
    floorIds: ['floor-wood', 'floor-violet'],
    wallIds: ['wall-blue'],
    focalIds: ['chest'],
    focalPlacement: 'center',
    structure: [
      { ids: ['pillar-blue', 'pillar-stone'], count: 2, required: true, placement: 'free' },
    ],
    props: [
      { ids: ['crate', 'barrel'], count: 2, required: true },
      { ids: ['rug-brown', 'rug-hide'], count: 1, required: false },
      { ids: ['urn'], count: 2, required: false },
    ],
    lightIds: ['torch', 'orb-blue-rose'],
    lightRange: [2, 3],
    density: 0.16,
    symmetry: 'horizontal',
    enemyRange: [2, 3],
  },
  {
    id: 'trap-hall',
    name: 'Sala de trampas',
    roles: ['combat', 'exit'],
    shapes: ['cross', 'L', 'rect'],
    floorIds: ['floor-slate', 'floor-steel'],
    wallIds: ['wall-stone'],
    focalIds: ['statue'],
    focalPlacement: 'center',
    structure: [],
    props: [
      { ids: ['trap-spikes'], count: 3, required: true, placement: 'free' },
      { ids: ['trap-vent'], count: 2, required: true, placement: 'free' },
      { ids: ['rune'], count: 2, required: false },
    ],
    lightIds: ['torch'],
    lightRange: [1, 2],
    density: 0.18,
    symmetry: 'none',
    enemyRange: [2, 3],
  },
];

export function archetypeById(id: string): ArchetypeDefinition {
  const archetype = ARCHETYPES.find((candidate) => candidate.id === id);
  if (!archetype) {
    throw new Error(`Arquetipo desconocido: ${id}`);
  }
  return archetype;
}

export function archetypesForRole(role: string): ArchetypeDefinition[] {
  return ARCHETYPES.filter((archetype) =>
    archetype.roles.includes(role as ArchetypeDefinition['roles'][number]),
  );
}
