import { connect, emptyPlace, makeItem, pickWeighted, uid } from '../primitives';
import type { Place } from '../../world/types';
import type { Blueprint, BlueprintContext, BlueprintResult } from './types';

function room(ctx: BlueprintContext, shortName: string, description: string): Place {
  return emptyPlace(
    `${ctx.townName} house ${shortName}`,
    description,
    ctx.settlementId,
    ['residential'],
  );
}

const tidyFoyer: Blueprint = {
  id: 'tidy_foyer',
  weight: 3,
  tiers: ['hamlet', 'town', 'city'],
  build(ctx) {
    ctx.root.description = `A modest foyer in ${ctx.townName}'s residential lane. Cloaks hang; boots wait by the door.`;
    ctx.root.hiddenItemUids.push(
      makeItem(ctx.rng.pick(['travel_rations', 'widow_coin']), ctx.items).uid,
    );
    return {
      id: 'tidy_foyer',
      rooms: [],
      gossip: [
        `Someone keeps a tidy house off ${ctx.townName}'s square.`,
        `A blue kettle is always warm in ${ctx.townName}'s residential lane.`,
        `Neighbors leave mended clothes outside one tidy doorway after dark.`,
      ],
    };
  },
};

const lockedStoreroom: Blueprint = {
  id: 'house_storeroom',
  weight: 2,
  tiers: ['hamlet', 'town', 'city'],
  build(ctx) {
    const keyDefId = ctx.rng.pick(['brass_key', 'iron_key'] as const);
    const store = room(
      ctx,
      'storeroom',
      'A cramped storeroom of jars, rope, and a battered chest.',
    );
    connect(ctx.root, store, 'storeroom', 'foyer', { locked: true, keyDefId, lockOn: 'a' });
    store.containers.push({
      id: uid('chest'),
      name: 'household chest',
      locked: true,
      keyDefId,
      itemUids: [makeItem(ctx.rng.pick(['silver_amulet', 'healing_draught', 'bone_charm']), ctx.items).uid],
    });
    ctx.root.hiddenItemUids.push(makeItem(keyDefId, ctx.items).uid);
    ctx.root.description = `A narrow foyer opens onto a locked storeroom. Dust marks the floorboards.`;
    return {
      id: 'house_storeroom',
      rooms: [store],
      gossip: [
        `A house on the residential lane keeps its storeroom locked.`,
        `Jars clink behind the locked door when the house stands empty.`,
        `Someone offered good coin for the storeroom key and got the door shut in their face.`,
      ],
    };
  },
};

const bedroomLoft: Blueprint = {
  id: 'bedroom_loft',
  weight: 2,
  tiers: ['hamlet', 'town', 'city'],
  build(ctx) {
    const bed = room(ctx, 'bedroom', 'A small bedroom under the eaves. The mattress is thin; the chest is not.');
    connect(ctx.root, bed, 'bedroom', 'foyer');
    bed.containers.push({
      id: uid('chest'),
      name: 'under-bed chest',
      locked: true,
      pickDifficulty: 10,
      itemUids: [makeItem(ctx.rng.pick(['widow_coin', 'moonpearl', 'healing_draught']), ctx.items).uid],
    });
    ctx.root.description = `A lived-in foyer. Stairs creak toward a bedroom above.`;
    return {
      id: 'bedroom_loft',
      rooms: [bed],
      gossip: [
        `Light burns late in a bedroom overlooking ${ctx.townName}'s lane.`,
        `The upstairs tenant receives letters with no return mark.`,
        `Floorboards creak in the loft even when the household is away.`,
      ],
    };
  },
};

export const HOUSE_BLUEPRINTS: Blueprint[] = [tidyFoyer, lockedStoreroom, bedroomLoft];

export function rollHouseBlueprint(ctx: BlueprintContext): BlueprintResult {
  const pool = HOUSE_BLUEPRINTS.filter(
    (b) => !b.tiers || b.tiers.includes(ctx.tier),
  );
  return pickWeighted(ctx.rng, pool.length ? pool : [tidyFoyer]).build(ctx);
}
