import type { Rng } from '../gen/rng';
import type { Settlement } from '../world/types';

/** Stage 5 is the aftermath: the crown is broken and the crisis recedes. */
export type CrisisStage = 0 | 1 | 2 | 3 | 4 | 5;
export type StoryFlags = Record<string, boolean | number | string>;
export type SuccessionId = 'empty' | 'steward' | 'hearth_council' | 'circle_interim';

export function crisisStage(flags: StoryFlags | undefined): CrisisStage {
  if (!flags) return 0;
  if (flags.king_defeated || flags.chronicle_complete) return 5;
  if (flags.has_runeblade || flags.dragon_ally) return 4;
  if (flags.knows_truth) return 3;
  if (flags.knows_wardens) return 2;
  if (flags.heard_dig) return 1;
  return 0;
}

const TRAVEL_LINES: Record<Exclude<CrisisStage, 0>, string[]> = {
  1: [
    'A covered cart passes the other way. Someone inside coughs once, then goes carefully quiet.',
    'At a roadside cot, a traveler lies awake and still while their family avoids the word sickness.',
  ],
  2: [
    'The next milepost stands empty of notices. Travelers nod agreement before anyone has spoken.',
    'A road gang works without song or complaint, each face wearing the same patient calm.',
  ],
  3: [
    'Voices from a distant camp rise together on the same word, then stop as one.',
    'The road ahead falls into a wrong hush. Even quarrelling crows seem to share one mind.',
  ],
  4: [
    'On the capital road, strangers turn toward the same unseen sound with borrowed hunger in their eyes.',
    'The realm holds its breath. Every chimney ahead sends smoke in the same direction.',
  ],
  5: [
    'Travelers argue cheerfully over directions, contradicting one another the whole way.',
    'Someone has repainted a milepost by hand, in their own crooked lettering, with no warrant at all.',
  ],
};

const AFTERMATH_PLACE_LINES: Record<SuccessionId, (name: string) => string> = {
  empty: (name) => `${name} governs itself by argument now, and seems to prefer the noise.`,
  steward: (name) => `A steward's notices hang in ${name}, each one read aloud before it is posted.`,
  hearth_council: (name) => `Lodge council business fills the tables in ${name}, stew first and policy after.`,
  circle_interim: (name) => `Interim contracts are pinned up in ${name}, dated and openly revocable.`,
};

const AFTERMATH_RUMOR_LINES: Record<SuccessionId, string> = {
  empty: `"No one sits it. Strange thing — we disagree more and get robbed of less."`,
  steward: `"The steward reads every order out loud before signing. Learned that lesson the hard way, I'd say."`,
  hearth_council: `"The lodges hold council where the court used to. First thing they voted was more beds."`,
  circle_interim: `"The Circle keeps the books until we sort ourselves out. Dull as ditchwater, and nobody's bound by it."`,
};

export function travelCrisisLine(stage: CrisisStage, rng: Rng): string | null {
  if (stage === 0) return null;
  return rng.pick(TRAVEL_LINES[stage]);
}

export function placeCrisisLine(
  stage: CrisisStage,
  settlement: Settlement,
  succession?: SuccessionId | null,
): string | null {
  if (stage === 5) {
    if (succession) return AFTERMATH_PLACE_LINES[succession](settlement.name);
    return `${settlement.name} is loud again — ordinary disagreements, ordinary voices, and no crown to end them.`;
  }
  switch (stage) {
    case 1:
      return `${settlement.name} keeps extra beds near the fire. Nobody calls the stillness in them a sickness aloud.`;
    case 2:
      return `People in ${settlement.name} yield the path too readily, their arguments ending before either side speaks.`;
    case 3:
      return `A wrong hush lies over ${settlement.name}; now and then a whole room seems to breathe with one pair of lungs.`;
    case 4:
      return `${settlement.name} waits beneath the crown's borrowed hunger, every ordinary voice pressed thin but not yet silent.`;
    default:
      return null;
  }
}

export function rumorCrisisLine(
  stage: CrisisStage,
  succession?: SuccessionId | null,
): string | null {
  if (stage === 5) {
    if (succession) return AFTERMATH_RUMOR_LINES[succession];
    return `"The King of Chains is done. Nobody's decided what sits there next, and folk are in no hurry to be told."`;
  }
  switch (stage) {
    case 1:
      return `"They call it Quiet Sickness. It follows the dig roads and fills ordinary beds first."`;
    case 2:
      return `"The wardens do more than guard ruins. Folk near their roads agree too easily, like disagreement was taken from them."`;
    case 3:
      return `"The old oath is teaching the realm one voice. Listen when a crowded room goes quiet all at once."`;
    case 4:
      return `"The throne is pulling every oath tight. Soon the realm speaks with the king's hunger, or it breaks the binding."`;
    default:
      return null;
  }
}

const CRISIS_LANDMARKS: Record<Exclude<CrisisStage, 0>, string[]> = {
  1: ['an abandoned sick-cart with its blankets burned', 'a roadside cot screened by gray linen'],
  2: ['a milepost stripped of every warrant', 'a work camp silent despite a dozen laborers'],
  3: ['a shrine where every votive bears the same handwriting', 'a village bell tied still with black cord'],
  4: ['a crown marker split by roots from below', 'a procession of empty carts all facing the capital'],
  5: ['a toppled crown marker being used as a bench', 'a milegate rehung by whoever lives nearest it'],
};

export function crisisLandmarks(stage: CrisisStage): string[] {
  if (stage === 0) return [];
  return CRISIS_LANDMARKS[stage];
}

export function roadThreatNudge(stage: CrisisStage): number {
  if (stage <= 1 || stage === 5) return 0;
  if (stage === 2) return 1;
  return 2;
}

/** Aftermath roads calm down; crisis-gated pressure and vignettes retire. */
export function crisisDangerStage(stage: CrisisStage): CrisisStage {
  return stage === 5 ? 0 : stage;
}
