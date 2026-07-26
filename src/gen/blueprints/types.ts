import type {
  DialogueAction,
  ItemInstance,
  Place,
  SettlementFeature,
  SettlementTier,
} from '../../world/types';
import type { Rng } from '../rng';

export type DialogueTopic = {
  key: string;
  label: string;
  response: string;
  action?: DialogueAction;
  minLore?: number;
};

export interface BlueprintContext {
  rng: Rng;
  townName: string;
  settlementId: string;
  tier: SettlementTier;
  features: SettlementFeature[];
  /** Inn common room, temple nave, house foyer, etc. */
  root: Place;
  items: Record<string, ItemInstance>;
  placesByFeature: Partial<Record<SettlementFeature, Place>>;
}

export interface BlueprintResult {
  id: string;
  rooms: Place[];
  gossip: string[];
  npcExtras?: { role: string; topics: DialogueTopic[] }[];
}

export interface Blueprint {
  id: string;
  weight: number;
  /** Extra features needed beyond the root building itself. */
  requires?: SettlementFeature[];
  /** Prefer for these tiers; if omitted, allowed on all. */
  tiers?: SettlementTier[];
  build: (ctx: BlueprintContext) => BlueprintResult;
}

export function stashKey(
  ctx: BlueprintContext,
  keyDefId: string,
  preferred: SettlementFeature[],
): Place {
  for (const feature of preferred) {
    const place = ctx.placesByFeature[feature];
    if (place && place.id !== ctx.root.id) return place;
  }
  return ctx.root;
}
