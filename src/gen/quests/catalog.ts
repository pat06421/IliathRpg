import type {
  FactionId,
  ItemInstance,
  Npc,
  Place,
  Quest,
  Settlement,
  SettlementFeature,
} from '../../world/types';
import { makeItem, pickWeighted, uid } from '../primitives';
import type { Rng } from '../rng';

export type QuestRange = 'local' | 'neighbor' | 'remote';

export interface QuestBuildContext {
  rng: Rng;
  giver: Settlement;
  places: Record<string, Place>;
  npcs: Record<string, Npc>;
  items: Record<string, ItemInstance>;
  settlements: Record<string, Settlement>;
  /** Settlements at the required hop distance for this template. */
  targets: Settlement[];
}

export interface QuestTemplate {
  id: string;
  title: string;
  kind: Quest['kind'];
  weight: number;
  range: QuestRange;
  requires: SettlementFeature[];
  requiresTarget?: SettlementFeature[];
  build: (ctx: QuestBuildContext) => Quest | null;
}

function npcIn(
  npcs: Record<string, Npc>,
  places: Record<string, Place>,
  settlementId: string,
  role: string,
): Npc | undefined {
  return Object.values(npcs).find(
    (n) => n.role === role && places[n.placeId]?.settlementId === settlementId,
  );
}

function placeWithTag(
  places: Record<string, Place>,
  settlement: Settlement,
  tag: string,
): Place | undefined {
  return settlement.placeIds
    .map((id) => places[id]!)
    .find((p) => p.tags.includes(tag as Place['tags'][number]));
}

function addTopics(
  npc: Npc,
  quest: Quest,
  opts?: {
    offerLabel?: string;
    offerKey?: string;
    minGuildRank?: number;
    requireStoryFlag?: string;
    gateFaction?: FactionId;
  },
): void {
  const gate = opts?.gateFaction ?? quest.guildId ?? quest.faction;
  const offerRank = opts?.minGuildRank ?? quest.minGuildRank;
  npc.dialogue.topics.push({
    key: opts?.offerKey ?? `quest_${quest.id}`,
    label: opts?.offerLabel ?? `Ask about: ${quest.title}`,
    response: `"${quest.description}"`,
    action: { type: 'offer_quest', questId: quest.id },
    minGuildRank: offerRank,
    requireStoryFlag: opts?.requireStoryFlag,
    gateFaction: gate,
  });
  npc.dialogue.topics.push({
    key: `progress_${quest.id}`,
    label: `Report progress: ${quest.title}`,
    response: `"Well? What news?"`,
    action: { type: 'advance_quest', questId: quest.id },
    minGuildRank: offerRank,
    gateFaction: gate,
  });
  npc.dialogue.topics.push({
    key: `turnin_${quest.id}`,
    label: `Turn in: ${quest.title}`,
    response: `"You've done it? Let me see..."`,
    action: { type: 'complete_quest', questId: quest.id },
    minGuildRank: offerRank,
    gateFaction: gate,
  });
}

const missingLedger: QuestTemplate = {
  id: 'missing_ledger',
  title: 'Missing Ledger',
  kind: 'fetch',
  weight: 3,
  range: 'local',
  requires: ['market', 'outskirts'],
  build(ctx) {
    const merchant = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'merchant');
    const outskirts = placeWithTag(ctx.places, ctx.giver, 'outskirts');
    if (!merchant || !outskirts) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Missing Ledger',
      description: `A stolen ledger went missing. Find it, then return it to ${merchant.name}.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: merchant.id,
      settlementId: ctx.giver.id,
      faction: 'merchants',
      stageIndex: 0,
      stages: [
        {
          id: 'find',
          hint: `Search the outskirts of ${ctx.giver.name} for the stolen ledger.`,
          require: 'item',
          itemDefId: 'stolen_ledger',
        },
        {
          id: 'return',
          hint: `Return the ledger to ${merchant.name} in ${ctx.giver.name}.`,
          require: 'talk',
          talkNpcId: merchant.id,
          itemDefId: 'stolen_ledger',
          removeItem: true,
        },
      ],
      targetItemDefId: 'stolen_ledger',
      rewardGold: ctx.rng.int(45, 75),
      rewardRep: 10,
      rewardXp: 90,
      rewardSkills: { guile: 1 },
      deadlineDay: 8,
      gossipKey: 'ledger',
      gossipLines: [
        'Someone lost a merchant ledger — the guild is sour about it.',
        'They say the missing ledger has been found, but not yet returned.',
      ],
    };
    outskirts.hiddenItemUids.push(makeItem('stolen_ledger', ctx.items).uid);
    addTopics(merchant, q);
    return q;
  },
};

const relicShard: QuestTemplate = {
  id: 'relic_shard',
  title: 'Relic Shard',
  kind: 'fetch',
  weight: 3,
  range: 'local',
  requires: ['temple', 'outskirts'],
  build(ctx) {
    const priest = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'priest');
    const outskirts = placeWithTag(ctx.places, ctx.giver, 'outskirts');
    if (!priest || !outskirts) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Relic Shard',
      description: `The temple seeks a relic shard. Recover it and bring it to ${priest.name}.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: priest.id,
      settlementId: ctx.giver.id,
      faction: 'temple',
      stageIndex: 0,
      stages: [
        {
          id: 'seek',
          hint: `Search near the outskirts of ${ctx.giver.name} for a relic shard.`,
          require: 'item',
          itemDefId: 'relic_shard',
        },
        {
          id: 'deliver',
          hint: `Deliver the shard to ${priest.name} in ${ctx.giver.name}.`,
          require: 'talk',
          talkNpcId: priest.id,
          itemDefId: 'relic_shard',
          removeItem: true,
        },
      ],
      targetItemDefId: 'relic_shard',
      rewardGold: ctx.rng.int(50, 85),
      rewardRep: 12,
      rewardXp: 110,
      rewardSkills: { lore: 1 },
      minFaction: 0,
      gossipKey: 'relic',
      gossipLines: [
        'Temple folk whisper of a missing relic shard.',
        'A pilgrim claims the relic has resurfaced.',
      ],
    };
    outskirts.hiddenItemUids.push(makeItem('relic_shard', ctx.items).uid);
    addTopics(priest, q);
    return q;
  },
};

const clearDepths: QuestTemplate = {
  id: 'clear_depths',
  title: 'Clear the Depths',
  kind: 'kill',
  weight: 3,
  range: 'local',
  requires: ['inn', 'dungeon'],
  build(ctx) {
    const innkeeper = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'innkeeper');
    const entranceId = ctx.giver.dungeonEntranceIds[0];
    const entrance = entranceId ? ctx.places[entranceId] : undefined;
    if (!innkeeper || !entrance) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Clear the Depths',
      description: `Something foul nests below. Reach the delve, take a giant rat fang, return to ${innkeeper.name}.`,
      kind: 'kill',
      status: 'available',
      giverNpcId: innkeeper.id,
      settlementId: ctx.giver.id,
      stageIndex: 0,
      stages: [
        {
          id: 'enter',
          hint: `Enter the dungeon near ${ctx.giver.name}.`,
          require: 'place',
          placeId: entrance.id,
        },
        {
          id: 'fang',
          hint: 'Claim a giant rat fang from the sanctum.',
          require: 'item',
          itemDefId: 'rat_fang',
        },
        {
          id: 'return',
          hint: `Return the fang to ${innkeeper.name} in ${ctx.giver.name}.`,
          require: 'talk',
          talkNpcId: innkeeper.id,
          itemDefId: 'rat_fang',
          removeItem: true,
        },
      ],
      targetItemDefId: 'rat_fang',
      targetPlaceId: entrance.id,
      rewardGold: ctx.rng.int(70, 120),
      rewardRep: 5,
      rewardXp: 150,
      rewardSkills: { might: 1, survival: 1 },
      deadlineDay: 12,
      gossipKey: 'depths',
      gossipLines: [
        'Folk fear the ruins beyond town.',
        'Someone ventured into the crypt and lived — so far.',
        'They say the fang of the beast has been taken.',
      ],
    };
    addTopics(innkeeper, q);
    return q;
  },
};

const quietErrand: QuestTemplate = {
  id: 'quiet_errand',
  title: 'Quiet Errand',
  kind: 'fetch',
  weight: 2,
  range: 'local',
  requires: ['outskirts', 'market'],
  build(ctx) {
    const thief = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'thief');
    const market = placeWithTag(ctx.places, ctx.giver, 'market');
    if (!thief || !market) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Quiet Errand',
      description: `${thief.name} wants a silver amulet — no questions.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: thief.id,
      settlementId: ctx.giver.id,
      faction: 'thieves',
      stageIndex: 0,
      stages: [
        {
          id: 'lift',
          hint: `Acquire a silver amulet in ${ctx.giver.name} (search the market or buy one).`,
          require: 'item',
          itemDefId: 'silver_amulet',
        },
        {
          id: 'hand',
          hint: `Hand the amulet to ${thief.name}.`,
          require: 'talk',
          talkNpcId: thief.id,
          itemDefId: 'silver_amulet',
          removeItem: true,
        },
      ],
      targetItemDefId: 'silver_amulet',
      rewardGold: ctx.rng.int(45, 80),
      rewardRep: 10,
      rewardXp: 100,
      rewardSkills: { guile: 1 },
      minFaction: -5,
      gossipKey: 'amulet',
      gossipLines: [
        'A silver amulet went missing from a stall.',
        'Night Market blades are smiling tonight.',
      ],
    };
    market.hiddenItemUids.push(makeItem('silver_amulet', ctx.items).uid);
    addTopics(thief, q);
    return q;
  },
};

const innRumor: QuestTemplate = {
  id: 'inn_rumor_fetch',
  title: 'Inn Rumor',
  kind: 'fetch',
  weight: 3,
  range: 'local',
  requires: ['inn'],
  build(ctx) {
    const innkeeper = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'innkeeper');
    const inn = placeWithTag(ctx.places, ctx.giver, 'inn');
    if (!innkeeper || !inn) return null;
    // Prefer the common room (name ends with " inn")
    const common =
      ctx.giver.placeIds
        .map((id) => ctx.places[id]!)
        .find((p) => p.tags.includes('inn') && p.name.endsWith(' inn')) ?? inn;
    const q: Quest = {
      id: uid('quest'),
      title: 'Inn Rumor',
      description: `${innkeeper.name} lost a bone charm under a table. Find it and bring it back.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: innkeeper.id,
      settlementId: ctx.giver.id,
      stageIndex: 0,
      stages: [
        {
          id: 'find',
          hint: `Search the inn in ${ctx.giver.name} for a bone charm.`,
          require: 'item',
          itemDefId: 'bone_charm',
        },
        {
          id: 'return',
          hint: `Return the charm to ${innkeeper.name}.`,
          require: 'talk',
          talkNpcId: innkeeper.id,
          itemDefId: 'bone_charm',
          removeItem: true,
        },
      ],
      targetItemDefId: 'bone_charm',
      rewardGold: ctx.rng.int(25, 45),
      rewardRep: 3,
      rewardXp: 60,
      rewardSkills: { guile: 1 },
      gossipKey: 'charm',
      gossipLines: ['The innkeeper swears a charm rolled under the boards.'],
    };
    common.hiddenItemUids.push(makeItem('bone_charm', ctx.items).uid);
    addTopics(innkeeper, q);
    return q;
  },
};

const templeBlessing: QuestTemplate = {
  id: 'temple_offering',
  title: 'Temple Offering',
  kind: 'fetch',
  weight: 3,
  range: 'local',
  requires: ['temple'],
  build(ctx) {
    const priest = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'priest');
    const temple = placeWithTag(ctx.places, ctx.giver, 'temple');
    if (!priest || !temple) return null;
    const nave =
      ctx.giver.placeIds
        .map((id) => ctx.places[id]!)
        .find((p) => p.tags.includes('temple') && p.name.endsWith(' temple')) ?? temple;
    const q: Quest = {
      id: uid('quest'),
      title: 'Temple Offering',
      description: `${priest.name} asks you to find a silver amulet left as an offering.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: priest.id,
      settlementId: ctx.giver.id,
      faction: 'temple',
      stageIndex: 0,
      stages: [
        {
          id: 'find',
          hint: `Search the temple in ${ctx.giver.name} for a silver amulet.`,
          require: 'item',
          itemDefId: 'silver_amulet',
        },
        {
          id: 'return',
          hint: `Return the amulet to ${priest.name}.`,
          require: 'talk',
          talkNpcId: priest.id,
          itemDefId: 'silver_amulet',
          removeItem: true,
        },
      ],
      targetItemDefId: 'silver_amulet',
      rewardGold: ctx.rng.int(30, 55),
      rewardRep: 8,
      rewardXp: 70,
      rewardSkills: { lore: 1 },
      gossipKey: 'offering',
      gossipLines: ['An offering went missing from the temple altar.'],
    };
    nave.hiddenItemUids.push(makeItem('silver_amulet', ctx.items).uid);
    addTopics(priest, q);
    return q;
  },
};

const houseTrinket: QuestTemplate = {
  id: 'house_trinket',
  title: 'Borrowed Trinket',
  kind: 'fetch',
  weight: 2,
  range: 'local',
  requires: ['residential'],
  build(ctx) {
    const resident = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'resident');
    const house = ctx.giver.placeIds
      .map((id) => ctx.places[id]!)
      .find((p) => p.name.includes('house foyer') || p.tags.includes('residential'));
    if (!resident || !house) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Borrowed Trinket',
      description: `${resident.name} wants Widow's Coin returned from their house.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: resident.id,
      settlementId: ctx.giver.id,
      stageIndex: 0,
      stages: [
        {
          id: 'find',
          hint: `Search the residential houses in ${ctx.giver.name} for Widow's Coin.`,
          require: 'item',
          itemDefId: 'widow_coin',
        },
        {
          id: 'return',
          hint: `Return the coin to ${resident.name}.`,
          require: 'talk',
          talkNpcId: resident.id,
          itemDefId: 'widow_coin',
          removeItem: true,
        },
      ],
      targetItemDefId: 'widow_coin',
      rewardGold: ctx.rng.int(40, 70),
      rewardRep: 4,
      rewardXp: 85,
      rewardSkills: { guile: 1 },
      gossipKey: 'trinket',
      gossipLines: ['A household coin has gone walking in the residential lane.'],
    };
    house.hiddenItemUids.push(makeItem('widow_coin', ctx.items).uid);
    addTopics(resident, q);
    return q;
  },
};

