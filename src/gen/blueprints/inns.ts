import { connect, emptyPlace, makeItem, pickWeighted, uid } from '../primitives';
import type { Place } from '../../world/types';
import type { Blueprint, BlueprintContext, BlueprintResult } from './types';
import { stashKey } from './types';

const SIGN_PREFIXES = ['Wandering', 'Silver', 'Crooked', 'Lucky', 'Broken', 'Gilded', 'Weary', 'Hidden'];
const SIGN_SUFFIXES = ['Mug', 'Stag', 'Lantern', 'Crown', 'Goose', 'Anvil', 'Hearth', 'Fox'];

function signName(ctx: BlueprintContext): string {
  return `The ${ctx.rng.pick(SIGN_PREFIXES)} ${ctx.rng.pick(SIGN_SUFFIXES)}`;
}

function room(ctx: BlueprintContext, shortName: string, description: string): Place {
  return emptyPlace(`${ctx.townName} inn ${shortName}`, description, ctx.settlementId, ['inn']);
}

function result(
  id: string,
  gossip: string[],
  rooms: Place[],
  topics: BlueprintResult['npcExtras'],
): BlueprintResult {
  return { id, rooms, gossip, npcExtras: topics };
}

const quietHouse: Blueprint = {
  id: 'quiet_house',
  weight: 3,
  build(ctx) {
    const sign = signName(ctx);
    ctx.root.description = `A tidy common room at ${sign}. Honest folk nurse quiet drinks; nothing looks out of place.`;
    ctx.root.hiddenItemUids.push(
      makeItem(ctx.rng.pick(['travel_rations', 'widow_coin']), ctx.items).uid,
    );
    return result(
      'quiet_house',
      [
        `${sign} keeps a clean house — and cleaner secrets, if any.`,
        `The stew at ${sign} is plain, hot, and never quite runs out.`,
        `Travelers sleep soundly at ${sign}, though nobody remembers their dreams.`,
      ],
      [],
      [
        {
          role: 'innkeeper',
          topics: [
            {
              key: 'rooms',
              label: 'Ask about the rooms',
              response: `"Beds are plain, stew is hot, and I sleep sound. That's all there is to it."`,
            },
          ],
        },
      ],
    );
  },
};

const barredBackroom: Blueprint = {
  id: 'barred_backroom',
  weight: 3,
  tiers: ['town', 'city'],
  build(ctx) {
    const sign = signName(ctx);
    const keyDefId = ctx.rng.pick(['brass_key', 'iron_key'] as const);
    const backroom = room(
      ctx,
      'backroom',
      'A cramped backroom smelling of ink and dust. The door can be barred from within.',
    );
    connect(ctx.root, backroom, 'backroom', 'inn', { locked: true, keyDefId, lockOn: 'a' });
    backroom.containers.push({
      id: uid('chest'),
      name: 'inn strongbox',
      locked: true,
      keyDefId,
      itemUids: [
        makeItem(ctx.rng.pick(['healing_draught', 'silver_amulet', 'widow_coin']), ctx.items).uid,
      ],
    });
    ctx.root.hiddenItemUids.push(makeItem(keyDefId, ctx.items).uid);
    ctx.root.description = `Firelight paints the rafters of ${sign}. A stout door marked "private" sits behind the bar.`;
    return result(
      'barred_backroom',
      [
        `Someone lost a key at ${sign}. The private room stays shut.`,
        `Ink-stained callers ask for the backroom at ${sign} and leave disappointed.`,
        `The innkeeper counts the private door's hinges every night.`,
      ],
      [backroom],
      [
        {
          role: 'innkeeper',
          topics: [
            {
              key: 'backroom',
              label: 'Ask about the private room',
              response: `"That door stays locked. Lose a key once, and you learn."`,
            },
          ],
        },
      ],
    );
  },
};

const smugglersCellar: Blueprint = {
  id: 'smugglers_cellar',
  weight: 2,
  tiers: ['town', 'city'],
  build(ctx) {
    const sign = signName(ctx);
    const keyDefId = ctx.rng.pick(['brass_key', 'iron_key'] as const);
    const cellar = room(
      ctx,
      'cellar',
      'Cool stone steps lead into a cellar thick with cask-reek. Heavy crates crowd the corners.',
    );
    connect(ctx.root, cellar, 'cellar', 'inn');
    cellar.containers.push({
      id: uid('chest'),
      name: 'smuggler crate',
      locked: true,
      keyDefId,
      itemUids: [
        makeItem(
          ctx.rng.pick(['moonpearl', 'silver_amulet', 'widow_coin', 'healing_draught']),
          ctx.items,
        ).uid,
      ],
    });
    const stash = stashKey(ctx, keyDefId, ['market', 'general', 'outskirts', 'temple']);
    stash.hiddenItemUids.push(makeItem(keyDefId, ctx.items).uid);
    ctx.root.description = `Pipe smoke curls under the beams of ${sign}. A trapdoor behind the bar leads downward.`;
    return result(
      'smugglers_cellar',
      [
        `Heavy casks roll into ${sign} after midnight.`,
        `No local vineyard admits supplying the cellar beneath ${sign}.`,
        `A carter swears one sealed cask whispered his name.`,
      ],
      [cellar],
      [
        {
          role: 'innkeeper',
          topics: [
            {
              key: 'cellar',
              label: 'Ask about the cellar',
              response: `"Wine and vinegar. Nothing a traveler needs to poke at."`,
            },
          ],
        },
      ],
    );
  },
};

