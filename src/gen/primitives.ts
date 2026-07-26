import type { Exit, ItemInstance, Place } from '../world/types';
import type { Rng } from './rng';

let uidCounter = 0;

export function resetUid(): void {
  uidCounter = 0;
}

export function uid(prefix: string): string {
  uidCounter += 1;
  return `${prefix}_${uidCounter}`;
}

export function makeItem(defId: string, items: Record<string, ItemInstance>): ItemInstance {
  const inst: ItemInstance = { uid: uid('item'), defId };
  items[inst.uid] = inst;
  return inst;
}

export function emptyPlace(
  name: string,
  description: string,
  settlementId: string | null,
  tags: Place['tags'],
  extras: Partial<Place> = {},
): Place {
  return {
    id: uid('place'),
    name,
    description,
    settlementId,
    tags,
    exits: {},
    npcIds: [],
    itemUids: [],
    hiddenItemUids: [],
    containers: [],
    ...extras,
  };
}

export type ConnectOpts = {
  locked?: boolean;
  keyDefId?: string;
  pickDifficulty?: number;
  lockOn?: 'a' | 'b' | 'both';
};

export function connect(
  a: Place,
  b: Place,
  labelA: string,
  labelB: string,
  opts?: ConnectOpts,
): void {
  const lockOn = opts?.lockOn ?? 'a';
  const exitA: Exit = { placeId: b.id };
  const exitB: Exit = { placeId: a.id };
  if (opts?.locked) {
    if (lockOn === 'a' || lockOn === 'both') {
      exitA.locked = true;
      exitA.keyDefId = opts.keyDefId;
      if (opts.pickDifficulty != null) exitA.pickDifficulty = opts.pickDifficulty;
    }
    if (lockOn === 'b' || lockOn === 'both') {
      exitB.locked = true;
      exitB.keyDefId = opts.keyDefId;
      if (opts.pickDifficulty != null) exitB.pickDifficulty = opts.pickDifficulty;
    }
  }
  a.exits[labelA] = exitA;
  b.exits[labelB] = exitB;
}

export function softConnect(from: Place, to: Place, label: string, opts?: Partial<Exit>): void {
  from.exits[label] = { placeId: to.id, ...opts };
}

export function pickWeighted<T extends { weight: number }>(rng: Rng, entries: readonly T[]): T {
  const total = entries.reduce((sum, e) => sum + e.weight, 0);
  let roll = rng.next() * total;
  for (const entry of entries) {
    roll -= entry.weight;
    if (roll < 0) return entry;
  }
  return entries[entries.length - 1]!;
}
