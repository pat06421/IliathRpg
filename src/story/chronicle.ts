import type { GameState } from '../game/GameState';
import type {
  ItemDef,
  ItemInstance,
  Npc,
  Place,
  Settlement,
  StoryBeat,
  StoryState,
  World,
} from '../world/types';
import { ensureEmptyThroneSeat, successionStatusLine } from './succession';

/**
 * The Chronicle: the main-quest spine of Iliath.
 *
 * Content here is intentionally kept in one place so world generation stays
 * generic. Beats are resolved against story anchors (NPCs/places tagged during
 * installation), which keeps the plot stable across a regenerated (loaded) world.
 */

export const STORY_ITEM_DEFS: Record<string, ItemDef> = {
  oath_shard: {
    id: 'oath_shard',
    name: 'humming shard',
    description: 'A splinter of black stone cut with a single rune. It hums faintly when no one is speaking.',
    kind: 'quest',
    value: 0,
  },
  rune_fragment_1: {
    id: 'rune_fragment_1',
    name: 'first warden-rune',
    description: 'A fever-cold sliver of rune-iron prised from the First Warden. Grey veins pulse beneath its sealed runes like a sickness denied breath.',
    kind: 'quest',
    value: 0,
  },
  rune_fragment_2: {
    id: 'rune_fragment_2',
    name: 'second warden-rune',
    description: 'A rune-iron warrant torn from the Second Warden. Lines of command crawl across it, ordering road, hand, and tongue to yield.',
    kind: 'quest',
    value: 0,
  },
  rune_fragment_3: {
    id: 'rune_fragment_3',
    name: 'third warden-rune',
    description: 'The Last Warden’s oath-splinter. Held near the others, it chants every promise they were forged to bind.',
    kind: 'quest',
    value: 0,
  },
  runeblade: {
    id: 'runeblade',
    name: 'Oathbreaker',
    description: 'A blade forged from three warden-runes. Its edge cuts words as readily as flesh — the one thing that can sever a bound oath.',
    kind: 'weapon',
    value: 400,
    damage: 14,
  },
};

export function newStoryState(): StoryState {
  return { chapter: 1, beatIndex: 0, flags: {}, completedBeats: [], started: true };
}

