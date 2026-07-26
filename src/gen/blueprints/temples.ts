import { connect, emptyPlace, makeItem, pickWeighted, uid } from '../primitives';
import type { Place } from '../../world/types';
import type { Blueprint, BlueprintContext, BlueprintResult } from './types';

function room(ctx: BlueprintContext, shortName: string, description: string): Place {
  return emptyPlace(`${ctx.townName} temple ${shortName}`, description, ctx.settlementId, ['temple']);
}

function result(
  id: string,
  gossip: string[],
  rooms: Place[],
  topics: BlueprintResult['npcExtras'],
): BlueprintResult {
  return { id, rooms, gossip, npcExtras: topics };
}

const plainShrine: Blueprint = {
  id: 'plain_shrine',
  weight: 3,
  build(ctx) {
    ctx.root.description = `Cool stone and soft light fill the shrine of ${ctx.townName}. Offerings rest beneath a carved sunburst.`;
    if (ctx.rng.chance(0.5)) {
      ctx.root.hiddenItemUids.push(makeItem('travel_rations', ctx.items).uid);
    }
    return result(
      'plain_shrine',
      [
        `The shrine in ${ctx.townName} asks little and answers less.`,
        `Someone leaves fresh bread beneath the sunburst before dawn.`,
        `The smallest votive in the shrine never burns down.`,
      ],
      [],
      [
        {
          role: 'priest',
          topics: [
            {
              key: 'shrine',
              label: 'Ask about the shrine',
              response: `"Light enough for the weary. That is all we keep."`,
            },
          ],
        },
      ],
    );
  },
};

const lockedReliquary: Blueprint = {
  id: 'locked_reliquary',
  weight: 2,
  tiers: ['town', 'city'],
  build(ctx) {
    const keyDefId = ctx.rng.pick(['brass_key', 'iron_key'] as const);
    const reliquary = room(
      ctx,
      'reliquary',
      'A narrow vault of niches and sealed caskets. Dust motes hang in colored light.',
    );
    connect(ctx.root, reliquary, 'reliquary', 'nave', { locked: true, keyDefId, lockOn: 'a' });
    reliquary.containers.push({
      id: uid('chest'),
      name: 'reliquary chest',
      locked: true,
      keyDefId,
      itemUids: [
        makeItem(ctx.rng.pick(['sunburst_pendant', 'silver_amulet', 'relic_shard']), ctx.items).uid,
      ],
    });
    ctx.root.hiddenItemUids.push(makeItem(keyDefId, ctx.items).uid);
    ctx.root.description = `Incense braids the air in ${ctx.townName}'s temple. An iron door marked with a sunburst leads to the reliquary.`;
    return result(
      'locked_reliquary',
      [
        `Temple keys go missing in ${ctx.townName} more often than the priests admit.`,
        `A sealed casket in the reliquary grows warm during sermons.`,
        `Pilgrims are told the colored light hides nothing. They do not believe it.`,
      ],
      [reliquary],
      [
        {
          role: 'priest',
          topics: [
            {
              key: 'reliquary',
              label: 'Ask about the reliquary',
              response: `"Sacred stores. Not for idle hands — unless you find the key we lost."`,
            },
          ],
        },
      ],
    );
  },
};

const cryptStair: Blueprint = {
  id: 'crypt_stair',
  weight: 2,
  tiers: ['town', 'city'],
  requires: ['graveyard'],
  build(ctx) {
    const crypt = room(
      ctx,
      'crypt',
      'Stone steps sink beneath the temple into a cold crypt. Names are worn from the lids.',
    );
    connect(ctx.root, crypt, 'crypt', 'nave');
    crypt.trap = { name: 'collapsing niche', damage: 5, skill: 'lore', difficulty: 10 };
    crypt.containers.push({
      id: uid('chest'),
      name: 'burial urn',
      locked: true,
      pickDifficulty: 10,
      itemUids: [makeItem(ctx.rng.pick(['bone_charm', 'widow_coin', 'moonpearl']), ctx.items).uid],
    });
    ctx.root.description = `The temple of ${ctx.townName} smells of wax and damp stone. A stair descends toward the crypt.`;
    return result(
      'crypt_stair',
      [
        `Folk avoid the temple crypt in ${ctx.townName} after dark.`,
        `The crypt stair carries incense smoke upward when no rite is held.`,
        `An old name was scratched from every memorial below the nave.`,
      ],
      [crypt],
      [
        {
          role: 'priest',
          topics: [
            {
              key: 'crypt',
              label: 'Ask about the crypt',
              response: `"The dead keep their own counsel. Mind your step."`,
            },
          ],
        },
      ],
    );
  },
};

const blessedNave: Blueprint = {
  id: 'blessed_nave',
  weight: 2,
  build(ctx) {
    ctx.root.description = `Soft chant fills the nave of ${ctx.townName}. A basin of clear water waits by the door.`;
    ctx.root.hiddenItemUids.push(makeItem('healing_draught', ctx.items).uid);
    return result(
      'blessed_nave',
      [
        `Pilgrims speak well of ${ctx.townName}'s temple basin.`,
        `Water from the basin stays cool through the hottest noon.`,
        `A road-worn devotee left cured and forgot the name of the crown.`,
      ],
      [],
      [
        {
          role: 'priest',
          topics: [
            {
              key: 'blessing',
              label: 'Ask for a blessing',
              response: `"Take what comfort the light offers. Search if you must — we hide little."`,
            },
          ],
        },
      ],
    );
  },
};

export const TEMPLE_BLUEPRINTS: Blueprint[] = [
  plainShrine,
  lockedReliquary,
  cryptStair,
  blessedNave,
];

export function rollTempleBlueprint(ctx: BlueprintContext): BlueprintResult {
  const pool = TEMPLE_BLUEPRINTS.filter(
    (b) =>
      (!b.tiers || b.tiers.includes(ctx.tier)) &&
      (!b.requires || b.requires.every((f) => ctx.features.includes(f))),
  );
  return pickWeighted(ctx.rng, pool.length ? pool : [plainShrine]).build(ctx);
}
