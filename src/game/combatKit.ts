import type { CombatIntent, CombatTag } from '../world/types';
import type { Rng } from '../gen/rng';

export type CombatVerb = 'strike' | 'guard' | 'feint' | 'read' | 'press';

/** Player verbs that blunt or punish a given foe intent. */
export const INTENT_BEATS: Record<CombatIntent, CombatVerb[]> = {
  strike: [],
  heavy: ['guard', 'read'],
  feint: ['read', 'feint'],
  chant: ['read'],
  spring: ['press', 'guard'],
};

const TAG_INTENTS: Record<CombatTag, { intent: CombatIntent; weight: number }[]> = {
  bandit: [
    { intent: 'strike', weight: 3 },
    { intent: 'heavy', weight: 2 },
    { intent: 'feint', weight: 2 },
  ],
  beast: [
    { intent: 'strike', weight: 2 },
    { intent: 'spring', weight: 3 },
    { intent: 'heavy', weight: 1 },
  ],
  cult: [
    { intent: 'strike', weight: 2 },
    { intent: 'chant', weight: 3 },
    { intent: 'feint', weight: 1 },
  ],
  undead: [
    { intent: 'strike', weight: 2 },
    { intent: 'heavy', weight: 3 },
    { intent: 'chant', weight: 1 },
  ],
  boss: [
    { intent: 'strike', weight: 2 },
    { intent: 'heavy', weight: 2 },
    { intent: 'chant', weight: 2 },
    { intent: 'feint', weight: 1 },
  ],
};

export function defaultMorale(tag: CombatTag | undefined): number {
  if (tag === 'boss') return 9999;
  if (tag === 'undead') return 120;
  return 100;
}

export function rollIntent(tag: CombatTag | undefined, rng: Rng): CombatIntent {
  const table = TAG_INTENTS[tag ?? 'bandit'];
  const total = table.reduce((sum, e) => sum + e.weight, 0);
  let roll = rng.next() * total;
  for (const entry of table) {
    roll -= entry.weight;
    if (roll < 0) return entry.intent;
  }
  return table[table.length - 1]!.intent;
}

export function intentLine(name: string, intent: CombatIntent): string {
  switch (intent) {
    case 'heavy':
      return `${name} winds up for a crushing blow.`;
    case 'feint':
      return `${name} shifts weight, ready to slip past your guard.`;
    case 'chant':
      return `${name} begins a low, binding chant.`;
    case 'spring':
      return `${name} bunches to spring.`;
    default:
      return `${name} steadies for a straight attack.`;
  }
}

export function intentPrompt(name: string, intent: CombatIntent): string {
  const beats = INTENT_BEATS[intent];
  const line = intentLine(name, intent);
  if (!beats.length) return line;
  return `${line} (${beats.join('/')})`;
}

export function canMoraleBreak(tag: CombatTag | undefined, morale: number | undefined): boolean {
  if (tag === 'boss') return false;
  if ((morale ?? 100) >= 9000) return false;
  return true;
}

export function verbCountersIntent(verb: CombatVerb, intent: CombatIntent | undefined): boolean {
  if (!intent) return false;
  return INTENT_BEATS[intent].includes(verb);
}