export const CHRONICLE_BEATS: StoryBeat[] = [
  // Chapter 1 — A Crack in the Hill
  {
    id: 'c1_captain',
    chapter: 1,
    chapterTitle: 'A Crack in the Hill',
    hint: 'Speak with the crown captain in the capital square.',
    require: 'talk',
    talkStoryRole: 'crown_captain',
    setFlags: { heard_dig: true },
    xp: 40,
    gossip: "The crown's surveyors struck old stone beneath the hill.",
    narrative: [
      'The captain lowers her voice. "The surveyors dug too deep under the hill and found... something. Folk who go near have gone quiet. Look at the royal dig, would you? Quietly."',
    ],
  },
  {
    id: 'c1_dig',
    chapter: 1,
    chapterTitle: 'A Crack in the Hill',
    hint: 'Visit the royal dig on the capital outskirts.',
    require: 'place',
    placeStoryTag: 'dig_site',
    xp: 45,
  },
  {
    id: 'c1_shard',
    chapter: 1,
    chapterTitle: 'A Crack in the Hill',
    hint: 'Take whatever the surveyors uncovered at the dig.',
    require: 'item',
    itemDefId: 'oath_shard',
    xp: 55,
    narrative: ['The shard is warm and wrong in your hand, and the digging-crew will not meet your eyes.'],
  },
  {
    id: 'c1_scribe',
    chapter: 1,
    chapterTitle: 'A Crack in the Hill',
    hint: 'Bring the humming shard to the temple scribe.',
    require: 'talk',
    talkStoryRole: 'temple_scribe',
    requireItems: ['oath_shard'],
    setFlags: { scribe_read: true },
    xp: 90,
    gossip: 'The temple scribe pores over a shard that hums when the room falls silent.',
    narrative: [
      'The scribe turns the shard, mouth tight. "This is oath-iron. Older than the crown. It does not hum — it *listens*. Come back when I have read the marks."',
    ],
  },

  // Chapter 2 — The Quiet Sickness
  {
    id: 'c2_scribe',
    chapter: 2,
    chapterTitle: 'The Quiet Sickness',
    hint: 'Ask the temple scribe what the shard means.',
    require: 'talk',
    talkStoryRole: 'temple_scribe',
    setFlags: { knows_wardens: true },
    xp: 100,
    gossip: 'They say the crownsfolk grow strangely docile, agreeing to anything asked of them.',
    narrative: [
      '"The rune binds oaths — makes a promise a chain," the scribe whispers. "The old crypts hold silent wardens, and each keeps a shard of the same working. Break one. Bring me its rune. Only then can we understand what has its hooks in the capital."',
    ],
  },
  {
    id: 'c2_warden1',
    chapter: 2,
    chapterTitle: 'The Quiet Sickness',
    hint: 'Find a silent warden in the ruins, destroy it, and take its rune.',
    require: 'kill',
    killStoryRole: 'rune_warden_1',
    grantItemDefId: 'rune_fragment_1',
    xp: 250,
  },

  // Chapter 3 — What the Crown Hides
  {
    id: 'c3_scribe',
    chapter: 3,
    chapterTitle: 'What the Crown Hides',
    hint: 'Return to the temple scribe with the warden-rune.',
    require: 'talk',
    talkStoryRole: 'temple_scribe',
    requireItems: ['rune_fragment_1'],
    setFlags: { knows_truth: true },
    xp: 140,
    gossip: 'A scribe was seen fleeing the temple at dawn. No one will say why.',
    narrative: [
      'The scribe reads the rune and goes grey. "It is not a relic beneath the hill. It is a throat. And the mouth that speaks through it wears the crown. The king you serve is the thing that was dug up — or what it wears now. Two more wardens hold the working shut. Silence them, or the whole realm speaks with one voice."',
    ],
  },
  {
    id: 'c3_warden2',
    chapter: 3,
    chapterTitle: 'What the Crown Hides',
    hint: 'Silence the second warden and take its rune.',
    require: 'kill',
    killStoryRole: 'rune_warden_2',
    grantItemDefId: 'rune_fragment_2',
    xp: 450,
  },

  // Chapter 4 — The Oathbreaker Blade
  {
    id: 'c4_warden3',
    chapter: 4,
    chapterTitle: 'The Oathbreaker Blade',
    hint: 'Silence the last warden and take its rune.',
    require: 'kill',
    killStoryRole: 'rune_warden_3',
    grantItemDefId: 'rune_fragment_3',
    xp: 700,
  },
  {
    id: 'c4_forge',
    chapter: 4,
    chapterTitle: 'The Oathbreaker Blade',
    hint: 'Bring all three warden-runes to the temple scribe to forge a weapon.',
    require: 'talk',
    talkStoryRole: 'temple_scribe',
    requireItems: ['rune_fragment_1', 'rune_fragment_2', 'rune_fragment_3'],
    removeItem: true,
    grantItemDefId: 'runeblade',
    setFlags: { has_runeblade: true },
    xp: 350,
    gossip: 'The temple forge burned all night, and the smiths swear the flames spoke.',
    narrative: [
      'The scribe binds the three runes into a single edge. "Oathbreaker. It severs what the crown has bound — but no mortal arm can reach the throne unaided. Seek the last of the old wings, in the far hills. Beasts remember older oaths than kings."',
    ],
  },

  // Chapter 5 — Wings Over Iliath
  {
    id: 'c5_roost',
    chapter: 5,
    chapterTitle: 'Wings Over Iliath',
    hint: 'Seek the roost in the far hills.',
    require: 'place',
    placeStoryTag: 'dragon_roost',
    xp: 180,
  },
  {
    id: 'c5_dragon',
    chapter: 5,
    chapterTitle: 'Wings Over Iliath',
    hint: 'Win the aid of whatever nests in the roost.',
    require: 'talk',
    talkStoryRole: 'dragon',
    requireItems: ['runeblade'],
    setFlags: { dragon_ally: true },
    xp: 300,
    gossip: 'Shepherds in the far hills speak of a great shadow that circles, and does not strike.',
    narrative: [
      'The dragon regards the Oathbreaker and the eye that holds you is older than the kingdom. "I too was promised, once, and chained by a crown\'s word. Carry that blade to the throne and I will carry you. Call, and I answer."',
    ],
  },

  // Chapter 6 — The King of Chains
  {
    id: 'c6_throne',
    chapter: 6,
    chapterTitle: 'The King of Chains',
    hint: 'With blade and dragon, enter the castle and the throne room in the capital.',
    require: 'place',
    placeStoryTag: 'throne',
    xp: 250,
  },
  {
    id: 'c6_king',
    chapter: 6,
    chapterTitle: 'The King of Chains',
    hint: 'End the reign of the King of Chains. (attack the king)',
    require: 'kill',
    killStoryRole: 'king',
    setFlags: { king_defeated: true },
    xp: 1200,
    narrative: [
      'The crown cracks. The voice that was many becomes one dying breath, then none. Above, wings blot the sun and the great shadow keens — a chain unmade.',
    ],
  },
  {
    id: 'c6_end',
    chapter: 6,
    chapterTitle: 'The King of Chains',
    hint: 'The Chronicle is ended. Iliath is free — and unruled.',
    require: 'none',
    setFlags: { chronicle_complete: true, chronicle_gossip: 'The throne stands empty, and for the first time in an age, the realm speaks with its own many voices.' },
    narrative: [
      'They will argue for years over who freed Iliath and who merely broke it. You know the truth of the weight you carried. For now, the roads are open, the oaths are your own again, and a dragon wheels overhead like a loosed thing.',
      '',
      '— The Chronicle of the Oathbreaker is complete. —',
    ],
  },
];

