import type {
  FactionId,
  ItemInstance,
  Npc,
  Place,
  RaceId,
  Settlement,
  SettlementFeature,
  SettlementTier,
  ShopStock,
} from '../world/types';
import { RACES, RACE_IDS, roleRaceBias } from '../world/races';
import { rollInnBlueprint } from './blueprints/inns';
import { rollTempleBlueprint } from './blueprints/temples';
import { rollHouseBlueprint } from './blueprints/houses';
import type { BlueprintContext } from './blueprints/types';
import { pickLootDefId, rollShopStock } from './lootTables';
import { archetypeForRole } from './npcArchetypes';
import { connect, emptyPlace, makeItem, uid } from './primitives';
import type { Rng } from './rng';

export function placeDesc(kind: string, town: string, rng: Rng): string {
  const moods = [
    'quiet',
    'busy',
    'weathered',
    'dusty',
    'lantern-lit',
    'draughty',
    'crowded',
    'rain-slick',
    'sun-bleached',
  ];
  const mood = rng.pick(moods);
  const details: Record<string, string[]> = {
    square: [
      `The ${mood} heart of ${town}. Cobbles worn smooth, a fountain murmuring, roads leading outward.`,
      `${town}'s square bustles under a ${mood} sky. Notices flap on a wooden board by the well.`,
      `Pigeons argue on the eaves. The ${mood} square smells of bread and horse sweat.`,
    ],
    inn: [
      `A ${mood} common room thick with pipe smoke and stew. A Hearth League chalk-mark by the door promises a cot for neighbors who cannot pay in coin.`,
      `Firelight paints the rafters. Feast tables and mutual-aid baskets share space with travelers' mugs in this ${mood} lodge-inn of ${town}.`,
    ],
    market: [
      `Stalls crowd a ${mood} plaza. Spice, cloth, and rumor trade hands in equal measure.`,
      `A ${mood} market lane — onions, iron nails, and a barber shouting prices.`,
    ],
    blacksmith: [
      `Heat rolls from the forge. Sparks leap; iron rings against anvil in steady rhythm.`,
      `Soot streaks the walls. Finished blades hang like dark fruit above the workbench.`,
    ],
    general: [
      `Shelves sag with rope, oil, salt, and oddments. A bell jingles when the door moves.`,
      `A ${mood} shop that sells nearly everything and apologizes for nothing.`,
    ],
    guild: [
      `A ${mood} hall lined with contract boards and sealed crates. Ledger Circle ambition smells like ink and coin.`,
      `Circle clerks scratch ledgers beneath a carved balance-scale. Caravan manifests wait for signatures.`,
      `The ${mood} Ledger Circle hall of ${town}: strongboxes, wax seals, and a wall of debts nobody reads aloud.`,
    ],
    temple: [
      `Cool stone and soft light. Offerings rest beneath a carved sunburst of the Sunburst Temple.`,
      `Incense braids the air. The ${mood} temple of ${town} keeps its doors ajar to the weary and the oath-bound.`,
      `Votive candles ring a sunburst mosaic. Quiet sickness prayers sit beside older, sealed ledgers of vows.`,
    ],
    outskirts: [
      `Beyond ${town}'s last houses, the road opens into scrub and wind. Sealed crates wait in the shade of a lean-to, and someone is always loitering near the paths into wilder country.`,
      `Wagon ruts cut the ${mood} verge. A weathered milepost points toward distant smoke; closer to hand, unmarked goods change hands without a word.`,
    ],
    residential: [
      `A ${mood} lane of shuttered houses. Laundry lines cross the alley; a Hearth League chalk-ring marks which stoop still takes in neighbors.`,
      `Narrow doors face a ${mood} residential walk. Someone is always cooking something for a worker who cannot pay.`,
    ],
    castle: [
      `Stone walls rise above ${town}. Guards watch from a gatehouse under ${mood} banners.`,
      `The castle gate of ${town} smells of oil and wet iron.`,
    ],
    graveyard: [
      `Leaning stones and thin grass. The ${mood} graveyard of ${town} keeps its silence.`,
      `Ravens perch on weathered markers beyond the last houses.`,
    ],
    charter: [
      `Warrants hang on iron nails beside a wall map of roads and ruin sites. Delver badges wait in a shallow tray.`,
      `The ${mood} Roadwardens' hall of ${town}: road maps, sealed warrants, and the smell of wet leather.`,
      `A scarred table holds survey tokens and fang jars. Charter clerks stamp papers under a painted milepost.`,
    ],
  };
  return rng.pick(details[kind] ?? [`A ${mood} place in ${town}.`]);
}

