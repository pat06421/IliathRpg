import { DUNGEON_THEMES } from '../gen/dungeons/themes';
import { pickWeighted } from '../gen/primitives';
import { createRng, hashString, type Rng } from '../gen/rng';
import type { CombatTag, Encounter } from '../world/types';
import { scaleEncounter } from './progression';

export type MonsterHabitat = 'road' | 'dungeon';

export interface MonsterDef {
  id: string;
  name: string;
  description: string;
  tag: CombatTag;
  hp: number;
  damage: number;
  goldMin: number;
  goldMax: number;
  fleeChance: number;
  /** Morale-break resistance; 100 is the default. */
  morale?: number;
  lootDefId?: string;
  weight: number;
  habitats: MonsterHabitat[];
  /** Optional dungeon-theme bias (theme ids). */
  themes?: string[];
}

export const MONSTER_CATALOG: MonsterDef[] = [
  {
    id: 'highway_brigand',
    name: 'highway brigand',
    description: 'A masked figure steps from the brush, blade drawn.',
    tag: 'bandit',
    hp: 12,
    damage: 4,
    goldMin: 8,
    goldMax: 20,
    fleeChance: 0.55,
    weight: 3,
    habitats: ['road', 'dungeon'],
    themes: ['mine'],
  },
  {
    id: 'hungry_wolf',
    name: 'hungry wolf',
    description: 'A lean wolf bars the path, ribs sharp under fur.',
    tag: 'beast',
    hp: 10,
    damage: 5,
    goldMin: 0,
    goldMax: 0,
    fleeChance: 0.4,
    lootDefId: 'travel_rations',
    weight: 3,
    habitats: ['road'],
  },
  {
    id: 'lost_cultist',
    name: 'lost cultist',
    description: 'A robed stranger mutters and raises a rusted sickle.',
    tag: 'cult',
    hp: 14,
    damage: 5,
    goldMin: 5,
    goldMax: 15,
    fleeChance: 0.35,
    lootDefId: 'healing_draught',
    weight: 2,
    habitats: ['road', 'dungeon'],
    themes: ['ruined_temple'],
  },
  {
    id: 'toll_keeper',
    name: 'toll-keeper',
    description: 'Steel rings as the toll-keeper meets your charge.',
    tag: 'bandit',
    hp: 12,
    damage: 4,
    goldMin: 10,
    goldMax: 14,
    fleeChance: 0.35,
    weight: 1,
    habitats: ['road'],
  },
  {
    id: 'angry_toll_keeper',
    name: 'angry toll-keeper',
    description: 'The toll-keeper spots you and shouts!',
    tag: 'bandit',
    hp: 11,
    damage: 4,
    goldMin: 8,
    goldMax: 12,
    fleeChance: 0.4,
    weight: 1,
    habitats: ['road'],
  },
  {
    id: 'crypt_thrall',
    name: 'crypt thrall',
    description: 'Bone and rag lurch from the dark, jaw clicking.',
    tag: 'undead',
    hp: 18,
    damage: 6,
    goldMin: 18,
    goldMax: 30,
    fleeChance: 0.25,
    lootDefId: 'glowing_orb',
    weight: 3,
    habitats: ['dungeon'],
    themes: ['crypt', 'barrow'],
  },
  {
    id: 'barrow_wight',
    name: 'barrow wight',
    description: 'A cold shape peels from the burial earth.',
    tag: 'undead',
    hp: 20,
    damage: 6,
    goldMin: 20,
    goldMax: 32,
    fleeChance: 0.22,
    lootDefId: 'widow_coin',
    weight: 2,
    habitats: ['dungeon'],
    themes: ['barrow', 'crypt'],
  },
  {
    id: 'shaft_bruiser',
    name: 'shaft bruiser',
    description: 'A scarred digger swings a pick like a warhammer.',
    tag: 'bandit',
    hp: 17,
    damage: 6,
    goldMin: 15,
    goldMax: 28,
    fleeChance: 0.3,
    lootDefId: 'iron_nail_bundle',
    weight: 3,
    habitats: ['dungeon'],
    themes: ['mine'],
  },
  {
    id: 'cave_howler',
    name: 'cave howler',
    description: 'Something half-wolf and half-hunger screams in the shaft.',
    tag: 'beast',
    hp: 16,
    damage: 7,
    goldMin: 0,
    goldMax: 6,
    fleeChance: 0.28,
    lootDefId: 'beast_hide',
    weight: 2,
    habitats: ['dungeon', 'road'],
    themes: ['mine', 'flooded_vault'],
  },
  {
    id: 'cistern_lurker',
    name: 'cistern lurker',
    description: 'Wet limbs haul a dripping mass onto the walkway.',
    tag: 'beast',
    hp: 19,
    damage: 6,
    goldMin: 10,
    goldMax: 22,
    fleeChance: 0.2,
    lootDefId: 'brackish_pearl',
    weight: 3,
    habitats: ['dungeon'],
    themes: ['flooded_vault'],
  },
  {
    id: 'fallen_acolyte',
    name: 'fallen acolyte',
    description: 'A ruined choir-voice chants as a sickle catches the light.',
    tag: 'cult',
    hp: 18,
    damage: 6,
    goldMin: 16,
    goldMax: 28,
    fleeChance: 0.25,
    lootDefId: 'ash_incense',
    weight: 3,
    habitats: ['dungeon'],
    themes: ['ruined_temple'],
  },
  {
    id: 'roadside_reaver',
    name: 'roadside reaver',
    description: 'A leather-clad cutthroat steps from a ditch, grinning.',
    tag: 'bandit',
    hp: 13,
    damage: 5,
    goldMin: 10,
    goldMax: 22,
    fleeChance: 0.5,
    lootDefId: 'travel_rations',
    weight: 2,
    habitats: ['road'],
  },
  {
    id: 'mire_adder',
    name: 'mire adder',
    description: 'A thick serpent uncoils from wet grass, eyes flat and bright.',
    tag: 'beast',
    hp: 9,
    damage: 6,
    goldMin: 0,
    goldMax: 0,
    fleeChance: 0.45,
    lootDefId: 'adder_venom',
    weight: 2,
    habitats: ['road'],
  },
  {
    id: 'ash_pilgrim',
    name: 'ash pilgrim',
    description: 'A soot-faced zealot blocks the road with a burning brand.',
    tag: 'cult',
    hp: 15,
    damage: 5,
    goldMin: 6,
    goldMax: 16,
    fleeChance: 0.3,
    lootDefId: 'ash_incense',
    weight: 2,
    habitats: ['road', 'dungeon'],
    themes: ['ruined_temple'],
  },
  {
    id: 'hedge_robber',
    name: 'hedge robber',
    description: 'A mud-cloaked robber rises from the ditch with a chipped cleaver.',
    tag: 'bandit',
    hp: 10,
    damage: 4,
    goldMin: 4,
    goldMax: 13,
    fleeChance: 0.65,
    morale: 70,
    weight: 3,
    habitats: ['road'],
  },
  {
    id: 'feral_boar',
    name: 'feral boar',
    description: 'A scarred boar lowers its tusks and tears up the verge.',
    tag: 'beast',
    hp: 17,
    damage: 6,
    goldMin: 0,
    goldMax: 0,
    fleeChance: 0.25,
    morale: 130,
    lootDefId: 'travel_rations',
    weight: 2,
    habitats: ['road'],
  },
  {
    id: 'plague_crow_swarm',
    name: 'plague-crow swarm',
    description: 'Black wings boil from a dead tree, beaks bright with fever.',
    tag: 'beast',
    hp: 11,
    damage: 5,
    goldMin: 0,
    goldMax: 4,
    fleeChance: 0.5,
    morale: 80,
    lootDefId: 'ash_incense',
    weight: 2,
    habitats: ['road'],
  },
  {
    id: 'oath_deserter',
    name: 'oath deserter',
    description: 'A discarded crown tabard hangs from a veteran with nowhere left to go.',
    tag: 'bandit',
    hp: 16,
    damage: 6,
    goldMin: 9,
    goldMax: 24,
    fleeChance: 0.42,
    morale: 110,
    lootDefId: 'field_bandage',
    weight: 2,
    habitats: ['road'],
  },
  {
    id: 'shrine_defiler',
    name: 'shrine defiler',
    description: 'A zealot drags a smoking brand across the old roadside marks.',
    tag: 'cult',
    hp: 16,
    damage: 6,
    goldMin: 7,
    goldMax: 18,
    fleeChance: 0.28,
    morale: 125,
    lootDefId: 'pilgrim_badge',
    weight: 2,
    habitats: ['road', 'dungeon'],
    themes: ['ruined_temple'],
  },
  {
    id: 'grave_robber',
    name: 'grave robber',
    description: 'A spade drops and a desperate looter draws a narrow blade.',
    tag: 'bandit',
    hp: 13,
    damage: 5,
    goldMin: 10,
    goldMax: 21,
    fleeChance: 0.58,
    morale: 75,
    lootDefId: 'grave_cloth',
    weight: 2,
    habitats: ['road', 'dungeon'],
    themes: ['crypt', 'barrow'],
  },
  {
    id: 'bone_cantor',
    name: 'bone cantor',
    description: 'A jawless skeleton hums through the ribs of the dead.',
    tag: 'undead',
    hp: 19,
    damage: 6,
    goldMin: 12,
    goldMax: 25,
    fleeChance: 0.18,
    morale: 180,
    lootDefId: 'bone_charm',
    weight: 3,
    habitats: ['dungeon'],
    themes: ['crypt'],
  },
  {
    id: 'grave_lantern',
    name: 'grave lantern',
    description: 'A corpse-light sways inside a cage of blackened ribs.',
    tag: 'undead',
    hp: 15,
    damage: 7,
    goldMin: 8,
    goldMax: 20,
    fleeChance: 0.32,
    morale: 140,
    lootDefId: 'glowing_orb',
    weight: 2,
    habitats: ['dungeon'],
    themes: ['crypt'],
  },
  {
    id: 'mound_revenant',
    name: 'mound revenant',
    description: 'An old warrior pulls free of the turf, bronze green in its fist.',
    tag: 'undead',
    hp: 22,
    damage: 7,
    goldMin: 17,
    goldMax: 31,
    fleeChance: 0.16,
    morale: 190,
    lootDefId: 'widow_coin',
    weight: 3,
    habitats: ['dungeon'],
    themes: ['barrow'],
  },
  {
    id: 'rootbound_dead',
    name: 'rootbound dead',
    description: 'Roots pull a buried body upright and work its limbs like cords.',
    tag: 'undead',
    hp: 24,
    damage: 6,
    goldMin: 6,
    goldMax: 18,
    fleeChance: 0.12,
    morale: 210,
    lootDefId: 'grave_cloth',
    weight: 2,
    habitats: ['dungeon'],
    themes: ['barrow'],
  },
  {
    id: 'claim_jumper',
    name: 'claim jumper',
    description: 'A dust-caked prospector levels a stolen crosspick.',
    tag: 'bandit',
    hp: 15,
    damage: 6,
    goldMin: 13,
    goldMax: 27,
    fleeChance: 0.46,
    morale: 90,
    lootDefId: 'miners_lamp',
    weight: 3,
    habitats: ['dungeon'],
    themes: ['mine'],
  },
  {
    id: 'powder_cutthroat',
    name: 'powder cutthroat',
    description: 'A grinning miner carries a lit fuse in one hand and a hatchet in the other.',
    tag: 'bandit',
    hp: 18,
    damage: 7,
    goldMin: 16,
    goldMax: 30,
    fleeChance: 0.34,
    morale: 120,
    lootDefId: 'tinder_box',
    weight: 2,
    habitats: ['dungeon'],
    themes: ['mine'],
  },
  {
    id: 'sluice_eel',
    name: 'sluice eel',
    description: 'A pale eel as thick as a mast whips across the flooded stones.',
    tag: 'beast',
    hp: 17,
    damage: 8,
    goldMin: 0,
    goldMax: 7,
    fleeChance: 0.38,
    morale: 105,
    lootDefId: 'adder_venom',
    weight: 3,
    habitats: ['dungeon'],
    themes: ['flooded_vault'],
  },
  {
    id: 'drowned_crawler',
    name: 'drowned crawler',
    description: 'Too many jointed limbs feel along the stones beneath the water.',
    tag: 'beast',
    hp: 23,
    damage: 7,
    goldMin: 5,
    goldMax: 17,
    fleeChance: 0.2,
    morale: 160,
    lootDefId: 'brackish_pearl',
    weight: 2,
    habitats: ['dungeon'],
    themes: ['flooded_vault'],
  },
  {
    id: 'idol_zealot',
    name: 'idol zealot',
    description: 'A masked worshipper advances behind a splintered saint.',
    tag: 'cult',
    hp: 19,
    damage: 7,
    goldMin: 12,
    goldMax: 25,
    fleeChance: 0.24,
    morale: 150,
    lootDefId: 'silver_amulet',
    weight: 3,
    habitats: ['dungeon'],
    themes: ['ruined_temple'],
  },
  {
    id: 'incense_witch',
    name: 'incense witch',
    description: 'Grey smoke coils from the censers of a figure with ash-white eyes.',
    tag: 'cult',
    hp: 16,
    damage: 8,
    goldMin: 14,
    goldMax: 28,
    fleeChance: 0.3,
    morale: 135,
    lootDefId: 'ash_incense',
    weight: 2,
    habitats: ['dungeon'],
    themes: ['ruined_temple'],
  },
];