const guildDispatchNeighbor: QuestTemplate = {
  id: 'guild_dispatch_neighbor',
  title: 'Guild Dispatch',
  kind: 'deliver',
  weight: 3,
  range: 'neighbor',
  requires: ['guild'],
  requiresTarget: ['inn'],
  build(ctx) {
    const guild = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'guild');
    const target = ctx.rng.pick(ctx.targets);
    const innkeeper = target
      ? npcIn(ctx.npcs, ctx.places, target.id, 'innkeeper')
      : undefined;
    if (!guild || !target || !innkeeper) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Guild Dispatch',
      description: `Carry a sealed letter from ${guild.name} in ${ctx.giver.name} to ${innkeeper.name} in ${target.name}.`,
      kind: 'deliver',
      status: 'available',
      giverNpcId: guild.id,
      settlementId: ctx.giver.id,
      faction: 'merchants',
      stageIndex: 0,
      stages: [
        {
          id: 'accept',
          hint: `Accept the sealed letter from the guild in ${ctx.giver.name}.`,
          require: 'none',
          grantItemDefId: 'sealed_letter',
        },
        {
          id: 'deliver',
          hint: `Deliver the letter to ${innkeeper.name} at the inn in ${target.name}.`,
          require: 'talk',
          talkNpcId: innkeeper.id,
          itemDefId: 'sealed_letter',
          removeItem: true,
        },
      ],
      targetItemDefId: 'sealed_letter',
      deliverNpcId: innkeeper.id,
      rewardGold: ctx.rng.int(40, 70),
      rewardRep: 8,
      rewardXp: 100,
      rewardSkills: { lore: 1 },
      gossipKey: 'dispatch',
      gossipLines: [
        `The guild in ${ctx.giver.name} waits on a courier to ${target.name}.`,
        'A sealed letter is said to be on the road.',
      ],
    };
    addTopics(guild, q);
    return q;
  },
};

const templeLetterNeighbor: QuestTemplate = {
  id: 'temple_letter_neighbor',
  title: 'Temple Letter',
  kind: 'deliver',
  weight: 2,
  range: 'neighbor',
  requires: ['temple'],
  requiresTarget: ['temple'],
  build(ctx) {
    const priest = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'priest');
    const target = ctx.rng.pick(ctx.targets);
    const other = target ? npcIn(ctx.npcs, ctx.places, target.id, 'priest') : undefined;
    if (!priest || !target || !other || other.id === priest.id) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Temple Letter',
      description: `Carry a sealed letter from ${priest.name} in ${ctx.giver.name} to ${other.name} in ${target.name}.`,
      kind: 'deliver',
      status: 'available',
      giverNpcId: priest.id,
      settlementId: ctx.giver.id,
      faction: 'temple',
      stageIndex: 0,
      stages: [
        {
          id: 'accept',
          hint: `Accept the letter from ${priest.name} in ${ctx.giver.name}.`,
          require: 'none',
          grantItemDefId: 'sealed_letter',
        },
        {
          id: 'deliver',
          hint: `Deliver it to ${other.name} at the temple in ${target.name}.`,
          require: 'talk',
          talkNpcId: other.id,
          itemDefId: 'sealed_letter',
          removeItem: true,
        },
      ],
      targetItemDefId: 'sealed_letter',
      deliverNpcId: other.id,
      rewardGold: ctx.rng.int(35, 60),
      rewardRep: 10,
      rewardXp: 95,
      rewardSkills: { lore: 1 },
      gossipKey: 'temple_letter',
      gossipLines: [`Temple couriers pass between ${ctx.giver.name} and ${target.name}.`],
    };
    addTopics(priest, q);
    return q;
  },
};

const remoteRecovery: QuestTemplate = {
  id: 'remote_recovery',
  title: 'Distant Recovery',
  kind: 'fetch',
  weight: 2,
  range: 'remote',
  requires: ['guild'],
  requiresTarget: ['inn'],
  build(ctx) {
    const guild = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'guild');
    const target = ctx.rng.pick(ctx.targets);
    if (!guild || !target) return null;
    const inn = target.placeIds
      .map((id) => ctx.places[id]!)
      .find((p) => p.tags.includes('inn') && p.name.endsWith(' inn'));
    if (!inn) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Distant Recovery',
      description: `${guild.name} wants a glowing orb recovered from the inn in ${target.name} (two towns away).`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: guild.id,
      settlementId: ctx.giver.id,
      faction: 'merchants',
      stageIndex: 0,
      stages: [
        {
          id: 'travel',
          hint: `Travel to ${target.name} (about two road legs from ${ctx.giver.name}).`,
          require: 'place',
          placeId: target.squareId,
        },
        {
          id: 'find',
          hint: `Search the inn in ${target.name} for a glowing orb.`,
          require: 'item',
          itemDefId: 'glowing_orb',
        },
        {
          id: 'return',
          hint: `Return the orb to ${guild.name} in ${ctx.giver.name}.`,
          require: 'talk',
          talkNpcId: guild.id,
          itemDefId: 'glowing_orb',
          removeItem: true,
        },
      ],
      targetItemDefId: 'glowing_orb',
      targetPlaceId: inn.id,
      rewardGold: ctx.rng.int(80, 130),
      rewardRep: 12,
      rewardXp: 160,
      rewardSkills: { survival: 1, lore: 1 },
      gossipKey: 'orb',
      gossipLines: [`Guild coin chases a glowing orb toward ${target.name}.`],
    };
    inn.hiddenItemUids.push(makeItem('glowing_orb', ctx.items).uid);
    addTopics(guild, q);
    return q;
  },
};

const hamletToParent: QuestTemplate = {
  id: 'hamlet_letter_parent',
  title: 'Word to Town',
  kind: 'deliver',
  weight: 3,
  range: 'neighbor',
  requires: ['inn'],
  requiresTarget: ['temple'],
  build(ctx) {
    if (ctx.giver.tier !== 'hamlet') return null;
    const innkeeper = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'innkeeper');
    const parentId = ctx.giver.parentSettlementId;
    const parent = parentId ? ctx.settlements[parentId] : undefined;
    const priest = parent ? npcIn(ctx.npcs, ctx.places, parent.id, 'priest') : undefined;
    if (!innkeeper || !parent || !priest) return null;
    // Prefer parent among targets if listed
    const target = ctx.targets.find((t) => t.id === parent.id) ?? parent;
    const q: Quest = {
      id: uid('quest'),
      title: 'Word to Town',
      description: `${innkeeper.name} needs a sealed letter carried to ${priest.name} in ${target.name}.`,
      kind: 'deliver',
      status: 'available',
      giverNpcId: innkeeper.id,
      settlementId: ctx.giver.id,
      stageIndex: 0,
      stages: [
        {
          id: 'accept',
          hint: `Accept the letter from ${innkeeper.name} in ${ctx.giver.name}.`,
          require: 'none',
          grantItemDefId: 'sealed_letter',
        },
        {
          id: 'deliver',
          hint: `Deliver it to ${priest.name} at the temple in ${target.name}.`,
          require: 'talk',
          talkNpcId: priest.id,
          itemDefId: 'sealed_letter',
          removeItem: true,
        },
      ],
      targetItemDefId: 'sealed_letter',
      deliverNpcId: priest.id,
      rewardGold: ctx.rng.int(30, 50),
      rewardRep: 5,
      rewardXp: 75,
      rewardSkills: { survival: 1 },
      gossipKey: 'hamlet_letter',
      gossipLines: [`The hamlet of ${ctx.giver.name} sends word into ${target.name}.`],
    };
    addTopics(innkeeper, q);
    return q;
  },
};

const smithOrder: QuestTemplate = {
  id: 'smith_order',
  title: 'Forge Order',
  kind: 'deliver',
  weight: 2,
  range: 'neighbor',
  requires: ['smith'],
  requiresTarget: ['market'],
  build(ctx) {
    const smith = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'blacksmith');
    const target = ctx.rng.pick(ctx.targets);
    const merchant = target ? npcIn(ctx.npcs, ctx.places, target.id, 'merchant') : undefined;
    if (!smith || !target || !merchant) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Forge Order',
      description: `${smith.name} needs a sealed letter taken to ${merchant.name} in ${target.name}.`,
      kind: 'deliver',
      status: 'available',
      giverNpcId: smith.id,
      settlementId: ctx.giver.id,
      faction: 'merchants',
      stageIndex: 0,
      stages: [
        {
          id: 'accept',
          hint: `Take the order from ${smith.name} in ${ctx.giver.name}.`,
          require: 'none',
          grantItemDefId: 'sealed_letter',
        },
        {
          id: 'deliver',
          hint: `Deliver it to ${merchant.name} in ${target.name}.`,
          require: 'talk',
          talkNpcId: merchant.id,
          itemDefId: 'sealed_letter',
          removeItem: true,
        },
      ],
      targetItemDefId: 'sealed_letter',
      deliverNpcId: merchant.id,
      rewardGold: ctx.rng.int(35, 65),
      rewardRep: 6,
      rewardXp: 90,
      rewardSkills: { might: 1 },
      gossipKey: 'forge_order',
      gossipLines: [`The forge in ${ctx.giver.name} waits on a market reply from ${target.name}.`],
    };
    addTopics(smith, q);
    return q;
  },
};

const herbalOffering: QuestTemplate = {
  id: 'herbal_offering',
  title: 'Herbal Offering',
  kind: 'fetch',
  weight: 2,
  range: 'local',
  requires: ['temple', 'outskirts'],
  build(ctx) {
    const priest = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'priest');
    const outskirts = placeWithTag(ctx.places, ctx.giver, 'outskirts');
    if (!priest || !outskirts) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Herbal Offering',
      description: `${priest.name} needs a herbal satchel gathered beyond the last houses.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: priest.id,
      settlementId: ctx.giver.id,
      faction: 'temple',
      stageIndex: 0,
      stages: [
        {
          id: 'gather',
          hint: `Search the outskirts of ${ctx.giver.name} for a herbal satchel.`,
          require: 'item',
          itemDefId: 'herbal_satchel',
        },
        {
          id: 'return',
          hint: `Return the satchel to ${priest.name}.`,
          require: 'talk',
          talkNpcId: priest.id,
          itemDefId: 'herbal_satchel',
          removeItem: true,
        },
      ],
      targetItemDefId: 'herbal_satchel',
      rewardGold: ctx.rng.int(40, 70),
      rewardRep: 8,
      rewardXp: 85,
      rewardSkills: { lore: 1 },
      gossipKey: 'herbs',
      gossipLines: [`The temple of ${ctx.giver.name} waits on a bundle of road herbs.`],
    };
    outskirts.hiddenItemUids.push(makeItem('herbal_satchel', ctx.items).uid);
    addTopics(priest, q);
    return q;
  },
};

const mourningKeepsake: QuestTemplate = {
  id: 'mourning_keepsake',
  title: 'Mourning Keepsake',
  kind: 'fetch',
  weight: 2,
  range: 'local',
  requires: ['residential', 'graveyard'],
  build(ctx) {
    const resident = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'resident');
    const yard = placeWithTag(ctx.places, ctx.giver, 'graveyard');
    if (!resident || !yard) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Mourning Keepsake',
      description: `${resident.name} lost a mourning ring among the stones.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: resident.id,
      settlementId: ctx.giver.id,
      stageIndex: 0,
      stages: [
        {
          id: 'seek',
          hint: `Search the graveyard of ${ctx.giver.name} for a mourning ring.`,
          require: 'item',
          itemDefId: 'mourning_ring',
        },
        {
          id: 'return',
          hint: `Return the ring to ${resident.name}.`,
          require: 'talk',
          talkNpcId: resident.id,
          itemDefId: 'mourning_ring',
          removeItem: true,
        },
      ],
      targetItemDefId: 'mourning_ring',
      rewardGold: ctx.rng.int(35, 60),
      rewardRep: 4,
      rewardXp: 80,
      rewardSkills: { guile: 1 },
      gossipKey: 'keepsake',
      gossipLines: [`A mourning ring went missing among the stones of ${ctx.giver.name}.`],
    };
    yard.hiddenItemUids.push(makeItem('mourning_ring', ctx.items).uid);
    addTopics(resident, q);
    return q;
  },
};