export function makeNpc(
  rng: Rng,
  placeId: string,
  role: string,
  faction: FactionId | undefined,
  race: RaceId = 'ashborn',
  dialogueExtra: Npc['dialogue']['topics'] = [],
): Npc {
  const name = rng.pick(RACES[race].firstNames);
  const id = uid('npc');
  const arch = archetypeForRole(role);
  const flavor = arch?.flavor ?? ['waiting'];
  const greeting = arch
    ? rng.pick(arch.greetings)
    : rng.pick([
        `"Well met, traveler."`,
        `"Haven't seen your face before."`,
        `"Speak, if you've business."`,
        `"The roads grow strange of late."`,
      ]);
  const topics: Npc['dialogue']['topics'] = (arch?.topicPools ?? []).map((pool) => {
    const topic: Npc['dialogue']['topics'][number] = {
      key: pool.key,
      label: pool.label,
      response: rng.pick(pool.responses),
      responses: [...pool.responses],
    };
    if (pool.minLore != null) topic.minLore = pool.minLore;
    return topic;
  });
  if (!topics.length) {
    topics.push(
      {
        key: 'rumors',
        label: 'Ask about rumors',
        response: `"Caravans have been thin. Something prowls the roads."`,
      },
      {
        key: 'history',
        label: 'Ask about local history',
        response: `"These stones remember kings your books forgot."`,
        minLore: 3,
      },
    );
  }
  return {
    id,
    name,
    role,
    race,
    description: `${name}, a ${RACES[race].adjective} ${role}, ${rng.pick(flavor)}.`,
    placeId,
    faction: faction ?? arch?.defaultFaction,
    dialogue: {
      greeting,
      topics: [...topics, ...dialogueExtra],
    },
  };
}

export function stockFor(role: string, rng: Rng): ShopStock[] {
  const arch = archetypeForRole(role);
  const tableId =
    arch?.shopTable ??
    (role === 'blacksmith' ? 'shop_smith' : role === 'merchant' ? 'shop_merchant' : 'shop_general');
  return rollShopStock(rng, tableId);
}