function makeStoryNpc(id: string, name: string, role: string, placeId: string, greeting: string): Npc {
  return {
    id,
    name,
    role,
    description: `${name}.`,
    placeId,
    dialogue: { greeting, topics: [] },
  };
}

function emptyStoryPlace(id: string, name: string, description: string, tags: Place['tags'], storyTag: string): Place {
  return {
    id,
    name,
    description,
    settlementId: null,
    tags,
    exits: {},
    npcIds: [],
    itemUids: [],
    hiddenItemUids: [],
    containers: [],
    storyTag,
  };
}

function chronicleTopic(role: string, label: string): Npc['dialogue']['topics'][number] {
  return { key: 'chronicle', label, response: '', action: { type: 'advance_chronicle', role } };
}

export function installChronicle(world: World): void {
  const anchors = world.storyAnchors;
  const capital = world.settlements[world.capitalSettlementId];
  if (!capital) return;
  const capPlaces = capital.placeIds.map((id) => world.places[id]).filter(Boolean) as Place[];

  // Dig site + planted shard.
  const digSite = capPlaces.find((p) => p.storyTag === 'dig_site');
  if (digSite) {
    anchors['place:dig_site'] = digSite.id;
    const shard: ItemInstance = { uid: 'si_oath_shard', defId: 'oath_shard' };
    world.items[shard.uid] = shard;
    if (!digSite.itemUids.includes(shard.uid)) digSite.itemUids.push(shard.uid);
  }

  // Capital anchor NPCs.
  const findByRole = (tag: Place['tags'][number], role: string): Npc | undefined => {
    for (const p of capPlaces) {
      if (!p.tags.includes(tag)) continue;
      for (const nid of p.npcIds) {
        const n = world.npcs[nid];
        if (n && n.role === role) return n;
      }
    }
    return undefined;
  };

  const captain = findByRole('town_square', 'guard');
  if (captain) {
    captain.storyRole = 'crown_captain';
    captain.role = 'crown captain';
    captain.description = `${captain.name}, captain of the crown guard, watching the square with tired eyes.`;
    captain.dialogue.topics.push(chronicleTopic('crown_captain', 'Ask about the crown\'s business'));
    anchors['npc:crown_captain'] = captain.id;
  }

  const scribe = findByRole('temple', 'priest');
  if (scribe) {
    scribe.storyRole = 'temple_scribe';
    scribe.role = 'temple scribe';
    scribe.description = `${scribe.name}, a scribe of the temple, half-buried in oath-ledgers.`;
    scribe.dialogue.topics.push(chronicleTopic('temple_scribe', 'Show what you carry'));
    anchors['npc:temple_scribe'] = scribe.id;
  }

  // Rune wardens: promote three dungeon bosses to silent wardens.
  const dungeons = Object.values(world.dungeons)
    .filter((d) => d.bossNpcId)
    .sort((a, b) => {
      const aDistance = world.settlements[a.settlementId]?.distanceFromCapital ?? 0;
      const bDistance = world.settlements[b.settlementId]?.distanceFromCapital ?? 0;
      return aDistance - bDistance || a.id.localeCompare(b.id);
    });
  const wardenNames = [
    'the First Warden, Keeper of Still Breath',
    'the Second Warden, Warrant of the Road',
    'the Last Warden, Voice of the Oath',
  ];
  const wardenDescriptions = [
    'rune-scored iron furred with grey salt. It seals every seam around a breathless sickness and guards the first shard of the working.',
    'a marching judgment plated in stamped warrants. Its iron feet claim every road it crosses, and its raised hand commands travelers to yield.',
    'a black-iron cantor wound in strips of oath-ledger. Many borrowed voices chant behind its visor, each promise tightening the same ancient binding.',
  ];
  const wardenGreetings = [
    '"Breathe softly. The seal must hold."',
    '"By crown warrant: halt, yield, agree."',
    '"One oath. One voice. No refusal."',
  ];
  const entranceCrisis = [
    'Grey linen knots hang from the stones. The air tastes fever-cold, and every footprint stops before the threshold as if its owner forgot to breathe.',
    'Broken mileposts form a barricade before the entrance. Crown warrants have been hammered into the rock until paper and stone share one command.',
    'Black ledger strips flutter above the entrance without wind. Each bears a different name and the same final promise.',
  ];
  const bossCrisis = [
    'The chamber has been sealed from within. Pale mineral veins creep toward an iron figure standing where the air itself has gone still.',
    'The floor is a map of roads scored into stone. At every junction kneels a rusted helm, all facing the warrant-armored figure at the center.',
    'Oath-ledgers skin the walls in overlapping pages. Their whispers become one binding chant around the black-iron cantor ahead.',
  ];
  const wardenLevels = [8, 15, 22];
  for (let i = 0; i < 3 && i < dungeons.length; i++) {
    const dungeon = dungeons[i]!;
    const boss = world.npcs[dungeon.bossNpcId!];
    if (!boss) continue;
    boss.storyRole = `rune_warden_${i + 1}`;
    boss.name = wardenNames[i]!;
    boss.description = `${wardenNames[i]}, ${wardenDescriptions[i]}`;
    boss.dialogue.greeting = wardenGreetings[i]!;
    boss.level = wardenLevels[i]!;
    anchors[`npc:rune_warden_${i + 1}`] = boss.id;

    const entrance = world.places[dungeon.entrancePlaceId];
    if (entrance) entrance.description = `${entrance.description} ${entranceCrisis[i]}`;
    const bossPlace = world.places[boss.placeId];
    if (bossPlace) bossPlace.description = `${bossPlace.description} ${bossCrisis[i]}`;
  }

  // Dragon roost in the far hills. Hamlets have no outskirts to hang it from, so
  // prefer the furthest settlement that does and fall back to the capital's own.
  const outskirtsOf = (s: Settlement): Place | undefined =>
    s.placeIds.map((id) => world.places[id]!).find((p) => p.tags.includes('outskirts'));
  const roostHost = world.region.settlementIds
    .map((id) => world.settlements[id]!)
    .filter((s) => s.id !== capital.id && outskirtsOf(s))
    .sort(
      (a, b) =>
        b.distanceFromCapital - a.distanceFromCapital || a.id.localeCompare(b.id),
    )[0];
  const farOutskirts = outskirtsOf(roostHost ?? capital);
  if (farOutskirts) {
    const roost = emptyStoryPlace(
      'story_place_roost',
      'the High Roost',
      'A shattered watch-peak above the far hills. Bones of old cattle litter the ledges, and a heat like a forge rolls off the great shape coiled in the ruin.',
      ['wilderness'],
      'dragon_roost',
    );
    world.places[roost.id] = roost;
    farOutskirts.exits['roost'] = { placeId: roost.id };
    roost.exits['down'] = { placeId: farOutskirts.id };
    anchors['place:dragon_roost'] = roost.id;

    const dragon = makeStoryNpc(
      'story_npc_dragon',
      'Vaishenar',
      'ancient wyrm',
      roost.id,
      '"Little oath-bearer. Few climb to me and fewer leave. Speak, and be brief."',
    );
    dragon.storyRole = 'dragon';
    dragon.description = 'Vaishenar, an ancient wyrm, scales scarred where a chain once bit.';
    dragon.dialogue.topics.push(chronicleTopic('dragon', 'Show the blade and ask for aid'));
    world.npcs[dragon.id] = dragon;
    roost.npcIds.push(dragon.id);
    anchors['npc:dragon'] = dragon.id;
  }

  // Throne room sits inside the castle, not off the square.
  const castle =
    capPlaces.find((p) => p.tags.includes('castle')) ??
    world.places[capital.squareId];
  if (castle) {
    const throne = emptyStoryPlace(
      'story_place_throne',
      `${capital.name} throne room`,
      'A cold hall of black banners. On a throne of grown stone sits the king, utterly still, and when his eyes open they are full of a patient, borrowed hunger. Every courtier mouths his words a breath before he speaks them.',
      ['castle', 'dungeon_room'],
      'throne',
    );
    world.places[throne.id] = throne;
    castle.exits['throne'] = { placeId: throne.id };
    throne.exits['castle'] = { placeId: castle.id };
    capital.placeIds.push(throne.id);
    anchors['place:throne'] = throne.id;

    const king = makeStoryNpc(
      'story_npc_king',
      'the King of Chains',
      'king',
      throne.id,
      '"You come armed, into my house. How wonderfully loud of you."',
    );
    king.storyRole = 'king';
    king.level = 30;
    king.description = 'The King of Chains, wearing a cracked crown and a face that no longer fits him.';
    king.dialogue.topics.push(
      {
        key: 'crown_contract',
        label: 'Invoke the crown contract',
        response: '"Then read it," the king says, and every courtier smiles.',
        requireStoryFlag: 'circle_papers',
        action: { type: 'throne_approach', approach: 'lore' },
      },
      {
        key: 'counter_oath',
        label: 'Speak the counter-oath',
        response: '"Old words broke before me once," the chorus answers.',
        requireStoryFlag: 'temple_oath_lore',
        action: { type: 'throne_approach', approach: 'lore' },
      },
      {
        key: 'hidden_chain',
        label: 'Cut the hidden chain',
        response: 'For the first time, the king looks beneath the throne.',
        requireStoryFlag: 'night_infiltration',
        action: { type: 'throne_approach', approach: 'guile' },
      },
      {
        key: 'warden_route',
        label: 'Open the warden route',
        response: 'Beyond the black windows, Charter horns answer one another.',
        requireStoryFlag: 'charter_route',
        action: { type: 'throne_approach', approach: 'survival' },
      },
      {
        key: 'shelter_network',
        label: 'Call the shelter network',
        response: 'Across Iliath, a thousand doors close against the crown.',
        requireStoryFlag: 'hearth_shelter',
        action: { type: 'throne_approach', approach: 'survival' },
      },
    );
    world.npcs[king.id] = king;
    throne.npcIds.push(king.id);
    anchors['npc:king'] = king.id;
  }
}