const guardPatrol: QuestTemplate = {
  id: 'guard_patrol',
  title: 'Patrol Report',
  kind: 'explore',
  weight: 2,
  range: 'local',
  requires: ['outskirts'],
  build(ctx) {
    const guard = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'guard');
    const outskirts = placeWithTag(ctx.places, ctx.giver, 'outskirts');
    if (!guard || !outskirts) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Patrol Report',
      description: `${guard.name} wants the outskirts walked and a report brought back.`,
      kind: 'explore',
      status: 'available',
      giverNpcId: guard.id,
      settlementId: ctx.giver.id,
      stageIndex: 0,
      stages: [
        {
          id: 'walk',
          hint: `Visit the outskirts of ${ctx.giver.name}.`,
          require: 'place',
          placeId: outskirts.id,
        },
        {
          id: 'report',
          hint: `Report back to ${guard.name}.`,
          require: 'talk',
          talkNpcId: guard.id,
        },
      ],
      targetPlaceId: outskirts.id,
      rewardGold: ctx.rng.int(25, 45),
      rewardRep: 3,
      rewardXp: 60,
      rewardSkills: { survival: 1 },
      gossipKey: 'patrol',
      gossipLines: [`The square guard wants eyes on the roads outside ${ctx.giver.name}.`],
    };
    addTopics(guard, q);
    return q;
  },
};

const guildTokenRun: QuestTemplate = {
  id: 'guild_token_run',
  title: 'Token Run',
  kind: 'deliver',
  weight: 2,
  range: 'neighbor',
  requires: ['guild'],
  requiresTarget: ['inn'],
  build(ctx) {
    const guild = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'guild');
    const target = ctx.rng.pick(ctx.targets);
    const innkeeper = target ? npcIn(ctx.npcs, ctx.places, target.id, 'innkeeper') : undefined;
    if (!guild || !target || !innkeeper) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Token Run',
      description: `${guild.name} needs a guild token carried to ${innkeeper.name} in ${target.name}.`,
      kind: 'deliver',
      status: 'available',
      giverNpcId: guild.id,
      settlementId: ctx.giver.id,
      faction: 'merchants',
      stageIndex: 0,
      stages: [
        {
          id: 'accept',
          hint: `Take the token from ${guild.name} in ${ctx.giver.name}.`,
          require: 'none',
          grantItemDefId: 'guild_token',
        },
        {
          id: 'deliver',
          hint: `Deliver it to ${innkeeper.name} in ${target.name}.`,
          require: 'talk',
          talkNpcId: innkeeper.id,
          itemDefId: 'guild_token',
          removeItem: true,
        },
      ],
      targetItemDefId: 'guild_token',
      deliverNpcId: innkeeper.id,
      rewardGold: ctx.rng.int(40, 70),
      rewardRep: 7,
      rewardXp: 95,
      rewardSkills: { guile: 1 },
      gossipKey: 'token_run',
      gossipLines: [`A guild token is bound for ${target.name}.`],
    };
    addTopics(guild, q);
    return q;
  },
};

const beastHideBounty: QuestTemplate = {
  id: 'beast_hide_bounty',
  title: 'Hide Bounty',
  kind: 'fetch',
  weight: 2,
  range: 'local',
  requires: ['inn', 'outskirts'],
  build(ctx) {
    const innkeeper = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'innkeeper');
    const outskirts = placeWithTag(ctx.places, ctx.giver, 'outskirts');
    if (!innkeeper || !outskirts) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Hide Bounty',
      description: `${innkeeper.name} will pay for a beast hide from the verge.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: innkeeper.id,
      settlementId: ctx.giver.id,
      stageIndex: 0,
      stages: [
        {
          id: 'skin',
          hint: `Search the outskirts of ${ctx.giver.name} for a beast hide.`,
          require: 'item',
          itemDefId: 'beast_hide',
        },
        {
          id: 'sell',
          hint: `Bring the hide to ${innkeeper.name}.`,
          require: 'talk',
          talkNpcId: innkeeper.id,
          itemDefId: 'beast_hide',
          removeItem: true,
        },
      ],
      targetItemDefId: 'beast_hide',
      rewardGold: ctx.rng.int(40, 75),
      rewardRep: 3,
      rewardXp: 90,
      rewardSkills: { survival: 1, might: 1 },
      gossipKey: 'hide',
      gossipLines: [`The inn wants a beast hide from beyond ${ctx.giver.name}.`],
    };
    outskirts.hiddenItemUids.push(makeItem('beast_hide', ctx.items).uid);
    addTopics(innkeeper, q);
    return q;
  },
};

const graveOffering: QuestTemplate = {
  id: 'grave_offering',
  title: 'Grave Cloth',
  kind: 'fetch',
  weight: 2,
  range: 'local',
  requires: ['temple', 'graveyard'],
  build(ctx) {
    const priest = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'priest');
    const yard = placeWithTag(ctx.places, ctx.giver, 'graveyard');
    if (!priest || !yard) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Grave Cloth',
      description: `${priest.name} needs a strip of grave cloth for a quiet rite.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: priest.id,
      settlementId: ctx.giver.id,
      faction: 'temple',
      stageIndex: 0,
      stages: [
        {
          id: 'find',
          hint: `Search the graveyard of ${ctx.giver.name} for grave cloth.`,
          require: 'item',
          itemDefId: 'grave_cloth',
        },
        {
          id: 'return',
          hint: `Bring it to ${priest.name}.`,
          require: 'talk',
          talkNpcId: priest.id,
          itemDefId: 'grave_cloth',
          removeItem: true,
        },
      ],
      targetItemDefId: 'grave_cloth',
      rewardGold: ctx.rng.int(45, 75),
      rewardRep: 10,
      rewardXp: 100,
      rewardSkills: { lore: 1 },
      gossipKey: 'grave_cloth',
      gossipLines: [`Temple rites in ${ctx.giver.name} wait on a strip of burial linen.`],
    };
    yard.hiddenItemUids.push(makeItem('grave_cloth', ctx.items).uid);
    addTopics(priest, q);
    return q;
  },
};

const smithNails: QuestTemplate = {
  id: 'smith_nails',
  title: 'Nail Bundle',
  kind: 'fetch',
  weight: 2,
  range: 'local',
  requires: ['smith', 'outskirts'],
  build(ctx) {
    const smith = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'blacksmith');
    const outskirts = placeWithTag(ctx.places, ctx.giver, 'outskirts');
    if (!smith || !outskirts) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Nail Bundle',
      description: `${smith.name} is short on iron nails for a cartwright order.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: smith.id,
      settlementId: ctx.giver.id,
      faction: 'merchants',
      stageIndex: 0,
      stages: [
        {
          id: 'scavenge',
          hint: `Search the outskirts of ${ctx.giver.name} for an iron nail bundle.`,
          require: 'item',
          itemDefId: 'iron_nail_bundle',
        },
        {
          id: 'return',
          hint: `Deliver the nails to ${smith.name}.`,
          require: 'talk',
          talkNpcId: smith.id,
          itemDefId: 'iron_nail_bundle',
          removeItem: true,
        },
      ],
      targetItemDefId: 'iron_nail_bundle',
      rewardGold: ctx.rng.int(30, 55),
      rewardRep: 5,
      rewardXp: 70,
      rewardSkills: { might: 1 },
      gossipKey: 'nails',
      gossipLines: [`The forge in ${ctx.giver.name} is short of nails.`],
    };
    outskirts.hiddenItemUids.push(makeItem('iron_nail_bundle', ctx.items).uid);
    addTopics(smith, q);
    return q;
  },
};

const pilgrimBadgeReturn: QuestTemplate = {
  id: 'pilgrim_badge_return',
  title: 'Lost Badge',
  kind: 'fetch',
  weight: 2,
  range: 'neighbor',
  requires: ['temple'],
  requiresTarget: ['temple'],
  build(ctx) {
    const priest = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'priest');
    const target = ctx.rng.pick(ctx.targets);
    const other = target ? npcIn(ctx.npcs, ctx.places, target.id, 'priest') : undefined;
    if (!priest || !target || !other) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Lost Badge',
      description: `${priest.name} found a pilgrim badge meant for the temple in ${target.name}.`,
      kind: 'deliver',
      status: 'available',
      giverNpcId: priest.id,
      settlementId: ctx.giver.id,
      faction: 'temple',
      stageIndex: 0,
      stages: [
        {
          id: 'accept',
          hint: `Take the badge from ${priest.name} in ${ctx.giver.name}.`,
          require: 'none',
          grantItemDefId: 'pilgrim_badge',
        },
        {
          id: 'deliver',
          hint: `Deliver it to ${other.name} in ${target.name}.`,
          require: 'talk',
          talkNpcId: other.id,
          itemDefId: 'pilgrim_badge',
          removeItem: true,
        },
      ],
      targetItemDefId: 'pilgrim_badge',
      deliverNpcId: other.id,
      rewardGold: ctx.rng.int(35, 60),
      rewardRep: 8,
      rewardXp: 90,
      rewardSkills: { lore: 1 },
      gossipKey: 'badge',
      gossipLines: [`A pilgrim badge is bound from ${ctx.giver.name} to ${target.name}.`],
    };
    addTopics(priest, q);
    return q;
  },
};

const charterPatrol: QuestTemplate = {
  id: 'charter_patrol',
  title: 'Charter Patrol',
  kind: 'explore',
  weight: 2,
  range: 'local',
  requires: ['charter', 'outskirts'],
  build(ctx) {
    const marshal = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'marshal');
    const outskirts = placeWithTag(ctx.places, ctx.giver, 'outskirts');
    if (!marshal || !outskirts) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Charter Patrol',
      description: `${marshal.name} wants the outskirts walked under Charter eyes, then a report back.`,
      kind: 'explore',
      status: 'available',
      giverNpcId: marshal.id,
      settlementId: ctx.giver.id,
      faction: 'roadwardens',
      guildId: 'roadwardens',
      minGuildRank: 1,
      stageIndex: 0,
      stages: [
        {
          id: 'walk',
          hint: `Visit the outskirts of ${ctx.giver.name}.`,
          require: 'place',
          placeId: outskirts.id,
        },
        {
          id: 'report',
          hint: `Report back to ${marshal.name} at the charter hall.`,
          require: 'talk',
          talkNpcId: marshal.id,
        },
      ],
      targetPlaceId: outskirts.id,
      rewardGold: ctx.rng.int(30, 50),
      rewardRep: 4,
      rewardXp: 70,
      rewardSkills: { survival: 1 },
      gossipKey: 'charter_patrol',
      gossipLines: [`The Roadwardens want a patrol report outside ${ctx.giver.name}.`],
    };
    addTopics(marshal, q);
    return q;
  },
};

const charterEscortNotice: QuestTemplate = {
  id: 'charter_escort_notice',
  title: 'Escort Notice',
  kind: 'deliver',
  weight: 2,
  range: 'neighbor',
  requires: ['charter'],
  requiresTarget: ['inn'],
  build(ctx) {
    const marshal = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'marshal');
    const target = ctx.rng.pick(ctx.targets);
    if (!marshal || !target) return null;
    const receiver =
      npcIn(ctx.npcs, ctx.places, target.id, 'marshal') ??
      npcIn(ctx.npcs, ctx.places, target.id, 'innkeeper');
    if (!receiver) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Escort Notice',
      description: `${marshal.name} needs a sealed warrant carried to ${receiver.name} in ${target.name}.`,
      kind: 'deliver',
      status: 'available',
      giverNpcId: marshal.id,
      settlementId: ctx.giver.id,
      faction: 'roadwardens',
      guildId: 'roadwardens',
      minGuildRank: 1,
      stageIndex: 0,
      stages: [
        {
          id: 'accept',
          hint: `Take the sealed warrant from ${marshal.name} in ${ctx.giver.name}.`,
          require: 'none',
          grantItemDefId: 'sealed_warrant',
        },
        {
          id: 'deliver',
          hint: `Deliver it to ${receiver.name} in ${target.name}.`,
          require: 'talk',
          talkNpcId: receiver.id,
          itemDefId: 'sealed_warrant',
          removeItem: true,
        },
      ],
      targetItemDefId: 'sealed_warrant',
      deliverNpcId: receiver.id,
      rewardGold: ctx.rng.int(45, 75),
      rewardRep: 6,
      rewardXp: 95,
      rewardSkills: { guile: 1 },
      gossipKey: 'charter_escort',
      gossipLines: [`A sealed Charter warrant is bound for ${target.name}.`],
    };
    addTopics(marshal, q);
    return q;
  },
};

const charterRuinSurvey: QuestTemplate = {
  id: 'charter_ruin_survey',
  title: 'Ruin Survey',
  kind: 'explore',
  weight: 2,
  range: 'local',
  requires: ['charter', 'dungeon'],
  build(ctx) {
    const marshal = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'marshal');
    const entranceId = ctx.giver.dungeonEntranceIds[0];
    const entrance = entranceId ? ctx.places[entranceId] : undefined;
    if (!marshal || !entrance) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Ruin Survey',
      description: `${marshal.name} wants eyes on the local dungeon entrance — survey the threshold, then report.`,
      kind: 'explore',
      status: 'available',
      giverNpcId: marshal.id,
      settlementId: ctx.giver.id,
      faction: 'roadwardens',
      guildId: 'roadwardens',
      minGuildRank: 1,
      stageIndex: 0,
      stages: [
        {
          id: 'enter',
          hint: `Enter the dungeon near ${ctx.giver.name}.`,
          require: 'place',
          placeId: entrance.id,
        },
        {
          id: 'report',
          hint: `Return to ${marshal.name} with your survey.`,
          require: 'talk',
          talkNpcId: marshal.id,
        },
      ],
      targetPlaceId: entrance.id,
      rewardGold: ctx.rng.int(40, 70),
      rewardRep: 5,
      rewardXp: 100,
      rewardSkills: { lore: 1 },
      gossipKey: 'charter_survey',
      gossipLines: [`The Charter wants a ruin survey near ${ctx.giver.name}.`],
    };
    addTopics(marshal, q);
    return q;
  },
};

const charterFangWarrant: QuestTemplate = {
  id: 'charter_fang_warrant',
  title: 'Fang Warrant',
  kind: 'fetch',
  weight: 2,
  range: 'local',
  requires: ['charter', 'dungeon'],
  build(ctx) {
    const marshal = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'marshal');
    const entranceId = ctx.giver.dungeonEntranceIds[0];
    const entrance = entranceId ? ctx.places[entranceId] : undefined;
    if (!marshal || !entrance) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Fang Warrant',
      description: `${marshal.name} wants a delver badge recovered from the local ruin as Charter proof.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: marshal.id,
      settlementId: ctx.giver.id,
      faction: 'roadwardens',
      guildId: 'roadwardens',
      minGuildRank: 2,
      stageIndex: 0,
      stages: [
        {
          id: 'badge',
          hint: `Recover a delver badge from the dungeon near ${ctx.giver.name}.`,
          require: 'item',
          itemDefId: 'delver_badge',
        },
        {
          id: 'return',
          hint: `Turn the badge in to ${marshal.name}.`,
          require: 'talk',
          talkNpcId: marshal.id,
          itemDefId: 'delver_badge',
          removeItem: true,
        },
      ],
      targetItemDefId: 'delver_badge',
      targetPlaceId: entrance.id,
      rewardGold: ctx.rng.int(60, 100),
      rewardRep: 8,
      rewardXp: 130,
      rewardSkills: { might: 1 },
      gossipKey: 'charter_fang',
      gossipLines: [`A Charter fang warrant hangs for the ruin near ${ctx.giver.name}.`],
    };
    entrance.hiddenItemUids.push(makeItem('delver_badge', ctx.items).uid);
    addTopics(marshal, q);
    return q;
  },
};

