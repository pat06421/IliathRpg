import { pickWeighted } from '../primitives';
import type { Rng } from '../rng';

export type SlotRole =
  | 'entrance'
  | 'hub'
  | 'side'
  | 'path'
  | 'stairs'
  | 'approach'
  | 'boss'
  | 'pocket';

export interface LayoutSlot {
  id: string;
  role: SlotRole;
  floor: number;
  /** Eligible for room modules (trap/cache/etc). */
  modular?: boolean;
  /** Prefer key stashes here (reachable early). */
  keyPrefer?: boolean;
}

export interface LayoutEdge {
  from: string;
  to: string;
  labelFrom: string;
  labelTo: string;
  soft?: boolean;
  /** Lock the from→to direction; key must be elsewhere. */
  lockFrom?: boolean;
}

export interface DungeonLayout {
  id: string;
  weight: number;
  slots: LayoutSlot[];
  edges: LayoutEdge[];
  lockTargets: string[];
  keySources: string[];
}

export const DUNGEON_LAYOUTS: DungeonLayout[] = [
  {
    id: 'hub_spoke',
    weight: 3,
    slots: [
      { id: 'entrance', role: 'entrance', floor: 1 },
      { id: 'hub', role: 'hub', floor: 1, modular: true, keyPrefer: true },
      { id: 'sideA', role: 'side', floor: 1, modular: true, keyPrefer: true },
      { id: 'sideB', role: 'side', floor: 1, modular: true },
      { id: 'path', role: 'path', floor: 1, modular: true },
      { id: 'stairs', role: 'stairs', floor: 1 },
      { id: 'floor2', role: 'path', floor: 2, modular: true },
      { id: 'approach', role: 'approach', floor: 2, modular: true, keyPrefer: true },
      { id: 'boss', role: 'boss', floor: 2 },
    ],
    edges: [
      { from: 'entrance', to: 'hub', labelFrom: 'descend', labelTo: 'entrance', soft: true },
      { from: 'hub', to: 'sideA', labelFrom: 'sideA', labelTo: 'hub' },
      { from: 'hub', to: 'sideB', labelFrom: 'sideB', labelTo: 'hub', lockFrom: true },
      { from: 'hub', to: 'path', labelFrom: 'path', labelTo: 'hub' },
      { from: 'path', to: 'stairs', labelFrom: 'stairs', labelTo: 'path' },
      { from: 'stairs', to: 'floor2', labelFrom: 'descend', labelTo: 'ascend', soft: true },
      { from: 'floor2', to: 'approach', labelFrom: 'approach', labelTo: 'hall' },
      { from: 'approach', to: 'boss', labelFrom: 'boss', labelTo: 'approach', lockFrom: true },
    ],
    lockTargets: ['sideB', 'boss'],
    keySources: ['sideA', 'hub', 'approach'],
  },
  {
    id: 'fork_depths',
    weight: 2,
    slots: [
      { id: 'entrance', role: 'entrance', floor: 1 },
      { id: 'left', role: 'side', floor: 1, modular: true, keyPrefer: true },
      { id: 'right', role: 'side', floor: 1, modular: true },
      { id: 'merge', role: 'path', floor: 1, modular: true },
      { id: 'stairs', role: 'stairs', floor: 1 },
      { id: 'approach', role: 'approach', floor: 2, modular: true },
      { id: 'boss', role: 'boss', floor: 2 },
    ],
    edges: [
      { from: 'entrance', to: 'left', labelFrom: 'left', labelTo: 'entrance' },
      { from: 'entrance', to: 'right', labelFrom: 'right', labelTo: 'entrance', lockFrom: true },
      { from: 'left', to: 'merge', labelFrom: 'merge', labelTo: 'left' },
      { from: 'right', to: 'merge', labelFrom: 'merge', labelTo: 'right' },
      { from: 'merge', to: 'stairs', labelFrom: 'stairs', labelTo: 'merge' },
      { from: 'stairs', to: 'approach', labelFrom: 'descend', labelTo: 'ascend', soft: true },
      { from: 'approach', to: 'boss', labelFrom: 'boss', labelTo: 'approach' },
    ],
    lockTargets: ['right'],
    keySources: ['left'],
  },
  {
    id: 'loop_galleries',
    weight: 2,
    slots: [
      { id: 'entrance', role: 'entrance', floor: 1 },
      { id: 'hub', role: 'hub', floor: 1, modular: true, keyPrefer: true },
      { id: 'galleryA', role: 'path', floor: 1, modular: true, keyPrefer: true },
      { id: 'galleryB', role: 'path', floor: 1, modular: true },
      { id: 'stairs', role: 'stairs', floor: 1 },
      { id: 'spur', role: 'approach', floor: 2, modular: true },
      { id: 'boss', role: 'boss', floor: 2 },
    ],
    edges: [
      { from: 'entrance', to: 'hub', labelFrom: 'descend', labelTo: 'entrance', soft: true },
      { from: 'hub', to: 'galleryA', labelFrom: 'galleryA', labelTo: 'hub' },
      { from: 'galleryA', to: 'galleryB', labelFrom: 'galleryB', labelTo: 'galleryA' },
      { from: 'galleryB', to: 'hub', labelFrom: 'hub', labelTo: 'galleryB' },
      { from: 'hub', to: 'stairs', labelFrom: 'stairs', labelTo: 'hub' },
      { from: 'stairs', to: 'spur', labelFrom: 'descend', labelTo: 'ascend', soft: true },
      { from: 'spur', to: 'boss', labelFrom: 'boss', labelTo: 'spur', lockFrom: true },
    ],
    lockTargets: ['boss'],
    keySources: ['galleryA', 'galleryB', 'hub'],
  },
  {
    id: 'descent_shaft',
    weight: 2,
    slots: [
      { id: 'entrance', role: 'entrance', floor: 1 },
      { id: 'shaft1', role: 'path', floor: 1, modular: true, keyPrefer: true },
      { id: 'pocket', role: 'pocket', floor: 1, modular: true, keyPrefer: true },
      { id: 'shaft2', role: 'path', floor: 1, modular: true },
      { id: 'stairs', role: 'stairs', floor: 1 },
      { id: 'approach', role: 'approach', floor: 2, modular: true },
      { id: 'boss', role: 'boss', floor: 2 },
    ],
    edges: [
      { from: 'entrance', to: 'shaft1', labelFrom: 'descend', labelTo: 'entrance', soft: true },
      { from: 'shaft1', to: 'pocket', labelFrom: 'pocket', labelTo: 'shaft1' },
      { from: 'shaft1', to: 'shaft2', labelFrom: 'shaft2', labelTo: 'shaft1' },
      { from: 'shaft2', to: 'stairs', labelFrom: 'stairs', labelTo: 'shaft2' },
      { from: 'stairs', to: 'approach', labelFrom: 'descend', labelTo: 'ascend', soft: true },
      { from: 'approach', to: 'boss', labelFrom: 'boss', labelTo: 'approach', lockFrom: true },
    ],
    lockTargets: ['boss'],
    keySources: ['pocket', 'shaft1'],
  },
];

export function pickLayout(rng: Rng): DungeonLayout {
  return pickWeighted(rng, DUNGEON_LAYOUTS);
}