export function currentBeat(story: StoryState): StoryBeat | null {
  return CHRONICLE_BEATS[story.beatIndex] ?? null;
}

function beatSatisfied(game: GameState, beat: StoryBeat, opts: { talkRole?: string }): boolean {
  const st = game.player.story;
  switch (beat.require) {
    case 'none':
      return true;
    case 'flag':
      return !!(beat.flag && st.flags[beat.flag]);
    case 'item':
      return !!(beat.itemDefId && game.hasItemDef(beat.itemDefId));
    case 'place': {
      if (!beat.placeStoryTag) return false;
      const anchorId = game.world.storyAnchors[`place:${beat.placeStoryTag}`];
      if (!anchorId) return false;
      return game.player.placeId === anchorId || game.player.visitedPlaceIds.includes(anchorId);
    }
    case 'kill': {
      if (!beat.killStoryRole) return false;
      const anchorId = game.world.storyAnchors[`npc:${beat.killStoryRole}`];
      return !!anchorId && game.removedNpcIds.includes(anchorId);
    }
    case 'talk': {
      if (opts.talkRole !== beat.talkStoryRole) return false;
      if (beat.requireItems && !beat.requireItems.every((d) => game.hasItemDef(d))) return false;
      return true;
    }
    default:
      return false;
  }
}