const charterRoadThreat: QuestTemplate = {
  id: 'charter_road_threat',
  title: 'Road Threat',
  kind: 'explore',
  weight: 2,
  range: 'local',
  requires: ['charter', 'outskirts'],
  build(ctx) {
    const marshal = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'marshal');
    const outskirts = placeWithTag(ctx.places, ctx.giver, 'outskirts');
    if (!marshal || !outskirts) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Road Threat',
      description: `${marshal.name} marks road danger beyond the last houses — walk the verge, note what moved the mileposts, then report. Clearing the threat is the warrant; steel is optional.`,
      kind: 'explore',
      status: 'available',
      giverNpcId: marshal.id,
      settlementId: ctx.giver.id,
      faction: 'roadwardens',
      guildId: 'roadwardens',
      minGuildRank: 2,
      stageIndex: 0,
      stages: [
        {
          id: 'scout',
          hint: `Scout the outskirts of ${ctx.giver.name} for road danger.`,
          require: 'place',
          placeId: outskirts.id,
        },
        {
          id: 'report',
          hint: `Report the cleared road threat to ${marshal.name}.`,
          require: 'talk',
          talkNpcId: marshal.id,
        },
      ],
      targetPlaceId: outskirts.id,
      rewardGold: ctx.rng.int(55, 90),
      rewardRep: 7,
      rewardXp: 120,
      rewardSkills: { survival: 1 },
      gossipKey: 'charter_threat',
      gossipLines: [`Road danger has the Charter posting warrants outside ${ctx.giver.name}.`],
    };
    addTopics(marshal, q);
    return q;
  },
};

const charterWardenIntel: QuestTemplate = {
  id: 'charter_warden_intel',
  title: 'Warden Warrant',
  kind: 'explore',
  weight: 1,
  range: 'local',
  requires: ['charter', 'dungeon'],
  build(ctx) {
    const marshal = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'marshal');
    const entranceId = ctx.giver.dungeonEntranceIds[0];
    const entrance = entranceId ? ctx.places[entranceId] : undefined;
    if (!marshal || !entrance) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Warden Warrant',
      description: `${marshal.name} offers a sealed Warden Warrant: survey the marked dungeon entrance and return. Night Market scrapers will not thank you.`,
      kind: 'explore',
      status: 'available',
      giverNpcId: marshal.id,
      settlementId: ctx.giver.id,
      faction: 'roadwardens',
      guildId: 'roadwardens',
      minGuildRank: 3,
      stageIndex: 0,
      stages: [
        {
          id: 'enter',
          hint: `Visit the dungeon entrance near ${ctx.giver.name} under Warden Warrant.`,
          require: 'place',
          placeId: entrance.id,
        },
        {
          id: 'report',
          hint: `Return the warrant report to ${marshal.name}.`,
          require: 'talk',
          talkNpcId: marshal.id,
        },
      ],
      targetPlaceId: entrance.id,
      rewardGold: ctx.rng.int(80, 130),
      rewardRep: 10,
      rewardXp: 160,
      rewardSkills: { lore: 1, survival: 1 },
      reputationEffects: [{ faction: 'thieves', delta: -3 }],
      completionFlags: { charter_route: true },
      deadlineDaysFromAccept: 6,
      deadlineFailFlags: { warden_warrant_late: true },
      gossipKey: 'charter_warden',
      gossipLines: [`A high Charter warrant concerns the ruin near ${ctx.giver.name}.`],
    };
    addTopics(marshal, q, {
      offerLabel: 'Take the Warden Warrant',
      offerKey: 'warden_warrant',
      minGuildRank: 3,
      requireStoryFlag: 'knows_wardens',
      gateFaction: 'roadwardens',
    });
    return q;
  },
};

const ledgerShortage: QuestTemplate = {
  id: 'ledger_shortage',
  title: 'Market Shortage',
  kind: 'fetch',
  weight: 2,
  range: 'local',
  requires: ['guild', 'market', 'outskirts'],
  build(ctx) {
    const factor = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'guild');
    const outskirts = placeWithTag(ctx.places, ctx.giver, 'outskirts');
    if (!factor || !outskirts) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Market Shortage',
      description: `${factor.name} is short a spice crate the market already paid for. Find it beyond the last houses and bring it to the Circle hall.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: factor.id,
      settlementId: ctx.giver.id,
      faction: 'merchants',
      guildId: 'merchants',
      minGuildRank: 1,
      stageIndex: 0,
      stages: [
        {
          id: 'find',
          hint: `Search the outskirts of ${ctx.giver.name} for the missing spice crate.`,
          require: 'item',
          itemDefId: 'spice_crate',
        },
        {
          id: 'return',
          hint: `Bring the crate to ${factor.name} at the guild hall.`,
          require: 'talk',
          talkNpcId: factor.id,
          itemDefId: 'spice_crate',
          removeItem: true,
        },
      ],
      targetItemDefId: 'spice_crate',
      rewardGold: ctx.rng.int(35, 60),
      rewardRep: 5,
      rewardXp: 80,
      rewardSkills: { guile: 1 },
      gossipKey: 'ledger_shortage',
      gossipLines: [`The market of ${ctx.giver.name} is short on spice, and the Circle is annoyed.`],
    };
    outskirts.hiddenItemUids.push(makeItem('spice_crate', ctx.items).uid);
    addTopics(factor, q);
    return q;
  },
};

const ledgerContractRun: QuestTemplate = {
  id: 'ledger_contract_run',
  title: 'Contract Run',
  kind: 'deliver',
  weight: 2,
  range: 'neighbor',
  requires: ['guild'],
  requiresTarget: ['inn'],
  build(ctx) {
    const factor = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'guild');
    const target = ctx.rng.pick(ctx.targets);
    if (!factor || !target) return null;
    const receiver =
      npcIn(ctx.npcs, ctx.places, target.id, 'guild') ??
      npcIn(ctx.npcs, ctx.places, target.id, 'innkeeper');
    if (!receiver) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Contract Run',
      description: `${factor.name} needs a countersigned Circle contract carried to ${receiver.name} in ${target.name}. Sealed, unread, on time.`,
      kind: 'deliver',
      status: 'available',
      giverNpcId: factor.id,
      settlementId: ctx.giver.id,
      faction: 'merchants',
      guildId: 'merchants',
      minGuildRank: 1,
      stageIndex: 0,
      stages: [
        {
          id: 'accept',
          hint: `Take the contract from ${factor.name} in ${ctx.giver.name}.`,
          require: 'none',
          grantItemDefId: 'circle_contract',
        },
        {
          id: 'deliver',
          hint: `Deliver it to ${receiver.name} in ${target.name}.`,
          require: 'talk',
          talkNpcId: receiver.id,
          itemDefId: 'circle_contract',
          removeItem: true,
        },
      ],
      targetItemDefId: 'circle_contract',
      deliverNpcId: receiver.id,
      rewardGold: ctx.rng.int(45, 75),
      rewardRep: 6,
      rewardXp: 95,
      rewardSkills: { guile: 1 },
      gossipKey: 'ledger_contract',
      gossipLines: [`A sealed Circle contract is bound for ${target.name}.`],
    };
    addTopics(factor, q);
    return q;
  },
};

const ledgerCaravanRecovery: QuestTemplate = {
  id: 'ledger_caravan_recovery',
  title: 'Caravan Recovery',
  kind: 'fetch',
  weight: 2,
  range: 'local',
  requires: ['guild', 'outskirts'],
  build(ctx) {
    const factor = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'guild');
    const outskirts = placeWithTag(ctx.places, ctx.giver, 'outskirts');
    if (!factor || !outskirts) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Caravan Recovery',
      description: `A Circle caravan stopped reporting outside ${ctx.giver.name}. Walk the verge, recover the manifest, and tell ${factor.name} what the cargo really was.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: factor.id,
      settlementId: ctx.giver.id,
      faction: 'merchants',
      guildId: 'merchants',
      minGuildRank: 1,
      stageIndex: 0,
      stages: [
        {
          id: 'walk',
          hint: `Reach the outskirts of ${ctx.giver.name}.`,
          require: 'place',
          placeId: outskirts.id,
        },
        {
          id: 'manifest',
          hint: 'Search the wreck for the caravan manifest.',
          require: 'item',
          itemDefId: 'caravan_manifest',
        },
        {
          id: 'return',
          hint: `Bring the manifest to ${factor.name}.`,
          require: 'talk',
          talkNpcId: factor.id,
          itemDefId: 'caravan_manifest',
          removeItem: true,
        },
      ],
      targetItemDefId: 'caravan_manifest',
      targetPlaceId: outskirts.id,
      rewardGold: ctx.rng.int(50, 80),
      rewardRep: 6,
      rewardXp: 110,
      rewardSkills: { survival: 1 },
      gossipKey: 'ledger_caravan',
      gossipLines: [`A Circle caravan went quiet on the road out of ${ctx.giver.name}.`],
    };
    outskirts.hiddenItemUids.push(makeItem('caravan_manifest', ctx.items).uid);
    addTopics(factor, q);
    return q;
  },
};