const lockedLoft: Blueprint = {
  id: 'locked_loft',
  weight: 2,
  tiers: ['town', 'city'],
  build(ctx) {
    const sign = signName(ctx);
    const loft = room(
      ctx,
      'loft',
      'A dusty loft under slanted rafters. Floorboards creak; some look soft with rot.',
    );
    connect(ctx.root, loft, 'loft', 'inn');
    loft.trap = { name: 'rotten floorboard', damage: 4, skill: 'survival', difficulty: 9 };
    loft.containers.push({
      id: uid('chest'),
      name: 'traveler chest',
      locked: true,
      pickDifficulty: 10,
      itemUids: [
        makeItem(ctx.rng.pick(['bone_charm', 'healing_draught', 'silver_amulet']), ctx.items).uid,
      ],
    });
    ctx.root.description = `Lamplight pools on scarred tables at ${sign}. A ladder climbs toward a loft door.`;
    return result(
      'locked_loft',
      [
        `A guest left something upstairs at ${sign}. The loft floor is not kind.`,
        `Dust falls from ${sign}'s loft whenever a crown patrol passes.`,
        `The last lodger to climb the ladder came down without their trunk.`,
      ],
      [loft],
      [
        {
          role: 'innkeeper',
          topics: [
            {
              key: 'loft',
              label: 'Ask about the loft',
              response: `"Mind the boards if you climb. I haven't mended them yet."`,
            },
          ],
        },
      ],
    );
  },
};

const floodedStoreroom: Blueprint = {
  id: 'flooded_storeroom',
  weight: 2,
  build(ctx) {
    const sign = signName(ctx);
    const store = room(
      ctx,
      'store room',
      'A damp store room. Water stands in the corners; barrels and crates sit on pallets above the wet.',
    );
    connect(ctx.root, store, 'store room', 'inn');
    store.containers.push(
      {
        id: uid('chest'),
        name: 'dry crate',
        itemUids: [
          makeItem(ctx.rng.pick(['travel_rations', 'healing_draught', 'bone_charm']), ctx.items).uid,
        ],
      },
      { id: uid('chest'), name: 'waterlogged barrel', itemUids: [] },
    );
    ctx.root.description = `Stew steam fogs the windows of ${sign}. A side door opens onto a damp store room.`;
    return result(
      'flooded_storeroom',
      [
        `Rain found its way into ${sign}'s stores. Half the barrels are ruined.`,
        `The water in ${sign}'s store room rises on clear nights.`,
        `Something small keeps moving between the dry crates.`,
      ],
      [store],
      [
        {
          role: 'innkeeper',
          topics: [
            {
              key: 'stores',
              label: 'Ask about the flooding',
              response: `"Roof leak. Take what you like from the dry crate — if you can find it."`,
            },
          ],
        },
      ],
    );
  },
};

const burnedWing: Blueprint = {
  id: 'burned_wing',
  weight: 1,
  tiers: ['town', 'city'],
  build(ctx) {
    const sign = signName(ctx);
    const wing = room(
      ctx,
      'burned wing',
      'Charred beams and soot-black walls. Ash still powders the floor. Something survived the fire.',
    );
    connect(ctx.root, wing, 'burned wing', 'inn', {
      locked: true,
      pickDifficulty: 10,
      lockOn: 'a',
    });
    wing.trap = { name: 'falling timber', damage: 6, skill: 'survival', difficulty: 10 };
    wing.containers.push({
      id: uid('chest'),
      name: 'fire-scarred chest',
      locked: true,
      pickDifficulty: 10,
      itemUids: [
        makeItem(
          ctx.rng.pick(['moonpearl', 'stormedge', 'ashen_circlet', 'sunburst_pendant']),
          ctx.items,
        ).uid,
      ],
    });
    ctx.root.description = `Fresh paint covers scorched timber at ${sign}. A barred door leads into the burned wing.`;
    return result(
      'burned_wing',
      [
        `Fire took a wing of ${sign}. The door stays barred.`,
        `Smoke still curls from ${sign}'s old wing when the wind turns east.`,
        `The chest that survived the fire was never claimed.`,
      ],
      [wing],
      [
        {
          role: 'innkeeper',
          topics: [
            {
              key: 'fire',
              label: 'Ask about the fire',
              response: `"Don't pry that door. The beams aren't done falling."`,
            },
          ],
        },
      ],
    );
  },
};

export const INN_BLUEPRINTS: Blueprint[] = [
  quietHouse,
  barredBackroom,
  smugglersCellar,
  lockedLoft,
  floodedStoreroom,
  burnedWing,
];

export function rollInnBlueprint(ctx: BlueprintContext): BlueprintResult {
  const pool = INN_BLUEPRINTS.filter(
    (b) =>
      (!b.tiers || b.tiers.includes(ctx.tier)) &&
      (!b.requires || b.requires.every((f) => ctx.features.includes(f))),
  );
  return pickWeighted(ctx.rng, pool.length ? pool : [quietHouse]).build(ctx);
}

/** @deprecated alias for smoke coverage */
export const INN_SCENARIOS = INN_BLUEPRINTS;
