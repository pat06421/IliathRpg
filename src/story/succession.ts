import type { GameState } from '../game/GameState';
import type { StoryFlags } from '../game/crisisAtmosphere';
import type { FactionId, Npc, SuccessionChoice } from '../world/types';

const SEAT_NPC_ID = 'story_npc_empty_throne';

interface SuccessionDef {
  key: string;
  label: string;
  response: string;
  gossip: string;
  standing: { faction: FactionId; delta: number }[];
  denouement: string;
  summary: string;
}

export const SUCCESSION_CHOICES: Record<SuccessionChoice, SuccessionDef> = {
  empty: {
    key: 'leave_empty',
    label: 'Leave the throne empty',
    response: 'You leave the seat as you found it: cold, cracked, and claimed by no one.',
    gossip:
      'No one sits the throne. Towns settle their own disputes now, badly and loudly and by their own voices.',
    standing: [
      { faction: 'hearth', delta: 1 },
      { faction: 'merchants', delta: 1 },
    ],
    denouement:
      'Iliath learns to argue again. Roads are mended by whoever uses them, and every quarrel that ends is one nobody was ordered into.',
    summary: 'the throne left empty',
  },
  steward: {
    key: 'name_steward',
    label: 'Name a temporary steward',
    response: 'You name a steward from the crown guard — a caretaker, not a crown.',
    gossip:
      'A steward keeps the capital in trust. Folk watch the seat carefully to see whether trust becomes habit.',
    standing: [
      { faction: 'roadwardens', delta: 3 },
      { faction: 'temple', delta: 1 },
    ],
    denouement:
      'Patrols resume, warrants are honored, and the steward reads each order aloud before signing it — so no one can claim they were bound in silence.',
    summary: 'a steward holding the capital in trust',
  },
  hearth_council: {
    key: 'hearth_council',
    label: 'Call a Hearth council',
    response: 'You send for the lodges. Ordinary Iliath will decide what comes next.',
    gossip:
      'A Hearth council sits where the crown did. Innkeepers and laborers argue policy over stew and settle more than the court ever did.',
    standing: [{ faction: 'hearth', delta: 3 }],
    denouement:
      'The council keeps no throne room hours. Shelter first, roads second, banners last — and every promise made there is made out loud.',
    summary: 'a Hearth council seated in the capital',
  },
  circle_interim: {
    key: 'circle_interim',
    label: 'Seat a Circle interim',
    response: 'You hand the capital to the Ledger Circle until proper accounts can be made.',
    gossip:
      'The Circle keeps the capital on interim contract. Every obligation is written, dated, and — for now — revocable.',
    standing: [{ faction: 'merchants', delta: 3 }],
    denouement:
      'Iliath is governed by ledger for a season. It is bloodless, deeply boring, and the first rule entered is that no contract may bind a voice.',
    summary: 'a Ledger Circle interim on contract',
  },
};

export function successionChoice(flags: StoryFlags | undefined): SuccessionChoice | null {
  const value = flags?.succession_choice;
  return typeof value === 'string' && value in SUCCESSION_CHOICES
    ? (value as SuccessionChoice)
    : null;
}

export function kingIsGone(game: GameState): boolean {
  if (game.player.story?.flags?.king_defeated) return true;
  const kingId = game.world.storyAnchors['npc:king'];
  return !!kingId && game.removedNpcIds.includes(kingId);
}

function rememberLine(game: GameState): string {
  const approach = game.player.story.flags.throne_approach;
  switch (approach) {
    case 'lore':
      return 'They will say the crown was argued down — that someone read the binding back to it until it could not agree with itself.';
    case 'guile':
      return 'They will say the crown was cut from below, by someone who never asked the court for permission to enter.';
    case 'survival':
      return 'They will say the crown starved: roads closed, doors opened, and the chorus it fed on simply went home.';
    case 'might':
      return 'They will say a blade did it, because that story is easiest to carry. Let them.';
    default:
      return 'They will tell it however they need to. The seat is cold either way.';
  }
}

function seatTopics(game: GameState): Npc['dialogue']['topics'] {
  const chosen = successionChoice(game.player.story.flags);
  if (chosen) {
    return [
      {
        key: 'remember',
        label: 'Ask how the realm will remember this',
        response: `${rememberLine(game)} For the rest: ${SUCCESSION_CHOICES[chosen].summary}.`,
      },
    ];
  }
  return (Object.keys(SUCCESSION_CHOICES) as SuccessionChoice[]).map((choice) => {
    const def = SUCCESSION_CHOICES[choice];
    return {
      key: def.key,
      label: def.label,
      response: def.response,
      requireStoryFlag: 'chronicle_complete',
      action: { type: 'succession_choice' as const, choice },
    };
  });
}

/** Idempotently stand up the denouement seat once the king is gone. */
export function ensureEmptyThroneSeat(game: GameState): void {
  if (!kingIsGone(game)) return;
  const throneId = game.world.storyAnchors['place:throne'];
  const throne = throneId ? game.world.places[throneId] : undefined;
  if (!throne) return;

  let seat = game.world.npcs[SEAT_NPC_ID];
  if (!seat) {
    seat = {
      id: SEAT_NPC_ID,
      name: 'the empty throne',
      role: 'empty throne',
      description:
        'A throne of grown stone with a cracked crown resting where a head used to be. Courtiers have stopped mouthing anyone else\'s words.',
      placeId: throne.id,
      storyRole: 'empty_throne',
      dialogue: {
        greeting:
          'The hall waits. Whatever you decide here, Iliath will be living inside it long after you leave.',
        topics: [],
      },
    };
    game.world.npcs[seat.id] = seat;
  }
  seat.placeId = throne.id;
  if (!throne.npcIds.includes(seat.id)) throne.npcIds.push(seat.id);
  seat.dialogue.topics = seatTopics(game);
}

export function applySuccessionChoice(game: GameState, choice: SuccessionChoice): string[] {
  if (!kingIsGone(game) || !game.player.story.flags.chronicle_complete) {
    return ['The crown still has a head to sit on. That decision is not yours yet.'];
  }
  const existing = successionChoice(game.player.story.flags);
  if (existing) {
    return [`Iliath has already settled on ${SUCCESSION_CHOICES[existing].summary}.`];
  }

  const def = SUCCESSION_CHOICES[choice];
  game.player.story.flags.succession_choice = choice;
  game.player.story.flags.chronicle_gossip = def.gossip;

  const capital = game.world.settlements[game.world.capitalSettlementId];
  if (capital && !capital.gossip.includes(def.gossip)) capital.gossip.unshift(def.gossip);

  const lines = [def.denouement, ''];
  for (const { faction, delta } of def.standing) lines.push(game.addRep(faction, delta));

  ensureEmptyThroneSeat(game);
  return lines;
}

export function successionStatusLine(game: GameState): string | null {
  if (!game.player.story.flags.chronicle_complete) return null;
  const chosen = successionChoice(game.player.story.flags);
  if (chosen) return `  Aftermath: ${SUCCESSION_CHOICES[chosen].summary}.`;
  return '  Aftermath: return to the throne room and settle who holds Iliath now.';
}