const ledgerForgedSeal: QuestTemplate = {
  id: 'ledger_forged_seal',
  title: 'Forged Seal',
  kind: 'fetch',
  weight: 2,
  range: 'local',
  requires: ['guild', 'market', 'outskirts'],
  build(ctx) {
    const factor = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'guild');
    const merchant = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'merchant');
    const outskirts = placeWithTag(ctx.places, ctx.giver, 'outskirts');
    if (!factor || !merchant || !outskirts) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Forged Seal',
      description: `Someone is stamping counterfeit Circle seals. ${factor.name} wants the die found — ask ${merchant.name} at the market first, then recover it quietly.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: factor.id,
      settlementId: ctx.giver.id,
      faction: 'merchants',
      guildId: 'merchants',
      minGuildRank: 2,
      stageIndex: 0,
      stages: [
        {
          id: 'tip',
          hint: `Ask ${merchant.name} at the ${ctx.giver.name} market who is buying stamped paper.`,
          require: 'talk',
          talkNpcId: merchant.id,
        },
        {
          id: 'seal',
          hint: `Recover the forged seal from the outskirts of ${ctx.giver.name}.`,
          require: 'item',
          itemDefId: 'forged_seal',
        },
        {
          id: 'return',
          hint: `Hand the forged seal to ${factor.name} — quietly.`,
          require: 'talk',
          talkNpcId: factor.id,
          itemDefId: 'forged_seal',
          removeItem: true,
        },
      ],
      targetItemDefId: 'forged_seal',
      rewardGold: ctx.rng.int(65, 105),
      rewardRep: 8,
      rewardXp: 130,
      rewardSkills: { guile: 1, lore: 1 },
      gossipKey: 'ledger_seal',
      gossipLines: [`Forged Circle seals are turning up around ${ctx.giver.name}.`],
    };
    outskirts.hiddenItemUids.push(makeItem('forged_seal', ctx.items).uid);
    addTopics(factor, q);
    return q;
  },
};

const ledgerDebtCollect: QuestTemplate = {
  id: 'ledger_debt_collect',
  title: 'Debt Notice',
  kind: 'deliver',
  weight: 2,
  range: 'neighbor',
  requires: ['guild'],
  requiresTarget: ['inn'],
  build(ctx) {
    const factor = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'guild');
    const target = ctx.rng.pick(ctx.targets);
    if (!factor || !target) return null;
    const debtor =
      npcIn(ctx.npcs, ctx.places, target.id, 'merchant') ??
      npcIn(ctx.npcs, ctx.places, target.id, 'innkeeper');
    if (!debtor) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Debt Notice',
      description: `${factor.name} wants a debt settled in ${target.name} without knives. Serve the notice on ${debtor.name}, take the marker, bring it home.`,
      kind: 'deliver',
      status: 'available',
      giverNpcId: factor.id,
      settlementId: ctx.giver.id,
      faction: 'merchants',
      guildId: 'merchants',
      minGuildRank: 2,
      stageIndex: 0,
      stages: [
        {
          id: 'serve',
          hint: `Speak with ${debtor.name} in ${target.name} and collect the debt marker.`,
          require: 'talk',
          talkNpcId: debtor.id,
          grantItemDefId: 'debt_marker',
        },
        {
          id: 'return',
          hint: `Return the marker to ${factor.name} in ${ctx.giver.name}.`,
          require: 'talk',
          talkNpcId: factor.id,
          itemDefId: 'debt_marker',
          removeItem: true,
        },
      ],
      targetItemDefId: 'debt_marker',
      deliverNpcId: debtor.id,
      rewardGold: ctx.rng.int(60, 100),
      rewardRep: 7,
      rewardXp: 125,
      rewardSkills: { guile: 1 },
      gossipKey: 'ledger_debt',
      gossipLines: [`The Circle is calling in a debt over in ${target.name}.`],
    };
    addTopics(factor, q);
    return q;
  },
};

/** Shared builder for the two rank-3 oath-ledger variants. */
function buildOathQuest(
  ctx: QuestBuildContext,
  variant: 'protect' | 'expose',
): Quest | null {
  const factor = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'guild');
  const entranceId = ctx.giver.dungeonEntranceIds[0];
  const site = entranceId
    ? ctx.places[entranceId]
    : placeWithTag(ctx.places, ctx.giver, 'outskirts');
  if (!factor || !site) return null;
  const protect = variant === 'protect';
  const q: Quest = {
    id: uid('quest'),
    title: protect ? 'Crown Contracts' : 'Oath Ledgers',
    description: protect
      ? `${factor.name} offers a Partner's errand: audit the sealed site and certify the crown contracts hold. The Circle keeps its books, the throne keeps its silence.`
      : `${factor.name} slides a second set of books across the desk: audit the sealed site and expose what the oath-ledgers actually purchased. The Circle will survive it. Some priests will not.`,
    kind: 'explore',
    status: 'available',
    giverNpcId: factor.id,
    settlementId: ctx.giver.id,
    faction: 'merchants',
    guildId: 'merchants',
    minGuildRank: 3,
    stageIndex: 0,
    stages: [
      {
        id: 'audit',
        hint: `Inspect the marked site near ${ctx.giver.name} (${site.name}).`,
        require: 'place',
        placeId: site.id,
      },
      {
        id: 'file',
        hint: `File your findings with ${factor.name}.`,
        require: 'talk',
        talkNpcId: factor.id,
      },
    ],
    targetPlaceId: site.id,
    rewardGold: ctx.rng.int(90, 140),
    rewardRep: protect ? 5 : 2,
    rewardXp: 170,
    rewardSkills: protect ? { lore: 1 } : { lore: 1, guile: 1 },
    reputationEffects: protect
      ? [
          { faction: 'temple', delta: 3 },
          { faction: 'thieves', delta: -5 },
        ]
      : [
          { faction: 'thieves', delta: 4 },
          { faction: 'temple', delta: -4 },
          { faction: 'hearth', delta: 2 },
        ],
    completionFlags: protect ? { circle_papers: true } : undefined,
    choiceGroup: 'ledger_truth',
    gossipKey: protect ? 'ledger_crown' : 'ledger_oath',
    gossipLines: [
      protect
        ? `The Circle in ${ctx.giver.name} is auditing crown contracts.`
        : `Someone in ${ctx.giver.name} has been reading the oath-ledgers aloud.`,
    ],
  };
  addTopics(factor, q, {
    offerLabel: protect ? 'Protect the crown contracts' : 'Expose the oath-ledgers',
    offerKey: protect ? 'oath_crown' : 'oath_expose',
    minGuildRank: 3,
    requireStoryFlag: 'knows_truth',
    gateFaction: 'merchants',
  });
  return q;
}

const ledgerOathBooks: QuestTemplate = {
  id: 'ledger_oath_books',
  title: 'Crown Contracts',
  kind: 'explore',
  weight: 1,
  range: 'local',
  requires: ['guild', 'outskirts'],
  build: (ctx) => buildOathQuest(ctx, 'protect'),
};

const ledgerOathExpose: QuestTemplate = {
  id: 'ledger_oath_expose',
  title: 'Oath Ledgers',
  kind: 'explore',
  weight: 1,
  range: 'local',
  requires: ['guild', 'outskirts'],
  build: (ctx) => buildOathQuest(ctx, 'expose'),
};

const nightPurse: QuestTemplate = {
  id: 'night_purse',
  title: 'A Purse That Walks',
  kind: 'fetch',
  weight: 2,
  range: 'local',
  requires: ['outskirts', 'market'],
  build(ctx) {
    const thief = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'thief');
    const market = placeWithTag(ctx.places, ctx.giver, 'market');
    if (!thief || !market) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'A Purse That Walks',
      description: `${thief.name} has a mark at the ${ctx.giver.name} market. Lift the planted purse from the stalls and bring it back — no fuss, no blade.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: thief.id,
      settlementId: ctx.giver.id,
      faction: 'thieves',
      guildId: 'thieves',
      minGuildRank: 1,
      stageIndex: 0,
      stages: [
        {
          id: 'lift',
          hint: `Lift the planted purse from the ${ctx.giver.name} market.`,
          require: 'item',
          itemDefId: 'lifted_purse',
        },
        {
          id: 'return',
          hint: `Slip the purse to ${thief.name} on the outskirts.`,
          require: 'talk',
          talkNpcId: thief.id,
          itemDefId: 'lifted_purse',
          removeItem: true,
        },
      ],
      targetItemDefId: 'lifted_purse',
      rewardGold: ctx.rng.int(35, 60),
      rewardRep: 5,
      rewardXp: 80,
      rewardSkills: { guile: 1 },
      gossipKey: 'night_purse',
      gossipLines: [`Someone at the ${ctx.giver.name} market keeps coming up a purse short.`],
    };
    market.hiddenItemUids.push(makeItem('lifted_purse', ctx.items).uid);
    addTopics(thief, q);
    return q;
  },
};

const nightContrabandRun: QuestTemplate = {
  id: 'night_contraband_run',
  title: 'Contraband Run',
  kind: 'deliver',
  weight: 2,
  range: 'neighbor',
  requires: ['outskirts'],
  requiresTarget: ['outskirts'],
  build(ctx) {
    const thief = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'thief');
    const target = ctx.rng.pick(ctx.targets);
    if (!thief || !target) return null;
    const receiver =
      npcIn(ctx.npcs, ctx.places, target.id, 'thief') ??
      npcIn(ctx.npcs, ctx.places, target.id, 'innkeeper');
    if (!receiver) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Contraband Run',
      description: `${thief.name} needs a sealed crate walked to ${receiver.name} in ${target.name}. Don't open it, don't get caught, don't ask what's inside.`,
      kind: 'deliver',
      status: 'available',
      giverNpcId: thief.id,
      settlementId: ctx.giver.id,
      faction: 'thieves',
      guildId: 'thieves',
      minGuildRank: 1,
      stageIndex: 0,
      stages: [
        {
          id: 'accept',
          hint: `Take the sealed crate from ${thief.name} in ${ctx.giver.name}.`,
          require: 'none',
          grantItemDefId: 'sealed_crate',
        },
        {
          id: 'deliver',
          hint: `Deliver the crate to ${receiver.name} in ${target.name}.`,
          require: 'talk',
          talkNpcId: receiver.id,
          itemDefId: 'sealed_crate',
          removeItem: true,
        },
      ],
      targetItemDefId: 'sealed_crate',
      deliverNpcId: receiver.id,
      rewardGold: ctx.rng.int(45, 75),
      rewardRep: 6,
      rewardXp: 95,
      rewardSkills: { guile: 1 },
      gossipKey: 'night_contraband',
      gossipLines: [`Unmarked crates are moving between ${ctx.giver.name} and ${target.name}.`],
    };
    addTopics(thief, q);
    return q;
  },
};

const nightFenceGoods: QuestTemplate = {
  id: 'night_fence_goods',
  title: 'Fence the Goods',
  kind: 'fetch',
  weight: 2,
  range: 'local',
  requires: ['outskirts'],
  build(ctx) {
    const thief = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'thief');
    const outskirts = placeWithTag(ctx.places, ctx.giver, 'outskirts');
    if (!thief || !outskirts) return null;
    const tipster =
      npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'merchant') ??
      npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'innkeeper');
    if (!tipster) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Fence the Goods',
      description: `${thief.name} has silver to move but needs to know who's buying. Ask ${tipster.name} in ${ctx.giver.name}, then recover the stash from the outskirts and bring it back.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: thief.id,
      settlementId: ctx.giver.id,
      faction: 'thieves',
      guildId: 'thieves',
      minGuildRank: 1,
      stageIndex: 0,
      stages: [
        {
          id: 'tip',
          hint: `Ask ${tipster.name} in ${ctx.giver.name} who is buying quiet silver.`,
          require: 'talk',
          talkNpcId: tipster.id,
        },
        {
          id: 'recover',
          hint: `Recover the fenced silver from the outskirts of ${ctx.giver.name}.`,
          require: 'item',
          itemDefId: 'fenced_silver',
        },
        {
          id: 'return',
          hint: `Bring the silver to ${thief.name}.`,
          require: 'talk',
          talkNpcId: thief.id,
          itemDefId: 'fenced_silver',
          removeItem: true,
        },
      ],
      targetItemDefId: 'fenced_silver',
      rewardGold: ctx.rng.int(50, 80),
      rewardRep: 6,
      rewardXp: 110,
      rewardSkills: { guile: 1 },
      gossipKey: 'night_fence',
      gossipLines: [`Someone in ${ctx.giver.name} is quietly asking who buys unmarked silver.`],
    };
    outskirts.hiddenItemUids.push(makeItem('fenced_silver', ctx.items).uid);
    addTopics(thief, q);
    return q;
  },
};