/** Shared Hearth League hub topics for innkeepers and residential lodge contacts. */
function hearthLodgeTopics(): Npc['dialogue']['topics'] {
  return [
    {
      key: 'join_guest',
      label: 'Join as a Guest of the Hearth',
      response: `"Then you're Guest of the League. We keep beds for strangers, pots for neighbors, and ears for ordinary folk the halls ignore. Ask me for lodge work when your hands are free — and keep the fire lit for those who need it."`,
      action: { type: 'join_guild', guildId: 'hearth' },
    },
    {
      key: 'hearth_board',
      label: 'Ask for lodge work (board)',
      response: `"Missing hands, tool runs, feast baskets, mutual-aid parcels, strike talk — the League posts what the ordinary need. Ask me about any task I've offered."`,
      minGuildRank: 1,
      gateFaction: 'hearth',
    },
    {
      key: 'request_promotion',
      label: 'Request promotion',
      response: `"Sit a moment. Let's see if the lodge will mark you higher."`,
      action: { type: 'promote_guild', guildId: 'hearth' },
    },
    {
      key: 'lodge_gossip',
      label: 'Ask for lodge gossip',
      response: `"Lean in. The League hears what the square won't say."`,
      action: { type: 'hearth_intel' },
      minGuildRank: 2,
      gateFaction: 'hearth',
    },
    {
      key: 'speak_quiet_sickness',
      label: 'Speak of Quiet Sickness',
      response: `"You've heard it on the dig roads, then. Ordinary folk cough and grow still — not loud enough for warrants, not holy enough for temples. The League marks you for bringing that word to the fire."`,
      requireStoryFlag: 'heard_dig',
      action: { type: 'faction', faction: 'hearth', delta: 2 },
    },
    {
      key: 'shelter_the_sick',
      label: 'Shelter the sick',
      response: `"Open the doors, then. Dig-road sick and tired workers find a cot here — the Temple will thank you, the Charter may not. Ask and it's yours to run."`,
      minGuildRank: 3,
      requireStoryFlag: 'heard_dig',
      gateFaction: 'hearth',
    },
    {
      key: 'keep_lodge_quiet',
      label: 'Keep the lodge quiet',
      response: `"Coin prefers silence. Keep Quiet Sickness talk off the floor, send diggers on, and the stalls stay calm. Ask and I'll tell you how."`,
      minGuildRank: 3,
      requireStoryFlag: 'heard_dig',
      gateFaction: 'hearth',
    },
    {
      key: 'after_throne',
      label: 'Ask what comes after the throne falls',
      response: `"The crown is gone, and ordinary Iliath still needs stew, roofs, and someone who listens. The League remembers who stood with us — rebuild the tables first, then the banners."`,
      requireStoryFlag: 'chronicle_complete',
      action: { type: 'faction', faction: 'hearth', delta: 3 },
    },
    {
      key: 'lodge_council',
      label: 'Ask about the lodge council',
      response: `"We hold council where the court used to sit. Beds first, roads second, banners whenever. You'll always have a chair at that table."`,
      requireStoryFlag: 'succession_choice',
      action: { type: 'faction', faction: 'hearth', delta: 2 },
    },
  ];
}

export type BuiltSettlement = {
  settlement: Settlement;
  square: Place;
  outskirts?: Place;
  placesByFeature: Partial<Record<SettlementFeature, Place>>;
};

function chooseModules(tier: SettlementTier, rng: Rng, isCapital: boolean): SettlementFeature[] {
  const features: SettlementFeature[] = ['inn', 'temple'];
  if (tier === 'hamlet') {
    features.push('residential');
    if (rng.chance(0.5)) features.push('outskirts');
    return features;
  }

  features.push('outskirts', 'charter', 'guild', 'residential');
  if (tier === 'city' || isCapital) {
    features.push('market', 'smith', 'residential', 'castle', 'graveyard');
    if (rng.chance(0.7)) features.push('general');
    return [...new Set(features)];
  }

  // town: outskirts + charter + guild + 2–3 of market/smith/general
  const optional: SettlementFeature[] = ['market', 'smith', 'general'];
  const shuffled = rng.shuffle(optional);
  const count = rng.int(2, 3);
  features.push(...shuffled.slice(0, count));
  return features;
}

