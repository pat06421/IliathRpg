import type { GameState } from './GameState';
import { scaleEncounter } from './progression';
import { currentBeat } from '../story/chronicle';
import type { Encounter } from '../world/types';

export type ThroneApproach = 'might' | 'lore' | 'guile' | 'survival';

export interface AvailableThroneApproach {
  approach: Exclude<ThroneApproach, 'might'>;
  label: string;
}

export interface KingEncounterModifiers {
  hpFraction?: number;
  damageDelta?: number;
  description?: string;
}

const APPROACH_LABELS: Record<Exclude<ThroneApproach, 'might'>, string> = {
  lore: 'Invoke a broken oath',
  guile: 'Cut the hidden chain',
  survival: 'Isolate the crown chorus',
};

export function availableThroneApproaches(game: GameState): AvailableThroneApproach[] {
  const flags = game.player.story.flags;
  const approaches: AvailableThroneApproach[] = [];
  if (flags.circle_papers || flags.temple_oath_lore) {
    approaches.push({ approach: 'lore', label: APPROACH_LABELS.lore });
  }
  if (flags.night_infiltration) {
    approaches.push({ approach: 'guile', label: APPROACH_LABELS.guile });
  }
  if (flags.charter_route || flags.hearth_shelter) {
    approaches.push({ approach: 'survival', label: APPROACH_LABELS.survival });
  }
  return approaches;
}

export function startKingEncounter(
  game: GameState,
  kingNpcId: string,
  approach: ThroneApproach,
  modifiers: KingEncounterModifiers = {},
): string[] {
  const encounter: Encounter = scaleEncounter(
    {
      name: 'King of Chains',
      description:
        modifiers.description ??
        'The king rises, and the borrowed hunger behind his eyes fixes on you.',
      tag: 'boss',
      hp: 42,
      damage: 7,
      gold: 0,
      fleeChance: 0.15,
      morale: 9999,
    },
    30,
  );
  if (modifiers.hpFraction != null) {
    encounter.hp = Math.max(1, Math.round(encounter.hp * modifiers.hpFraction));
  }
  if (modifiers.damageDelta) {
    encounter.damage = Math.max(1, encounter.damage + modifiers.damageDelta);
  }
  game.player.story.flags.throne_approach = approach;
  game.startEncounter(encounter);
  game.player.flags.combatNpcId = kingNpcId;
  return [
    game.player.combat!.description,
    `Combat with the King of Chains (level ${game.player.combat!.level})!`,
    `Foe HP ~${game.player.combat!.hp}. Yours: ${game.player.hp}/${game.player.maxHp}.`,
    game.player.combat!.intentText ?? '',
    '(strike / guard / feint / read / press / flee)',
  ].filter(Boolean);
}

function throneGate(game: GameState, kingNpcId: string): string | null {
  if (currentBeat(game.player.story)?.id !== 'c6_king') {
    return 'The crown does not yet answer this challenge.';
  }
  const throneId = game.world.storyAnchors['place:throne'];
  const anchoredKingId = game.world.storyAnchors['npc:king'];
  if (
    !throneId ||
    game.player.placeId !== throneId ||
    !anchoredKingId ||
    kingNpcId !== anchoredKingId ||
    !game.world.npcs[kingNpcId] ||
    !game.place.npcIds.includes(kingNpcId)
  ) {
    return 'The prepared challenge finds no living crown to answer it.';
  }
  if (!game.player.story.flags.has_runeblade || !game.player.story.flags.dragon_ally) {
    return 'Without Oathbreaker and the dragon at your back, the chorus swallows the challenge unheard.';
  }
  return null;
}

export function resolveThroneApproach(
  game: GameState,
  kingNpcId: string,
  approach: Exclude<ThroneApproach, 'might'>,
): string[] {
  const blocked = throneGate(game, kingNpcId);
  if (blocked) return [blocked];

  const flags = game.player.story.flags;
  const toolCount =
    approach === 'lore'
      ? Number(!!flags.circle_papers) + Number(!!flags.temple_oath_lore)
      : approach === 'survival'
        ? Number(!!flags.charter_route) + Number(!!flags.hearth_shelter)
        : Number(!!flags.night_infiltration);
  if (!toolCount) return ['The preparation for that challenge was never completed.'];

  const threshold = approach === 'guile' ? 5 : toolCount >= 2 ? 4 : 5;
  if (game.skill(approach) >= threshold) {
    game.player.story.flags.throne_approach = approach;
    game.removeNpc(kingNpcId);
    const narrative =
      approach === 'lore'
        ? 'You speak the flaw written through crown contract and counter-oath. The many voices contradict themselves; the binding unravels, and the crown breaks in the silence.'
        : approach === 'guile'
          ? 'You follow the Night route beneath the throne and cut the chain no courtier could see. The borrowed king folds around a suddenly empty crown.'
          : 'Across Iliath, wardens close roads and Hearth doors open. Deprived of frightened voices, the crown chorus thins to one mortal breath—and stops.';
    return [narrative];
  }

  if (approach === 'lore') {
    return [
      'The contract and counter-oath expose the binding, but your voice cannot finish it. The king rises with half his chorus already arguing against him.',
      ...startKingEncounter(game, kingNpcId, approach, {
        hpFraction: 0.55,
        damageDelta: -2,
        description:
          'Contradictory oaths tear through the king. He rises diminished, fighting to force the chorus back into one voice.',
      }),
    ];
  }
  if (approach === 'guile') {
    return [
      'You reach the hidden crown-chain and cut deep, but not clean through. The king catches you beneath the throne, wounded before the first blow.',
      ...startKingEncounter(game, kingNpcId, approach, {
        hpFraction: 0.45,
        damageDelta: -1,
        description:
          'The hidden chain hangs half-severed from the king. Borrowed voices spill from the wound as he advances.',
      }),
    ];
  }
  return [
    'The routes and shelters isolate the throne from its chorus. The king still rises, but every missing voice makes his blows weaker.',
    ...startKingEncounter(game, kingNpcId, approach, {
      hpFraction: 0.7,
      damageDelta: -3,
      description:
        'Cut off from roads and sheltering towns, the king rises with a thin and faltering chorus.',
    }),
  ];
}