const nightForgedPapers: QuestTemplate = {
  id: 'night_forged_papers',
  title: 'Forged Papers',
  kind: 'fetch',
  weight: 2,
  range: 'local',
  requires: ['outskirts', 'guild'],
  build(ctx) {
    const thief = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'thief');
    const site =
      placeWithTag(ctx.places, ctx.giver, 'guild') ??
      placeWithTag(ctx.places, ctx.giver, 'market');
    if (!thief || !site) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Forged Papers',
      description: `${thief.name} wants a set of forged writs someone stashed inside ${site.name}. Walk in like you belong, lift the papers, walk out the same way.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: thief.id,
      settlementId: ctx.giver.id,
      faction: 'thieves',
      guildId: 'thieves',
      minGuildRank: 2,
      stageIndex: 0,
      stages: [
        {
          id: 'lift',
          hint: `Recover the forged papers from ${site.name} in ${ctx.giver.name}.`,
          require: 'item',
          itemDefId: 'forged_papers',
        },
        {
          id: 'return',
          hint: `Hand the papers to ${thief.name} — quietly.`,
          require: 'talk',
          talkNpcId: thief.id,
          itemDefId: 'forged_papers',
          removeItem: true,
        },
      ],
      targetItemDefId: 'forged_papers',
      targetPlaceId: site.id,
      rewardGold: ctx.rng.int(65, 105),
      rewardRep: 8,
      rewardXp: 130,
      rewardSkills: { guile: 1, lore: 1 },
      gossipKey: 'night_papers',
      gossipLines: [`Forged writs are said to be stashed somewhere in ${ctx.giver.name}.`],
    };
    site.hiddenItemUids.push(makeItem('forged_papers', ctx.items).uid);
    addTopics(thief, q);
    return q;
  },
};

const nightListenPost: QuestTemplate = {
  id: 'night_listen_post',
  title: 'Listen Post',
  kind: 'explore',
  weight: 1,
  range: 'local',
  requires: ['outskirts'],
  build(ctx) {
    const thief = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'thief');
    const outskirts = placeWithTag(ctx.places, ctx.giver, 'outskirts');
    if (!thief || !outskirts) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Listen Post',
      description: `${thief.name} wants ears on the ${ctx.giver.name} outskirts — who comes, who goes, who pays. Sit the listen post, then bring back what you heard.`,
      kind: 'explore',
      status: 'available',
      giverNpcId: thief.id,
      settlementId: ctx.giver.id,
      faction: 'thieves',
      guildId: 'thieves',
      minGuildRank: 2,
      stageIndex: 0,
      stages: [
        {
          id: 'listen',
          hint: `Sit the listen post on the outskirts of ${ctx.giver.name}.`,
          require: 'place',
          placeId: outskirts.id,
        },
        {
          id: 'report',
          hint: `Report what you heard to ${thief.name}.`,
          require: 'talk',
          talkNpcId: thief.id,
        },
      ],
      targetPlaceId: outskirts.id,
      rewardGold: ctx.rng.int(55, 90),
      rewardRep: 7,
      rewardXp: 120,
      rewardSkills: { guile: 1, survival: 1 },
      gossipKey: 'night_listen',
      gossipLines: [`The Night Market is keeping ears on the roads out of ${ctx.giver.name}.`],
    };
    addTopics(thief, q);
    return q;
  },
};

/** Shared builder for the two rank-3 warden-map variants. */
function buildWardenChoice(
  ctx: QuestBuildContext,
  variant: 'sell' | 'cut',
): Quest | null {
  const thief = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'thief');
  const entranceId = ctx.giver.dungeonEntranceIds[0];
  const site = entranceId
    ? ctx.places[entranceId]
    : placeWithTag(ctx.places, ctx.giver, 'outskirts');
  if (!thief || !site) return null;
  const sell = variant === 'sell';
  const q: Quest = {
    id: uid('quest'),
    title: sell ? 'Sell the Warden Maps' : 'Cut Charter Throats',
    description: sell
      ? `${thief.name} has a buyer for Charter patrol maps. Case the marked site, confirm the routes, and bring the maps back to sell. The Roadwardens will not forgive it.`
      : `${thief.name} slides a knife-list across the crate: the warrants against the Market die where they're served. Case the marked site, and come back to end the paperwork the bloody way.`,
    kind: 'explore',
    status: 'available',
    giverNpcId: thief.id,
    settlementId: ctx.giver.id,
    faction: 'thieves',
    guildId: 'thieves',
    minGuildRank: 3,
    stageIndex: 0,
    stages: [
      {
        id: 'case',
        hint: `Case the marked site near ${ctx.giver.name} (${site.name}).`,
        require: 'place',
        placeId: site.id,
      },
      {
        id: 'return',
        hint: `Return to ${thief.name} to finish the job.`,
        require: 'talk',
        talkNpcId: thief.id,
      },
    ],
    targetPlaceId: site.id,
    rewardGold: sell ? ctx.rng.int(100, 150) : ctx.rng.int(90, 135),
    rewardRep: sell ? 8 : 10,
    rewardXp: 170,
    rewardSkills: sell ? { guile: 1, lore: 1 } : { guile: 1 },
    reputationEffects: sell
      ? [
          { faction: 'roadwardens', delta: -5 },
          { faction: 'merchants', delta: 2 },
        ]
      : [
          { faction: 'roadwardens', delta: -8 },
          { faction: 'merchants', delta: -3 },
          { faction: 'hearth', delta: 2 },
        ],
    completionFlags: sell ? undefined : { night_infiltration: true },
    choiceGroup: 'night_warden',
    gossipKey: sell ? 'night_warden_maps' : 'night_cut_charter',
    gossipLines: [
      sell
        ? `Charter patrol maps are said to be for sale out of ${ctx.giver.name}.`
        : `Someone in ${ctx.giver.name} means to make Charter warrants disappear — permanently.`,
    ],
  };
  addTopics(thief, q, {
    offerLabel: sell ? 'Sell the warden maps' : 'Cut Charter throats',
    offerKey: sell ? 'sell_warden_maps' : 'cut_charter_throats',
    minGuildRank: 3,
    requireStoryFlag: 'knows_wardens',
    gateFaction: 'thieves',
  });
  return q;
}

const nightWardenMaps: QuestTemplate = {
  id: 'night_warden_maps',
  title: 'Sell the Warden Maps',
  kind: 'explore',
  weight: 1,
  range: 'local',
  requires: ['outskirts'],
  build: (ctx) => buildWardenChoice(ctx, 'sell'),
};

const nightCutCharter: QuestTemplate = {
  id: 'night_cut_charter',
  title: 'Cut Charter Throats',
  kind: 'explore',
  weight: 1,
  range: 'local',
  requires: ['outskirts'],
  build: (ctx) => buildWardenChoice(ctx, 'cut'),
};

function hearthGiver(ctx: QuestBuildContext): Npc | undefined {
  return (
    npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'innkeeper') ??
    npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'resident')
  );
}

const hearthMissingHand: QuestTemplate = {
  id: 'hearth_missing_hand',
  title: 'Missing Hand',
  kind: 'explore',
  weight: 2,
  range: 'local',
  requires: ['inn'],
  build(ctx) {
    const giver = hearthGiver(ctx);
    const site =
      placeWithTag(ctx.places, ctx.giver, 'residential') ??
      placeWithTag(ctx.places, ctx.giver, 'outskirts') ??
      placeWithTag(ctx.places, ctx.giver, 'inn');
    if (!giver || !site) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Missing Hand',
      description: `${giver.name} of the Hearth League needs word of a worker who never came home. Walk ${site.name}, bring news back to the fire.`,
      kind: 'explore',
      status: 'available',
      giverNpcId: giver.id,
      settlementId: ctx.giver.id,
      faction: 'hearth',
      guildId: 'hearth',
      minGuildRank: 1,
      stageIndex: 0,
      stages: [
        {
          id: 'seek',
          hint: `Look for the missing worker at ${site.name} in ${ctx.giver.name}.`,
          require: 'place',
          placeId: site.id,
        },
        {
          id: 'report',
          hint: `Bring word back to ${giver.name}.`,
          require: 'talk',
          talkNpcId: giver.id,
        },
      ],
      targetPlaceId: site.id,
      rewardGold: ctx.rng.int(30, 55),
      rewardRep: 5,
      rewardXp: 75,
      rewardSkills: { survival: 1 },
      gossipKey: 'hearth_missing',
      gossipLines: [`A worker has gone missing from ${ctx.giver.name}, and the Hearth League is asking quietly.`],
    };
    addTopics(giver, q);
    return q;
  },
};

const hearthToolRun: QuestTemplate = {
  id: 'hearth_tool_run',
  title: 'Tool Run',
  kind: 'deliver',
  weight: 2,
  range: 'neighbor',
  requires: ['inn'],
  requiresTarget: ['inn'],
  build(ctx) {
    const giver = hearthGiver(ctx);
    const target = ctx.rng.pick(ctx.targets);
    if (!giver || !target) return null;
    const receiver =
      npcIn(ctx.npcs, ctx.places, target.id, 'innkeeper') ??
      npcIn(ctx.npcs, ctx.places, target.id, 'resident');
    if (!receiver) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Tool Run',
      description: `${giver.name} needs a tool bundle walked to ${receiver.name} in ${target.name}. Lodge kin still work with their hands — get the nails there before payday.`,
      kind: 'deliver',
      status: 'available',
      giverNpcId: giver.id,
      settlementId: ctx.giver.id,
      faction: 'hearth',
      guildId: 'hearth',
      minGuildRank: 1,
      stageIndex: 0,
      stages: [
        {
          id: 'accept',
          hint: `Take the tool bundle from ${giver.name} in ${ctx.giver.name}.`,
          require: 'none',
          grantItemDefId: 'tool_bundle',
        },
        {
          id: 'deliver',
          hint: `Deliver it to ${receiver.name} in ${target.name}.`,
          require: 'talk',
          talkNpcId: receiver.id,
          itemDefId: 'tool_bundle',
          removeItem: true,
        },
      ],
      targetItemDefId: 'tool_bundle',
      deliverNpcId: receiver.id,
      rewardGold: ctx.rng.int(40, 70),
      rewardRep: 6,
      rewardXp: 90,
      rewardSkills: { survival: 1 },
      gossipKey: 'hearth_tools',
      gossipLines: [`Lodge tools are bound for ${target.name}.`],
    };
    addTopics(giver, q);
    return q;
  },
};