export function buildSettlement(opts: {
  rng: Rng;
  name: string;
  tier: SettlementTier;
  isCapital?: boolean;
  places: Record<string, Place>;
  npcs: Record<string, Npc>;
  items: Record<string, ItemInstance>;
}): BuiltSettlement {
  const { rng, name, tier, places, npcs, items } = opts;
  const isCapital = !!opts.isCapital;
  const settlementId = uid('town');
  const features = chooseModules(tier, rng, isCapital);

  const squareTags: Place['tags'] =
    tier === 'hamlet' ? ['town_square', 'road_access'] : ['town_square'];
  const square = emptyPlace(`${name} square`, placeDesc('square', name, rng), settlementId, squareTags);
  const inn = emptyPlace(`${name} inn`, placeDesc('inn', name, rng), settlementId, ['inn']);
  const temple = emptyPlace(`${name} temple`, placeDesc('temple', name, rng), settlementId, ['temple']);

  const localPlaces: Place[] = [square, inn, temple];
  const placesByFeature: Partial<Record<SettlementFeature, Place>> = {
    inn,
    temple,
  };

  connect(square, inn, 'inn', 'square');
  connect(square, temple, 'temple', 'square');

  let outskirts: Place | undefined;
  if (features.includes('outskirts')) {
    outskirts = emptyPlace(
      `${name} outskirts`,
      placeDesc('outskirts', name, rng),
      settlementId,
      ['outskirts'],
    );
    localPlaces.push(outskirts);
    placesByFeature.outskirts = outskirts;
    connect(square, outskirts, 'outskirts', 'square');
  }

  if (features.includes('charter')) {
    const charter = emptyPlace(
      `${name} charter hall`,
      placeDesc('charter', name, rng),
      settlementId,
      ['charter'],
    );
    localPlaces.push(charter);
    placesByFeature.charter = charter;
    connect(square, charter, 'charter', 'square');
  }

  if (features.includes('market')) {
    const market = emptyPlace(`${name} market`, placeDesc('market', name, rng), settlementId, ['market']);
    localPlaces.push(market);
    placesByFeature.market = market;
    connect(square, market, 'market', 'square');

    if (features.includes('smith')) {
      const smith = emptyPlace(
        `${name} blacksmith`,
        placeDesc('blacksmith', name, rng),
        settlementId,
        ['shop'],
      );
      localPlaces.push(smith);
      placesByFeature.smith = smith;
      connect(market, smith, 'blacksmith', 'market');
    }
    if (features.includes('general')) {
      const general = emptyPlace(
        `${name} general store`,
        placeDesc('general', name, rng),
        settlementId,
        ['shop'],
      );
      localPlaces.push(general);
      placesByFeature.general = general;
      connect(market, general, 'store', 'market');
    }
  } else if (features.includes('smith')) {
    const smith = emptyPlace(
      `${name} blacksmith`,
      placeDesc('blacksmith', name, rng),
      settlementId,
      ['shop'],
    );
    localPlaces.push(smith);
    placesByFeature.smith = smith;
    connect(square, smith, 'blacksmith', 'square');
  } else if (features.includes('general')) {
    const general = emptyPlace(
      `${name} general store`,
      placeDesc('general', name, rng),
      settlementId,
      ['shop'],
    );
    localPlaces.push(general);
    placesByFeature.general = general;
    connect(square, general, 'store', 'square');
  }

  if (features.includes('guild')) {
    const guildHall = emptyPlace(
      `${name} guild hall`,
      placeDesc('guild', name, rng),
      settlementId,
      ['guild'],
    );
    localPlaces.push(guildHall);
    placesByFeature.guild = guildHall;
    connect(square, guildHall, 'guild', 'square');
  }

  let houseGossip: string[] = [];
  if (features.includes('residential')) {
    const lane = emptyPlace(
      `${name} residential lane`,
      placeDesc('residential', name, rng),
      settlementId,
      ['residential'],
    );
    localPlaces.push(lane);
    placesByFeature.residential = lane;
    connect(square, lane, 'residential', 'square');

    const house = emptyPlace(
      `${name} house foyer`,
      placeDesc('residential', name, rng),
      settlementId,
      ['residential'],
    );
    localPlaces.push(house);
    connect(lane, house, 'house', 'lane');

    const houseBp = rollHouseBlueprint({
      rng,
      townName: name,
      settlementId,
      tier,
      features,
      root: house,
      items,
      placesByFeature,
    });
    houseGossip = houseBp.gossip;
    for (const room of houseBp.rooms) {
      localPlaces.push(room);
    }
  }

  if (features.includes('castle')) {
    const castle = emptyPlace(
      `${name} castle gate`,
      placeDesc('castle', name, rng),
      settlementId,
      ['castle'],
    );
    localPlaces.push(castle);
    placesByFeature.castle = castle;
    connect(square, castle, 'castle', 'square');
  }

  if (features.includes('graveyard')) {
    const graveyard = emptyPlace(
      `${name} graveyard`,
      placeDesc('graveyard', name, rng),
      settlementId,
      ['graveyard'],
    );
    localPlaces.push(graveyard);
    placesByFeature.graveyard = graveyard;
    connect(square, graveyard, 'graveyard', 'square');
  }

  for (const p of localPlaces) places[p.id] = p;

  const majorityRace = rng.pick(RACE_IDS);
  const minorityRaces = rng
    .shuffle(RACE_IDS.filter((r) => r !== majorityRace))
    .slice(0, rng.int(1, 2));
  const racePick = (role: string): RaceId => {
    if (rng.chance(0.55)) return majorityRace;
    const pool = [...roleRaceBias(role), ...minorityRaces];
    return rng.pick(pool);
  };

  const registerNpc = (n: Npc) => {
    npcs[n.id] = n;
    places[n.placeId]!.npcIds.push(n.id);
  };

  const innkeeperTopics: Npc['dialogue']['topics'] = [
    {
      key: 'rest',
      label: 'Ask to rest (10 gold)',
      response: `"A bed and warm stew, then."`,
      action: { type: 'rest', cost: 10 },
    },
    ...hearthLodgeTopics(),
  ];
  if (tier === 'hamlet') {
    innkeeperTopics.push({
      key: 'charter_notice',
      label: 'Ask about the Roadwardens',
      response: `"No Charter hall here — just a notice board. The Roadwardens keep their warrants in the next proper town. Ask for the marshal there if you want work on the roads."`,
      action: { type: 'faction', faction: 'roadwardens', delta: 1 },
    });
    innkeeperTopics.push({
      key: 'ledger_notice',
      label: 'Ask about the Ledger Circle',
      response: `"The Circle doesn't keep a hall out here — we're too small to be worth a strongbox. Their factor sits in the next proper town's guild hall. Sign there if you want contract work."`,
      action: { type: 'faction', faction: 'merchants', delta: 1 },
    });
    innkeeperTopics.push({
      key: 'night_market_notice',
      label: 'Ask about the Night Market',
      response: `"We don't say that name loud out here. No fence keeps a stall in a hamlet — you'd want the outskirts of the next proper town. Ask around the edges there for someone who doesn't trade in daylight."`,
      action: { type: 'faction', faction: 'thieves', delta: 1 },
    });
  }
  const innkeeper = makeNpc(
    rng,
    inn.id,
    'innkeeper',
    'hearth',
    racePick('innkeeper'),
    innkeeperTopics,
  );
  registerNpc(innkeeper);

  const priest = makeNpc(rng, temple.id, 'priest', 'temple', racePick('priest'), [
    {
      key: 'heal',
      label: 'Ask for healing (20 gold)',
      response: `"The light mends what it can."`,
      action: { type: 'heal', cost: 20 },
    },
    {
      key: 'novice_vows',
      label: 'Take the Novice vows',
      response: `"Then you are Novice of the Sunburst. Mercy before spectacle, oaths before coin. Ask for Temple work when your hands are ready — healing stays open to all who can pay the offering."`,
      action: { type: 'join_guild', guildId: 'temple' },
    },
    {
      key: 'temple_board',
      label: 'Ask for Temple work (board)',
      response: `"Mercy visits, pilgrim seals, relic watches, corrupted ash, archive scraps — the order posts what the light still needs. Ask me about any task I've offered."`,
      minGuildRank: 1,
      gateFaction: 'temple',
    },
    {
      key: 'request_promotion',
      label: 'Request promotion',
      response: `"Kneel a moment. Let us see if the order will mark you higher."`,
      action: { type: 'promote_guild', guildId: 'temple' },
    },
    {
      key: 'shrine_lore',
      label: 'Ask for shrine lore',
      response: `"Listen."`,
      action: { type: 'temple_intel' },
      minGuildRank: 2,
      gateFaction: 'temple',
    },
    {
      key: 'oath_archives',
      label: 'Speak of the oath archives',
      response: `"You have read what the scribe dared show. The archives remember more than the hierarchy admits — and less than the Night Market claims. The Temple marks you for bringing that weight here."`,
      requireStoryFlag: 'scribe_read',
      action: { type: 'faction', faction: 'temple', delta: 2 },
    },
    {
      key: 'after_throne',
      label: 'Ask what comes after the throne falls',
      response: `"Every oath sworn under the crown's binding is being read again, aloud, by the people who swore it. Some will be kept freely. That is the only kind worth keeping."`,
      requireStoryFlag: 'chronicle_complete',
      minGuildRank: 1,
      gateFaction: 'temple',
      action: { type: 'faction', faction: 'temple', delta: 3 },
    },
  ]);
  registerNpc(priest);

  registerNpc(makeNpc(rng, square.id, 'guard', undefined, racePick('guard')));

  if (placesByFeature.market) {
    const merchant = makeNpc(
      rng,
      placesByFeature.market.id,
      'merchant',
      'merchants',
      racePick('merchant'),
    );
    merchant.shop = stockFor('merchant', rng);
    registerNpc(merchant);
  }
  if (placesByFeature.smith) {
    const smith = makeNpc(
      rng,
      placesByFeature.smith.id,
      'blacksmith',
      'merchants',
      racePick('blacksmith'),
    );
    smith.shop = stockFor('blacksmith', rng);
    registerNpc(smith);
  }
  if (placesByFeature.general) {
    const shopkeep = makeNpc(
      rng,
      placesByFeature.general.id,
      'shopkeeper',
      'merchants',
      racePick('shopkeeper'),
    );
    shopkeep.shop = stockFor('shopkeeper', rng);
    registerNpc(shopkeep);
  }
  if (placesByFeature.guild) {
    const factor = makeNpc(
      rng,
      placesByFeature.guild.id,
      'guild',
      'merchants',
      racePick('guild'),
      [
        {
          key: 'sign_circle',
          label: 'Sign the Circle',
          response: `"Then you're a Clerk. Carry contracts sealed, settle debts without knives, and never let a rival read our books. Ask me for Circle work when your hand is steady."`,
          action: { type: 'join_guild', guildId: 'merchants' },
        },
        {
          key: 'ledger_board',
          label: 'Ask for Circle work (board)',
          response: `"Contracts hang here — shortages, courier runs, caravan recovery, forged seals, debts owed. Ask me about any job I've posted. Finish it clean and the Circle marks your name."`,
          minGuildRank: 1,
          gateFaction: 'merchants',
        },
        {
          key: 'request_promotion',
          label: 'Request promotion',
          response: `"Let's see what the ledgers say about you."`,
          action: { type: 'promote_guild', guildId: 'merchants' },
        },
        {
          key: 'caravan_intel',
          label: 'Ask for caravan intel',
          response: `"Read this, then forget you did."`,
          action: { type: 'ledger_intel' },
          minGuildRank: 2,
          gateFaction: 'merchants',
        },
        {
          key: 'report_dig_contracts',
          label: 'Report dig contracts',
          response: `"Crown surveyors paying in sealed coin? That's a contract nobody filed. The Circle appreciates knowing which ledgers are lying."`,
          requireStoryFlag: 'heard_dig',
          action: { type: 'faction', faction: 'merchants', delta: 2 },
        },
        {
          key: 'after_throne',
          label: 'Ask what comes after the throne falls',
          response: `"Every crown obligation is void and every honest debt still stands — sorting which is which will take a decade. The Circle wants the new order written down, dated, and breakable."`,
          requireStoryFlag: 'chronicle_complete',
          minGuildRank: 1,
          gateFaction: 'merchants',
          action: { type: 'faction', faction: 'merchants', delta: 3 },
        },
      ],
    );
    registerNpc(factor);
  }
  if (placesByFeature.charter) {
    const marshal = makeNpc(
      rng,
      placesByFeature.charter.id,
      'marshal',
      'roadwardens',
      racePick('marshal'),
      [
        {
          key: 'swear_charter',
          label: 'Swear the Charter',
          response: `"Then you're Initiate. Keep the roads honest, report what you dig, and don't sell warrants to Night Market scrapers. Ask me when you're ready for a board job."`,
          action: { type: 'join_guild', guildId: 'roadwardens' },
        },
        {
          key: 'charter_board',
          label: 'Ask for a warrant (board)',
          response: `"Warrants hang on this board when the roads need eyes. Ask me about any job I've offered — patrol, escort, survey, fang proof, road threat. Finish one clean and I'll remember."`,
          minGuildRank: 1,
          gateFaction: 'roadwardens',
        },
        {
          key: 'request_promotion',
          label: 'Request promotion',
          response: `"Stand up straight. Let's see if the Charter's ready to mark you higher."`,
          action: { type: 'promote_guild', guildId: 'roadwardens' },
        },
        {
          key: 'road_intel',
          label: 'Ask for road intel',
          response: `"Listen close."`,
          action: { type: 'charter_intel' },
          minGuildRank: 2,
          gateFaction: 'roadwardens',
        },
        {
          key: 'report_dig',
          label: 'Report dig traffic',
          response: `"Heard. Dig traffic means quiet sickness if it isn't watched. Charter marks you for keeping the roads informed — not for poking sealed sites alone."`,
          requireStoryFlag: 'heard_dig',
          action: { type: 'faction', faction: 'roadwardens', delta: 2 },
        },
        {
          key: 'after_throne',
          label: 'Ask what comes after the throne falls',
          response: `"No crown means no crown warrants — and the roads still need keeping. We ride for the towns that ask us to now, and we write down who asked."`,
          requireStoryFlag: 'chronicle_complete',
          minGuildRank: 1,
          gateFaction: 'roadwardens',
          action: { type: 'faction', faction: 'roadwardens', delta: 3 },
        },
      ],
    );
    registerNpc(marshal);
  }
  if (outskirts) {
    const thief = makeNpc(rng, outskirts.id, 'thief', 'thieves', racePick('thief'), [
      {
        key: 'sign_runner',
        label: 'Sign on as a Runner',
        response: `"Then you run for the Night Market. No oaths, no crest — just quiet work and quieter coin. Ask me for jobs when your hands are steady, and don't sell us to the Charter."`,
        action: { type: 'join_guild', guildId: 'thieves' },
      },
      {
        key: 'market_board',
        label: 'Ask for quiet work (board)',
        response: `"Purses that walk, crates that don't exist, silver to fence, papers to lift, ears to lend. Ask me about any job I've whispered. Clean work, and the Market remembers your name."`,
        minGuildRank: 1,
        gateFaction: 'thieves',
      },
      {
        key: 'request_promotion',
        label: 'Request promotion',
        response: `"Let's see if the Market trusts you with the darker doors."`,
        action: { type: 'promote_guild', guildId: 'thieves' },
      },
      {
        key: 'market_intel',
        label: 'Ask for street intel',
        response: `"Lean close. Coin buys ears."`,
        action: { type: 'market_intel' },
        minGuildRank: 2,
        gateFaction: 'thieves',
      },
      {
        key: 'report_dig_buyers',
        label: 'Report dig buyers',
        response: `"Someone's paying sealed coin for whatever comes out of those digs? The Market likes knowing which buyers keep no ledger. That's worth a favor."`,
        requireStoryFlag: 'heard_dig',
        action: { type: 'faction', faction: 'thieves', delta: 2 },
      },
      {
        key: 'after_throne',
        label: 'Ask what comes after the throne falls',
        response: `"No crown, no crown's law, and nobody's yet decided whose law replaces it. Best season the Market's ever had — and we'd rather it stayed undecided a while."`,
        requireStoryFlag: 'chronicle_complete',
        minGuildRank: 1,
        gateFaction: 'thieves',
        action: { type: 'faction', faction: 'thieves', delta: 3 },
      },
      {
        key: 'sell_warden_maps',
        label: 'Sell the warden maps',
        response: `"You've got Charter patrol maps to move? Careful coin, that. I know a buyer who'll pay — and the Roadwardens who'll hate you for it. Ask and it's yours to run."`,
        minGuildRank: 3,
        requireStoryFlag: 'knows_wardens',
        gateFaction: 'thieves',
      },
      {
        key: 'cut_charter_throats',
        label: 'Cut Charter throats',
        response: `"Warrants can burn before they're served. Bloody work, and the roads will remember it — but the Market pays well to keep its throats uncut. Ask and I'll point you."`,
        minGuildRank: 3,
        requireStoryFlag: 'knows_wardens',
        gateFaction: 'thieves',
      },
    ]);
    thief.shop = stockFor('thief', rng);
    registerNpc(thief);
    if (rng.chance(0.5)) {
      outskirts.itemUids.push(makeItem(pickLootDefId(rng, 'blueprint_common'), items).uid);
    }
  }
  if (placesByFeature.castle) {
    registerNpc(
      makeNpc(rng, placesByFeature.castle.id, 'castellan', undefined, racePick('guard')),
    );
  }
  if (placesByFeature.residential) {
    const housePlace =
      localPlaces.find((p) => p.name.endsWith('house foyer')) ?? placesByFeature.residential;
    registerNpc(
      makeNpc(rng, housePlace.id, 'resident', 'hearth', racePick('resident'), hearthLodgeTopics()),
    );
  }

  const bpBase: Omit<BlueprintContext, 'root'> = {
    rng,
    townName: name,
    settlementId,
    tier,
    features,
    items,
    placesByFeature,
  };

  const innBp = rollInnBlueprint({ ...bpBase, root: inn });
  for (const room of innBp.rooms) {
    places[room.id] = room;
    localPlaces.push(room);
  }
  for (const extra of innBp.npcExtras ?? []) {
    if (extra.role === 'innkeeper') innkeeper.dialogue.topics.push(...extra.topics);
  }

  const templeBp = rollTempleBlueprint({ ...bpBase, root: temple });
  for (const room of templeBp.rooms) {
    places[room.id] = room;
    localPlaces.push(room);
  }
  for (const extra of templeBp.npcExtras ?? []) {
    if (extra.role === 'priest') priest.dialogue.topics.push(...extra.topics);
  }

  const majorityName = RACES[majorityRace].name;
  const tierWord =
    tier === 'hamlet' ? 'hamlet' : tier === 'city' ? 'city' : 'town';
  const settlement: Settlement = {
    id: settlementId,
    name,
    description: `${name} is a ${tierWord} of Iliath — ${rng.pick(['weathered', 'prosperous', 'sleepy', 'fortified', 'ramshackle'])} and ${rng.pick(['watchful', 'welcoming', 'wary', 'proud'])}, mostly ${majorityName} folk.`,
    placeIds: localPlaces.map((p) => p.id),
    squareId: square.id,
    connectedSettlementIds: [],
    dungeonEntranceIds: [],
    factionPresence:
      tier === 'hamlet'
        ? ['temple', 'hearth']
        : tier === 'city' || isCapital
          ? ['roadwardens', 'merchants', 'temple', 'thieves', 'hearth']
          : ['roadwardens', 'merchants', 'temple', 'thieves', 'hearth'],
    gossip: [...innBp.gossip, ...templeBp.gossip, ...houseGossip],
    baseGossip: [...innBp.gossip, ...templeBp.gossip, ...houseGossip],
    majorityRace,
    minorityRaces,
    distanceFromCapital: 0,
    threat: 1,
    mapX: 0.5,
    mapY: 0.5,
    tier,
    features: [...features],
    innScenarioId: innBp.id,
    templeBlueprintId: templeBp.id,
    isCapital: isCapital || undefined,
  };

  return { settlement, square, outskirts, placesByFeature };
}

export function pickTierPlan(rng: Rng): SettlementTier[] {
  // 1 capital city (forced later on index 0), 2–3 towns, 3–5 hamlets
  const towns = rng.int(2, 3);
  const hamlets = rng.int(3, 5);
  const plan: SettlementTier[] = ['city'];
  for (let i = 0; i < towns; i++) plan.push('town');
  for (let i = 0; i < hamlets; i++) plan.push('hamlet');
  // keep city first as capital; shuffle the rest
  const rest = rng.shuffle(plan.slice(1));
  return [plan[0]!, ...rest];
}