function completeBeat(game: GameState, beat: StoryBeat): string[] {
  const st = game.player.story;
  const lines: string[] = [];
  if (beat.narrative) lines.push(...beat.narrative);
  if (beat.xp) lines.push(...game.addXp(beat.xp));

  if (beat.removeItem && beat.requireItems) {
    for (const defId of beat.requireItems) game.removeItemDef(defId);
  } else if (beat.removeItem && beat.itemDefId) {
    game.removeItemDef(beat.itemDefId);
  }

  if (beat.grantItemDefId) {
    const inst = game.giveItemToPlayer(beat.grantItemDefId);
    lines.push(`You obtain ${game.resolveItem(inst)?.name ?? beat.grantItemDefId}.`);
  }

  if (beat.setFlags) {
    for (const [k, v] of Object.entries(beat.setFlags)) st.flags[k] = v;
  }

  if (beat.gossip) {
    st.flags['chronicle_gossip'] = beat.gossip;
    const capital = game.world.settlements[game.world.capitalSettlementId];
    if (capital && !capital.gossip.includes(beat.gossip)) capital.gossip.unshift(beat.gossip);
  }

  if (beat.id === 'c6_king' || beat.id === 'c6_end') ensureEmptyThroneSeat(game);

  st.completedBeats.push(beat.id);
  st.beatIndex += 1;
  const next = CHRONICLE_BEATS[st.beatIndex];
  st.chapter = next ? next.chapter : beat.chapter;

  const prevChapter = beat.chapter;
  if (next && next.chapter !== prevChapter) {
    lines.push('', `~ Chapter ${next.chapter}: ${next.chapterTitle} ~`);
  }
  if (next) lines.push(`Chronicle: ${next.hint}`);
  return lines;
}