const hearthFeastSupplies: QuestTemplate = {
  id: 'hearth_feast_supplies',
  title: 'Feast Supplies',
  kind: 'fetch',
  weight: 2,
  range: 'local',
  requires: ['inn'],
  build(ctx) {
    const giver = hearthGiver(ctx);
    const site =
      placeWithTag(ctx.places, ctx.giver, 'market') ?? placeWithTag(ctx.places, ctx.giver, 'inn');
    if (!giver || !site) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Feast Supplies',
      description: `${giver.name} is short a feast basket for neighbors who cannot pay. Recover it from ${site.name} and bring it home to the lodge table.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: giver.id,
      settlementId: ctx.giver.id,
      faction: 'hearth',
      guildId: 'hearth',
      minGuildRank: 1,
      stageIndex: 0,
      stages: [
        {
          id: 'find',
          hint: `Recover the feast basket from ${site.name} in ${ctx.giver.name}.`,
          require: 'item',
          itemDefId: 'feast_basket',
        },
        {
          id: 'return',
          hint: `Bring the basket to ${giver.name}.`,
          require: 'talk',
          talkNpcId: giver.id,
          itemDefId: 'feast_basket',
          removeItem: true,
        },
      ],
      targetItemDefId: 'feast_basket',
      rewardGold: ctx.rng.int(35, 60),
      rewardRep: 5,
      rewardXp: 80,
      rewardSkills: { survival: 1 },
      gossipKey: 'hearth_feast',
      gossipLines: [`The Hearth League in ${ctx.giver.name} is short on feast supplies.`],
    };
    site.hiddenItemUids.push(makeItem('feast_basket', ctx.items).uid);
    addTopics(giver, q);
    return q;
  },
};

const hearthMutualAid: QuestTemplate = {
  id: 'hearth_mutual_aid',
  title: 'Mutual Aid',
  kind: 'deliver',
  weight: 2,
  range: 'neighbor',
  requires: ['inn'],
  requiresTarget: ['inn'],
  build(ctx) {
    const giver = hearthGiver(ctx);
    const target = ctx.rng.pick(ctx.targets);
    if (!giver || !target) return null;
    const receiver = npcIn(ctx.npcs, ctx.places, target.id, 'innkeeper');
    if (!receiver) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Mutual Aid',
      description: `${giver.name} packed an aid parcel for the lodge in ${target.name}. Carry it to ${receiver.name} — bandages, rations, and a chalk note.`,
      kind: 'deliver',
      status: 'available',
      giverNpcId: giver.id,
      settlementId: ctx.giver.id,
      faction: 'hearth',
      guildId: 'hearth',
      minGuildRank: 1,
      stageIndex: 0,
      stages: [
        {
          id: 'accept',
          hint: `Take the aid parcel from ${giver.name} in ${ctx.giver.name}.`,
          require: 'none',
          grantItemDefId: 'aid_parcel',
        },
        {
          id: 'deliver',
          hint: `Deliver it to ${receiver.name} in ${target.name}.`,
          require: 'talk',
          talkNpcId: receiver.id,
          itemDefId: 'aid_parcel',
          removeItem: true,
        },
      ],
      targetItemDefId: 'aid_parcel',
      deliverNpcId: receiver.id,
      rewardGold: ctx.rng.int(45, 75),
      rewardRep: 6,
      rewardXp: 95,
      rewardSkills: { survival: 1 },
      gossipKey: 'hearth_aid',
      gossipLines: [`Mutual-aid parcels are moving between ${ctx.giver.name} and ${target.name}.`],
    };
    addTopics(giver, q);
    return q;
  },
};

const hearthStrikeTalk: QuestTemplate = {
  id: 'hearth_strike_talk',
  title: 'Strike Talk',
  kind: 'explore',
  weight: 2,
  range: 'local',
  requires: ['inn'],
  build(ctx) {
    const giver = hearthGiver(ctx);
    if (!giver) return null;
    const tipster =
      npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'blacksmith') ??
      npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'merchant') ??
      npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'resident');
    if (!tipster || tipster.id === giver.id) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Strike Talk',
      description: `Workers in ${ctx.giver.name} are talking walkout. ${giver.name} wants you to hear ${tipster.name} out, then bring the mediation word home — no knives, no warrants.`,
      kind: 'explore',
      status: 'available',
      giverNpcId: giver.id,
      settlementId: ctx.giver.id,
      faction: 'hearth',
      guildId: 'hearth',
      minGuildRank: 2,
      stageIndex: 0,
      stages: [
        {
          id: 'listen',
          hint: `Speak with ${tipster.name} in ${ctx.giver.name} about the strike talk.`,
          require: 'talk',
          talkNpcId: tipster.id,
        },
        {
          id: 'report',
          hint: `Report back to ${giver.name}.`,
          require: 'talk',
          talkNpcId: giver.id,
        },
      ],
      rewardGold: ctx.rng.int(55, 90),
      rewardRep: 7,
      rewardXp: 120,
      rewardSkills: { guile: 1, survival: 1 },
      gossipKey: 'hearth_strike',
      gossipLines: [`Strike talk is simmering among workers in ${ctx.giver.name}.`],
    };
    addTopics(giver, q);
    return q;
  },
};

/** Shared builder for the two rank-3 Quiet Sickness variants. */
function buildQuietSicknessChoice(
  ctx: QuestBuildContext,
  variant: 'shelter' | 'quiet',
): Quest | null {
  const giver = hearthGiver(ctx);
  const site =
    placeWithTag(ctx.places, ctx.giver, 'residential') ??
    placeWithTag(ctx.places, ctx.giver, 'outskirts') ??
    placeWithTag(ctx.places, ctx.giver, 'inn');
  if (!giver || !site) return null;
  const shelter = variant === 'shelter';
  const q: Quest = {
    id: uid('quest'),
    title: shelter ? 'Shelter the Sick' : 'Keep the Lodge Quiet',
    description: shelter
      ? `${giver.name} wants the lodge doors open for dig-road sick and tired workers. Walk ${site.name}, see who needs a cot, and come back ready to keep the fire lit. The Temple will thank you; the Charter may not.`
      : `${giver.name} slides a quieter word: keep Quiet Sickness talk off the floor. Walk ${site.name}, send diggers on, and bring word that the lodge stayed calm for coin.`,
    kind: 'explore',
    status: 'available',
    giverNpcId: giver.id,
    settlementId: ctx.giver.id,
    faction: 'hearth',
    guildId: 'hearth',
    minGuildRank: 3,
    stageIndex: 0,
    stages: [
      {
        id: 'walk',
        hint: `Visit ${site.name} near ${ctx.giver.name}.`,
        require: 'place',
        placeId: site.id,
      },
      {
        id: 'return',
        hint: `Return to ${giver.name} to finish the lodge's choice.`,
        require: 'talk',
        talkNpcId: giver.id,
      },
    ],
    targetPlaceId: site.id,
    rewardGold: shelter ? ctx.rng.int(85, 130) : ctx.rng.int(90, 140),
    rewardRep: shelter ? 10 : 6,
    rewardXp: 160,
    rewardSkills: shelter ? { survival: 1, lore: 1 } : { guile: 1 },
    reputationEffects: shelter
      ? [
          { faction: 'temple', delta: 2 },
          { faction: 'roadwardens', delta: -2 },
        ]
      : [
          { faction: 'merchants', delta: 3 },
          { faction: 'temple', delta: -2 },
          { faction: 'thieves', delta: 1 },
        ],
    completionFlags: shelter ? { hearth_shelter: true } : undefined,
    choiceGroup: 'hearth_sickness',
    gossipKey: shelter ? 'hearth_shelter' : 'hearth_quiet',
    gossipLines: [
      shelter
        ? `The Hearth League in ${ctx.giver.name} is opening doors to the dig-road sick.`
        : `Someone in ${ctx.giver.name} wants Quiet Sickness talk kept off the lodge floor.`,
    ],
  };
  addTopics(giver, q, {
    offerLabel: shelter ? 'Shelter the sick' : 'Keep the lodge quiet',
    offerKey: shelter ? 'shelter_the_sick' : 'keep_lodge_quiet',
    minGuildRank: 3,
    requireStoryFlag: 'heard_dig',
    gateFaction: 'hearth',
  });
  return q;
}

const hearthOpenDoors: QuestTemplate = {
  id: 'hearth_open_doors',
  title: 'Shelter the Sick',
  kind: 'explore',
  weight: 1,
  range: 'local',
  requires: ['inn'],
  build: (ctx) => buildQuietSicknessChoice(ctx, 'shelter'),
};

const hearthKeepQuiet: QuestTemplate = {
  id: 'hearth_keep_quiet',
  title: 'Keep the Lodge Quiet',
  kind: 'explore',
  weight: 1,
  range: 'local',
  requires: ['inn'],
  build: (ctx) => buildQuietSicknessChoice(ctx, 'quiet'),
};

const sunburstMercy: QuestTemplate = {
  id: 'sunburst_mercy',
  title: 'Mercy Visit',
  kind: 'explore',
  weight: 2,
  range: 'local',
  requires: ['temple', 'inn'],
  build(ctx) {
    const priest = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'priest');
    const innkeeper = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'innkeeper');
    if (!priest || !innkeeper) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Mercy Visit',
      description: `${priest.name} asks you to look in on the weary at the inn — speak with ${innkeeper.name}, then return with word of who needs the light.`,
      kind: 'explore',
      status: 'available',
      giverNpcId: priest.id,
      settlementId: ctx.giver.id,
      faction: 'temple',
      guildId: 'temple',
      minGuildRank: 1,
      stageIndex: 0,
      stages: [
        {
          id: 'visit',
          hint: `Speak with ${innkeeper.name} at the ${ctx.giver.name} inn.`,
          require: 'talk',
          talkNpcId: innkeeper.id,
        },
        {
          id: 'report',
          hint: `Report the mercy visit to ${priest.name}.`,
          require: 'talk',
          talkNpcId: priest.id,
        },
      ],
      rewardGold: ctx.rng.int(25, 45),
      rewardRep: 5,
      rewardXp: 70,
      rewardSkills: { lore: 1 },
      gossipKey: 'sunburst_mercy',
      gossipLines: [`The Sunburst Temple is sending mercy visits through the inn of ${ctx.giver.name}.`],
    };
    addTopics(priest, q);
    return q;
  },
};

const sunburstPilgrimRun: QuestTemplate = {
  id: 'sunburst_pilgrim_run',
  title: 'Pilgrim Seal',
  kind: 'deliver',
  weight: 2,
  range: 'neighbor',
  requires: ['temple'],
  requiresTarget: ['temple'],
  build(ctx) {
    const priest = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'priest');
    const target = ctx.rng.pick(ctx.targets);
    const other = target ? npcIn(ctx.npcs, ctx.places, target.id, 'priest') : undefined;
    if (!priest || !target || !other) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Pilgrim Seal',
      description: `${priest.name} needs a sunburst seal carried to ${other.name} in ${target.name}. Leave it unread; the light will know its own.`,
      kind: 'deliver',
      status: 'available',
      giverNpcId: priest.id,
      settlementId: ctx.giver.id,
      faction: 'temple',
      guildId: 'temple',
      minGuildRank: 1,
      stageIndex: 0,
      stages: [
        {
          id: 'accept',
          hint: `Take the sunburst seal from ${priest.name} in ${ctx.giver.name}.`,
          require: 'none',
          grantItemDefId: 'sunburst_seal',
        },
        {
          id: 'deliver',
          hint: `Deliver it to ${other.name} in ${target.name}.`,
          require: 'talk',
          talkNpcId: other.id,
          itemDefId: 'sunburst_seal',
          removeItem: true,
        },
      ],
      targetItemDefId: 'sunburst_seal',
      deliverNpcId: other.id,
      rewardGold: ctx.rng.int(40, 70),
      rewardRep: 6,
      rewardXp: 95,
      rewardSkills: { lore: 1 },
      gossipKey: 'sunburst_pilgrim',
      gossipLines: [`A pilgrim seal is bound from ${ctx.giver.name} to ${target.name}.`],
    };
    addTopics(priest, q);
    return q;
  },
};

const sunburstRelicWatch: QuestTemplate = {
  id: 'sunburst_relic_watch',
  title: 'Relic Watch',
  kind: 'explore',
  weight: 2,
  range: 'local',
  requires: ['temple', 'outskirts'],
  build(ctx) {
    const priest = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'priest');
    const outskirts = placeWithTag(ctx.places, ctx.giver, 'outskirts');
    if (!priest || !outskirts) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Relic Watch',
      description: `${priest.name} wants eyes on the verge beyond ${ctx.giver.name} — walk the outskirts, note what disturbs the roadside shrines, and report.`,
      kind: 'explore',
      status: 'available',
      giverNpcId: priest.id,
      settlementId: ctx.giver.id,
      faction: 'temple',
      guildId: 'temple',
      minGuildRank: 1,
      stageIndex: 0,
      stages: [
        {
          id: 'walk',
          hint: `Visit the outskirts of ${ctx.giver.name}.`,
          require: 'place',
          placeId: outskirts.id,
        },
        {
          id: 'report',
          hint: `Return your watch report to ${priest.name}.`,
          require: 'talk',
          talkNpcId: priest.id,
        },
      ],
      targetPlaceId: outskirts.id,
      rewardGold: ctx.rng.int(35, 55),
      rewardRep: 5,
      rewardXp: 85,
      rewardSkills: { survival: 1 },
      gossipKey: 'sunburst_watch',
      gossipLines: [`Temple eyes are watching the roads outside ${ctx.giver.name}.`],
    };
    addTopics(priest, q);
    return q;
  },
};

