import type { RaceId, SkillId } from './types';

export interface RaceDef {
  id: RaceId;
  name: string;
  adjective: string;
  blurb: string;
  skillLean: Partial<Record<SkillId, number>>;
  firstNames: string[];
}

export const RACES: Record<RaceId, RaceDef> = {
  ashborn: {
    id: 'ashborn',
    name: 'Ashborn',
    adjective: 'Ashborn',
    blurb: 'Numerous and ambitious, the Ashborn bind the world with spoken oaths, coin, and crowns.',
    skillLean: { might: 1 },
    firstNames: [
      'Aldric', 'Cora', 'Daven', 'Gareth', 'Jessa', 'Merek', 'Petra', 'Rook', 'Sera', 'Torin',
    ],
  },
  stonekin: {
    id: 'stonekin',
    name: 'Stonekin',
    adjective: 'Stonekin',
    blurb: 'Broad and enduring, the Stonekin cut lasting runes into rock and steel, and delve where others fear.',
    skillLean: { might: 1 },
    firstNames: [
      'Bruld', 'Dorn', 'Hilda', 'Korr', 'Marn', 'Ovar', 'Thurga', 'Vend', 'Yorga', 'Brenn',
    ],
  },
  veilfolk: {
    id: 'veilfolk',
    name: 'Veilfolk',
    adjective: 'Veilfolk',
    blurb: 'Long-lived and precise, the Veilfolk read the old script and remember costs the young forget.',
    skillLean: { lore: 1 },
    firstNames: [
      'Aelire', 'Cyrin', 'Elira', 'Faen', 'Liora', 'Nessa', 'Orin', 'Sylph', 'Vaeth', 'Yrene',
    ],
  },
  hearthsmall: {
    id: 'hearthsmall',
    name: 'Hearthsmall',
    adjective: 'Hearthsmall',
    blurb: 'Small and road-wise, the Hearthsmall mark hearth and path with quiet wards and quieter luck.',
    skillLean: { guile: 1 },
    firstNames: [
      'Bree', 'Pip', 'Milo', 'Nan', 'Fenn', 'Willa', 'Tibb', 'Cass', 'Rue', 'Dob',
    ],
  },
};

export const RACE_IDS: RaceId[] = ['ashborn', 'stonekin', 'veilfolk', 'hearthsmall'];

/** Soft racial bias per NPC role. Returns a weighted list to pick from. */
export function roleRaceBias(role: string): RaceId[] {
  switch (role) {
    case 'blacksmith':
    case 'guard':
    case 'marshal':
      return ['stonekin', 'stonekin', 'ashborn'];
    case 'priest':
      return ['veilfolk', 'veilfolk', 'ashborn'];
    case 'guild':
    case 'merchant':
    case 'shopkeeper':
      return ['ashborn', 'ashborn', 'hearthsmall'];
    case 'innkeeper':
    case 'thief':
      return ['hearthsmall', 'hearthsmall', 'ashborn'];
    default:
      return ['ashborn'];
  }
}