/** Resolve any state-based beats (item/place/kill/flag/none). Call after commands. */
export function checkChronicle(game: GameState): string[] {
  return advanceChronicle(game, {});
}

/** Called by dialogue when the player addresses a story NPC. */
export function advanceChronicleByTalk(game: GameState, role: string): string[] {
  const before = game.player.story.beatIndex;
  const lines = advanceChronicle(game, { talkRole: role });
  if (game.player.story.beatIndex === before && lines.length === 0) {
    return ['They have nothing more for you on that, for now.'];
  }
  return lines;
}

function advanceChronicle(game: GameState, opts: { talkRole?: string }): string[] {
  const st = game.player.story;
  if (!st?.started) return [];
  const out: string[] = [];
  let guard = 0;
  while (guard++ < 16) {
    const beat = CHRONICLE_BEATS[st.beatIndex];
    if (!beat) break;
    if (!beatSatisfied(game, beat, opts)) break;
    out.push(...completeBeat(game, beat));
    opts = {}; // a talk trigger is consumed by the first matching beat only
  }
  return out;
}

export function chronicleStatusLines(game: GameState): string[] {
  const st = game.player.story;
  if (!st?.started) return [];
  const beat = CHRONICLE_BEATS[st.beatIndex];
  if (!beat) {
    const aftermath = successionStatusLine(game);
    return aftermath ? ['Chronicle: complete.', aftermath] : ['Chronicle: complete.'];
  }
  const lines = [`Chronicle — Chapter ${beat.chapter}: ${beat.chapterTitle}`, `  ${beat.hint}`];
  if (beat.id === 'c6_king') {
    const flags = st.flags;
    const preparations = [
      flags.circle_papers && 'Crown papers',
      flags.temple_oath_lore && 'Counter-oath',
      flags.night_infiltration && 'Night route',
      flags.charter_route && 'Warden route',
      flags.hearth_shelter && 'Shelter network',
    ].filter(Boolean);
    if (preparations.length) lines.push(`  Throne preparations: ${preparations.join(' / ')}.`);
  }
  return lines;
}