function poolFor(
  habitat: MonsterHabitat,
  opts?: { themeId?: string; tag?: CombatTag; ids?: string[] },
): MonsterDef[] {
  let pool = MONSTER_CATALOG.filter((m) => m.habitats.includes(habitat));
  if (opts?.ids?.length) {
    const byId = pool.filter((m) => opts.ids!.includes(m.id));
    if (byId.length) return byId;
  }
  if (opts?.themeId) {
    const theme = DUNGEON_THEMES.find((t) => t.id === opts.themeId);
    const tag = opts.tag ?? theme?.combatTag;
    const themed = pool.filter((m) => !m.themes || m.themes.includes(opts.themeId!));
    if (tag) {
      const tagged = themed.filter((m) => m.tag === tag);
      if (tagged.length) return tagged;
    }
    if (themed.length) return themed;
  }
  if (opts?.tag) {
    const tagged = pool.filter((m) => m.tag === opts.tag);
    if (tagged.length) return tagged;
  }
  return pool;
}

export function pickMonster(
  rng: Rng,
  habitat: MonsterHabitat,
  opts?: { themeId?: string; tag?: CombatTag; ids?: string[] },
): MonsterDef {
  const pool = poolFor(habitat, opts);
  return pickWeighted(rng, pool.length ? pool : MONSTER_CATALOG);
}