const sunburstCorruptedShrine: QuestTemplate = {
  id: 'sunburst_corrupted_shrine',
  title: 'Corrupted Shrine',
  kind: 'fetch',
  weight: 2,
  range: 'local',
  requires: ['temple', 'outskirts'],
  build(ctx) {
    const priest = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'priest');
    const outskirts = placeWithTag(ctx.places, ctx.giver, 'outskirts');
    if (!priest || !outskirts) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Corrupted Shrine',
      description: `Ash is gathering on a roadside sunburst outside ${ctx.giver.name}. ${priest.name} wants a sample of the corrupted ash brought back for the order.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: priest.id,
      settlementId: ctx.giver.id,
      faction: 'temple',
      guildId: 'temple',
      minGuildRank: 2,
      stageIndex: 0,
      stages: [
        {
          id: 'ash',
          hint: `Gather corrupted ash from the outskirts of ${ctx.giver.name}.`,
          require: 'item',
          itemDefId: 'corrupted_ash',
        },
        {
          id: 'return',
          hint: `Bring the ash to ${priest.name}.`,
          require: 'talk',
          talkNpcId: priest.id,
          itemDefId: 'corrupted_ash',
          removeItem: true,
        },
      ],
      targetItemDefId: 'corrupted_ash',
      rewardGold: ctx.rng.int(55, 90),
      rewardRep: 8,
      rewardXp: 125,
      rewardSkills: { lore: 1, survival: 1 },
      gossipKey: 'sunburst_ash',
      gossipLines: [`Corrupted ash has been found on shrines near ${ctx.giver.name}.`],
    };
    outskirts.hiddenItemUids.push(makeItem('corrupted_ash', ctx.items).uid);
    addTopics(priest, q);
    return q;
  },
};

const sunburstArchiveGloss: QuestTemplate = {
  id: 'sunburst_archive_gloss',
  title: 'Archive Gloss',
  kind: 'fetch',
  weight: 2,
  range: 'local',
  requires: ['temple'],
  build(ctx) {
    const priest = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'priest');
    const templePlace = placeWithTag(ctx.places, ctx.giver, 'temple');
    if (!priest || !templePlace) return null;
    const q: Quest = {
      id: uid('quest'),
      title: 'Archive Gloss',
      description: `${priest.name} needs a torn archive scrap recovered from the temple shelves and glossed before the hierarchy seals another door.`,
      kind: 'fetch',
      status: 'available',
      giverNpcId: priest.id,
      settlementId: ctx.giver.id,
      faction: 'temple',
      guildId: 'temple',
      minGuildRank: 2,
      stageIndex: 0,
      stages: [
        {
          id: 'scrap',
          hint: `Search the temple of ${ctx.giver.name} for an archive scrap.`,
          require: 'item',
          itemDefId: 'archive_scrap',
        },
        {
          id: 'return',
          hint: `Return the scrap to ${priest.name} for glossing.`,
          require: 'talk',
          talkNpcId: priest.id,
          itemDefId: 'archive_scrap',
          removeItem: true,
        },
      ],
      targetItemDefId: 'archive_scrap',
      rewardGold: ctx.rng.int(50, 85),
      rewardRep: 7,
      rewardXp: 120,
      rewardSkills: { lore: 1 },
      gossipKey: 'sunburst_archive',
      gossipLines: [`Someone has been sorting sealed archive scraps in ${ctx.giver.name}.`],
    };
    templePlace.hiddenItemUids.push(makeItem('archive_scrap', ctx.items).uid);
    addTopics(priest, q);
    return q;
  },
};

function buildHierarchyQuest(
  ctx: QuestBuildContext,
  variant: 'hierarchy' | 'fugitive',
): Quest | null {
  const priest = npcIn(ctx.npcs, ctx.places, ctx.giver.id, 'priest');
  const entranceId = ctx.giver.dungeonEntranceIds[0];
  const site = entranceId
    ? ctx.places[entranceId]
    : placeWithTag(ctx.places, ctx.giver, 'outskirts');
  if (!priest || !site) return null;
  const hierarchy = variant === 'hierarchy';
  const q: Quest = {
    id: uid('quest'),
    title: hierarchy ? 'Temple Hierarchy' : 'Fugitive Scribe',
    description: hierarchy
      ? `${priest.name} offers a Vowkeeper's errand: stand with the hierarchy. Inspect the marked site and certify that sealed oaths must remain sealed.`
      : `${priest.name} lowers their voice: aid the fugitive scribe's truth. Inspect the marked site and carry word that some seals hide chains, not light.`,
    kind: 'explore',
    status: 'available',
    giverNpcId: priest.id,
    settlementId: ctx.giver.id,
    faction: 'temple',
    guildId: 'temple',
    minGuildRank: 3,
    stageIndex: 0,
    stages: [
      {
        id: 'inspect',
        hint: `Inspect the marked site near ${ctx.giver.name} (${site.name}).`,
        require: 'place',
        placeId: site.id,
      },
      {
        id: 'return',
        hint: `Return to ${priest.name} with your choice made.`,
        require: 'talk',
        talkNpcId: priest.id,
      },
    ],
    targetPlaceId: site.id,
    rewardGold: ctx.rng.int(90, 140),
    rewardRep: hierarchy ? 8 : 3,
    rewardXp: 170,
    rewardSkills: hierarchy ? { lore: 1 } : { lore: 1, guile: 1 },
    reputationEffects: hierarchy
      ? [
          { faction: 'merchants', delta: 3 },
          { faction: 'thieves', delta: -5 },
        ]
      : [
          { faction: 'thieves', delta: 3 },
          { faction: 'merchants', delta: -3 },
          { faction: 'hearth', delta: 3 },
        ],
    completionFlags: hierarchy ? undefined : { temple_oath_lore: true },
    choiceGroup: 'temple_truth',
    gossipKey: hierarchy ? 'sunburst_hierarchy' : 'sunburst_fugitive',
    gossipLines: [
      hierarchy
        ? `The Temple hierarchy in ${ctx.giver.name} is reinforcing sealed oaths.`
        : `Someone in ${ctx.giver.name} is speaking for a fugitive scribe.`,
    ],
  };
  addTopics(priest, q, {
    offerLabel: hierarchy ? 'Stand with the hierarchy' : 'Aid the fugitive scribe',
    offerKey: hierarchy ? 'temple_hierarchy' : 'temple_fugitive',
    minGuildRank: 3,
    requireStoryFlag: 'knows_truth',
    gateFaction: 'temple',
  });
  return q;
}

const sunburstHierarchy: QuestTemplate = {
  id: 'sunburst_hierarchy',
  title: 'Temple Hierarchy',
  kind: 'explore',
  weight: 1,
  range: 'local',
  requires: ['temple', 'outskirts'],
  build: (ctx) => buildHierarchyQuest(ctx, 'hierarchy'),
};

const sunburstFugitive: QuestTemplate = {
  id: 'sunburst_fugitive',
  title: 'Fugitive Scribe',
  kind: 'explore',
  weight: 1,
  range: 'local',
  requires: ['temple', 'outskirts'],
  build: (ctx) => buildHierarchyQuest(ctx, 'fugitive'),
};

export const QUEST_CATALOG: QuestTemplate[] = [
  missingLedger,
  relicShard,
  clearDepths,
  quietErrand,
  innRumor,
  templeBlessing,
  houseTrinket,
  guildDispatchNeighbor,
  templeLetterNeighbor,
  remoteRecovery,
  hamletToParent,
  smithOrder,
  herbalOffering,
  mourningKeepsake,
  guardPatrol,
  guildTokenRun,
  beastHideBounty,
  graveOffering,
  smithNails,
  pilgrimBadgeReturn,
  charterPatrol,
  charterEscortNotice,
  charterRuinSurvey,
  charterFangWarrant,
  charterRoadThreat,
  charterWardenIntel,
  ledgerShortage,
  ledgerContractRun,
  ledgerCaravanRecovery,
  ledgerForgedSeal,
  ledgerDebtCollect,
  ledgerOathBooks,
  ledgerOathExpose,
  nightPurse,
  nightContrabandRun,
  nightFenceGoods,
  nightForgedPapers,
  nightListenPost,
  nightWardenMaps,
  nightCutCharter,
  hearthMissingHand,
  hearthToolRun,
  hearthFeastSupplies,
  hearthMutualAid,
  hearthStrikeTalk,
  hearthOpenDoors,
  hearthKeepQuiet,
  sunburstMercy,
  sunburstPilgrimRun,
  sunburstRelicWatch,
  sunburstCorruptedShrine,
  sunburstArchiveGloss,
  sunburstHierarchy,
  sunburstFugitive,
];

const CHARTER_TEMPLATE_IDS = new Set([
  'charter_patrol',
  'charter_escort_notice',
  'charter_ruin_survey',
  'charter_fang_warrant',
  'charter_road_threat',
  'charter_warden_intel',
]);

const LEDGER_TEMPLATE_IDS = new Set([
  'ledger_shortage',
  'ledger_contract_run',
  'ledger_caravan_recovery',
  'ledger_forged_seal',
  'ledger_debt_collect',
  'ledger_oath_books',
  'ledger_oath_expose',
]);

const NIGHT_MARKET_TEMPLATE_IDS = new Set([
  'night_purse',
  'night_contraband_run',
  'night_fence_goods',
  'night_forged_papers',
  'night_listen_post',
  'night_warden_maps',
  'night_cut_charter',
]);

const HEARTH_TEMPLATE_IDS = new Set([
  'hearth_missing_hand',
  'hearth_tool_run',
  'hearth_feast_supplies',
  'hearth_mutual_aid',
  'hearth_strike_talk',
  'hearth_open_doors',
  'hearth_keep_quiet',
]);

const TEMPLE_TEMPLATE_IDS = new Set([
  'sunburst_mercy',
  'sunburst_pilgrim_run',
  'sunburst_relic_watch',
  'sunburst_corrupted_shrine',
  'sunburst_archive_gloss',
  'sunburst_hierarchy',
  'sunburst_fugitive',
]);

const GUILD_TEMPLATE_SETS = [
  CHARTER_TEMPLATE_IDS,
  LEDGER_TEMPLATE_IDS,
  TEMPLE_TEMPLATE_IDS,
  NIGHT_MARKET_TEMPLATE_IDS,
  HEARTH_TEMPLATE_IDS,
];
const ALL_GUILD_TEMPLATE_IDS = new Set(GUILD_TEMPLATE_SETS.flatMap((ids) => [...ids]));
const BOARD_CHOICE_UNITS = [
  ['ledger_oath_books', 'ledger_oath_expose'],
  ['night_warden_maps', 'night_cut_charter'],
  ['hearth_open_doors', 'hearth_keep_quiet'],
  ['sunburst_hierarchy', 'sunburst_fugitive'],
];

export function settlementsAtHops(
  start: Settlement,
  settlements: Record<string, Settlement>,
  hops: number,
): Settlement[] {
  if (hops <= 0) return [start];
  let frontier = new Set<string>([start.id]);
  let visited = new Set<string>([start.id]);
  for (let d = 0; d < hops; d++) {
    const next = new Set<string>();
    for (const id of frontier) {
      const s = settlements[id]!;
      for (const n of s.connectedSettlementIds) {
        if (!visited.has(n)) {
          visited.add(n);
          next.add(n);
        }
      }
    }
    frontier = next;
  }
  return [...frontier].map((id) => settlements[id]!).filter(Boolean);
}

function templateEligibleAt(
  template: QuestTemplate,
  settlement: Settlement,
  settlements: Record<string, Settlement>,
): boolean {
  if (!template.requires.every((feature) => settlement.features.includes(feature))) return false;
  if (template.range === 'local') return true;
  const hops = template.range === 'neighbor' ? 1 : 2;
  return settlementsAtHops(settlement, settlements, hops).some(
    (target) =>
      target.id !== settlement.id &&
      (!template.requiresTarget ||
        template.requiresTarget.every((feature) => target.features.includes(feature))),
  );
}

function assignedBoardTemplates(
  settlement: Settlement,
  settlements: Record<string, Settlement>,
): Set<string> {
  const assigned = new Set<string>();
  const allSettlements = Object.values(settlements);
  for (const ids of GUILD_TEMPLATE_SETS) {
    const remaining = new Set(ids);
    const units: string[][] = [];
    for (const choiceUnit of BOARD_CHOICE_UNITS) {
      if (!choiceUnit.every((id) => remaining.has(id))) continue;
      units.push([...choiceUnit]);
      choiceUnit.forEach((id) => remaining.delete(id));
    }
    units.push(...[...remaining].map((id) => [id]));

    units.forEach((unit, index) => {
      const templates = unit.map((id) => QUEST_CATALOG.find((template) => template.id === id)!);
      const eligible = allSettlements.filter((candidate) =>
        templates.every((template) => templateEligibleAt(template, candidate, settlements)),
      );
      if (!eligible.length) return;
      const host = eligible[index % eligible.length]!;
      if (host.id === settlement.id) unit.forEach((id) => assigned.add(id));
    });
  }
  return assigned;
}

export function attachQuestsFromCatalog(
  rng: Rng,
  settlement: Settlement,
  places: Record<string, Place>,
  npcs: Record<string, Npc>,
  quests: Record<string, Quest>,
  items: Record<string, ItemInstance>,
  settlements: Record<string, Settlement>,
): void {
  const quota =
    settlement.tier === 'hamlet' ? rng.int(1, 2) : settlement.tier === 'city' ? rng.int(3, 4) : rng.int(2, 3);

  const used = new Set<string>();
  let placed = 0;
  let guard = 0;
  while (placed < quota && guard < 40) {
    guard += 1;
    const eligible = QUEST_CATALOG.filter((t) => {
      if (used.has(t.id)) return false;
      if (ALL_GUILD_TEMPLATE_IDS.has(t.id)) return false;
      if (!t.requires.every((f) => settlement.features.includes(f))) return false;
      if (t.range === 'local') return true;
      const hops = t.range === 'neighbor' ? 1 : 2;
      const targets = settlementsAtHops(settlement, settlements, hops).filter((s) => {
        if (s.id === settlement.id) return false;
        if (!t.requiresTarget) return true;
        return t.requiresTarget.every((f) => s.features.includes(f));
      });
      return targets.length > 0;
    });
    if (!eligible.length) break;
    const template = pickWeighted(rng, eligible);
    const hops = template.range === 'local' ? 0 : template.range === 'neighbor' ? 1 : 2;
    const targets =
      hops === 0
        ? []
        : settlementsAtHops(settlement, settlements, hops).filter((s) => {
            if (s.id === settlement.id) return false;
            if (!template.requiresTarget) return true;
            return template.requiresTarget.every((f) => s.features.includes(f));
          });
    const built = template.build({
      rng,
      giver: settlement,
      places,
      npcs,
      items,
      settlements,
      targets,
    });
    used.add(template.id);
    if (!built) continue;
    quests[built.id] = built;
    placed += 1;
  }

  // Guild boards are dealt across eligible settlements. Every template appears
  // once worldwide, while choice-group siblings stay on the same board.
  const boardIds = assignedBoardTemplates(settlement, settlements);
  const placeBoard = () => {
    for (const template of QUEST_CATALOG.filter((t) => boardIds.has(t.id))) {
      if (used.has(template.id)) continue;
      if (!template.requires.every((f) => settlement.features.includes(f))) continue;
      const hops = template.range === 'local' ? 0 : template.range === 'neighbor' ? 1 : 2;
      const targets =
        hops === 0
          ? []
          : settlementsAtHops(settlement, settlements, hops).filter((s) => {
              if (s.id === settlement.id) return false;
              if (!template.requiresTarget) return true;
              return template.requiresTarget.every((f) => s.features.includes(f));
            });
      if (hops > 0 && !targets.length) continue;
      const built = template.build({
        rng,
        giver: settlement,
        places,
        npcs,
        items,
        settlements,
        targets,
      });
      used.add(template.id);
      if (!built) continue;
      quests[built.id] = built;
    }
  };

  placeBoard();
}

/** Exported for smoke: template id coverage. */
export function questTemplateIds(): string[] {
  return QUEST_CATALOG.map((t) => t.id);
}
