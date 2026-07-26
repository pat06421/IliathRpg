import type { ClassName } from './GameState';
import type { Encounter, SkillId } from '../world/types';

export const LEVEL_CAP = 50;
export const SKILL_CAP = 25;
export const MAX_HP_PER_LEVEL = 4;

/**
 * Favored skills are weighted by repetition. The chosen skill rotates
 * deterministically with level, so saves and seeded worlds never affect gains.
 */
export const CLASS_FAVORED: Record<ClassName, SkillId[]> = {
  Wanderer: ['survival', 'might', 'guile', 'lore'],
  Sellsword: ['might', 'might', 'survival', 'guile'],
  Scholar: ['lore', 'lore', 'guile', 'survival'],
  Scout: ['survival', 'guile', 'survival', 'might'],
  Mendicant: ['lore', 'guile', 'survival', 'lore'],
};

export function xpToNext(level: number): number {
  if (level >= LEVEL_CAP) return 0;
  return 50 + Math.max(1, level) * 20;
}

export function levelUpGains(
  level: number,
  className: ClassName,
): { maxHp: number; skill: SkillId } {
  const weighted = CLASS_FAVORED[className];
  return {
    maxHp: MAX_HP_PER_LEVEL,
    skill: weighted[(Math.max(2, level) - 2) % weighted.length]!,
  };
}

export function xpForKill(level: number): number {
  return 15 + Math.max(1, level) * 8;
}

type EncounterBase = Omit<Encounter, 'level' | 'xp'> &
  Partial<Pick<Encounter, 'level' | 'xp'>>;

/**
 * Level 1 preserves the authored base encounter. Higher levels increase
 * durability faster than damage to avoid sudden one-shot difficulty spikes.
 */
export function scaleEncounter(base: EncounterBase, level: number): Encounter {
  const scaledLevel = Math.max(1, Math.min(LEVEL_CAP, Math.round(level)));
  const steps = scaledLevel - 1;
  return {
    ...base,
    level: scaledLevel,
    xp: base.xp ?? xpForKill(scaledLevel),
    hp: Math.max(1, Math.round(base.hp * (1 + steps * 0.12))),
    damage: Math.max(1, Math.round(base.damage * (1 + steps * 0.055))),
    gold: Math.max(0, Math.round(base.gold * (1 + steps * 0.06))),
  };
}