export function monsterToEncounter(monster: MonsterDef, rng: Rng, level: number, nameOverride?: string): Encounter {
  const gold =
    monster.goldMax <= monster.goldMin
      ? monster.goldMin
      : rng.int(monster.goldMin, monster.goldMax);
  return scaleEncounter(
    {
      name: nameOverride ?? monster.name,
      description: nameOverride
        ? `${nameOverride} lunges from the dark!`
        : monster.description,
      tag: monster.tag,
      hp: monster.hp,
      damage: monster.damage,
      gold,
      lootDefId: monster.lootDefId,
      fleeChance: monster.fleeChance,
      morale: monster.morale,
    },
    level,
  );
}

export function roadCombatEncounter(rng: Rng, level: number): Encounter {
  const monster = pickMonster(rng, 'road');
  return monsterToEncounter(monster, rng, level);
}

export function dungeonFoeEncounter(
  name: string,
  level = 1,
  opts?: { themeId?: string; rng?: Rng },
): Encounter {
  const rng =
    opts?.rng ??
    createRng(hashString(`foe:${name}:${opts?.themeId ?? ''}`) ^ (level * 9973));
  const monster = pickMonster(rng, 'dungeon', { themeId: opts?.themeId });
  return monsterToEncounter(monster, rng, level, name);
}

export function monsterById(id: string): MonsterDef | undefined {
  return MONSTER_CATALOG.find((m) => m.id === id);
}
