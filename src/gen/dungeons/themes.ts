import type { CombatTag } from '../../world/types';
import { pickWeighted } from '../primitives';
import type { Rng } from '../rng';

export interface DungeonTheme {
  id: string;
  weight: number;
  /** Higher threat prefers these when bias applies. */
  highThreatBias?: number;
  noun: string[];
  adjective: string[];
  foeNames: string[];
  lesserFoeNames: string[];
  combatTag: CombatTag;
  trapNames: string[];
  chestName: string;
  keyDefId: 'bone_key' | 'iron_key' | 'rusted_gate_key' | 'brass_key';
  lootCommon: string[];
  lootRare: string[];
  shortLabels: {
    sideA: string;
    sideB: string;
    path: string;
    stairs: string;
    floor2: string;
    approach: string;
    boss: string;
    pocket: string;
  };
  flavor: {
    entrance: string;
    hub: string;
    boss: string;
    side: string;
    path: string;
    approach: string;
  };
}

export const DUNGEON_THEMES: DungeonTheme[] = [
  {
    id: 'crypt',
    weight: 3,
    noun: ['Crypt', 'Catacombs', 'Ossuary'],
    adjective: ['Forgotten', 'Ashen', 'Whispering', 'Hollow'],
    foeNames: ['Bone Warden', 'Crypt Thrall', 'Ash Stalker', 'Vault Guardian'],
    lesserFoeNames: ['Bone Cantor', 'Grave Lantern', 'Crypt Thrall', 'Ash Stalker'],
    combatTag: 'undead',
    trapNames: ['falling stones', 'spike plate', 'collapsing niche'],
    chestName: 'iron-bound chest',
    keyDefId: 'bone_key',
    lootCommon: ['healing_draught', 'bone_charm', 'widow_coin', 'grave_cloth', 'field_bandage'],
    lootRare: ['moonpearl', 'ashen_circlet', 'glowing_orb', 'grave_cloth', 'ironroot_elixir'],
    shortLabels: {
      sideA: 'side chapel',
      sideB: 'store room',
      path: 'corridor',
      stairs: 'stairwell',
      floor2: 'lower hall',
      approach: 'antechamber',
      boss: 'sanctum',
      pocket: 'niche',
    },
    flavor: {
      entrance: 'A cracked stone arch sinks into the earth. Cold air breathes from below.',
      hub: 'Pillars lean like tired giants. Passages branch into dark throats.',
      boss: 'The heart of the delve. Bones arranged in a spiral. The dark watches back.',
      side: 'Collapsed pews and a cracked altar. Something glints beneath rubble.',
      path: 'Damp stone walls glitter with moisture. Bones crunch underfoot.',
      approach: 'A draft pulls toward a final arch. Something waits beyond.',
    },
  },
  {
    id: 'mine',
    weight: 2,
    highThreatBias: 1,
    noun: ['Mine', 'Delve', 'Shaft'],
    adjective: ['Collapsed', 'Deep', 'Iron', 'Guttering'],
    foeNames: ['Shaft Bruiser', 'Pick-Gang Chief', 'Cave Howler', 'Ore Warden'],
    lesserFoeNames: ['Claim Jumper', 'Powder Cutthroat', 'Shaft Bruiser', 'Pick-Gang Hand'],
    combatTag: 'bandit',
    trapNames: ['loose timber', 'ore slide', 'gas pocket'],
    chestName: 'ore strongbox',
    keyDefId: 'iron_key',
    lootCommon: ['travel_rations', 'healing_draught', 'bone_charm', 'iron_nail_bundle', 'miners_lamp'],
    lootRare: ['stormedge', 'chain_shirt', 'moonpearl', 'riveted_coat', 'steel_hatchet', 'rune_cleaver', 'oath_maul'],
    shortLabels: {
      sideA: 'side drift',
      sideB: 'tool cache',
      path: 'haulage way',
      stairs: 'ladder shaft',
      floor2: 'deep gallery',
      approach: 'ore face',
      boss: 'foreman vault',
      pocket: 'alcove',
    },
    flavor: {
      entrance: 'Boards brace a black mouth in the hillside. The air tastes of rust and wet stone.',
      hub: 'Cart rails fork into darkness. Pick-marks scar every wall.',
      boss: 'A chamber cut for someone who thought they owned the hill. They were wrong.',
      side: 'A drift collapses into rubble. Old tools lean where miners fled.',
      path: 'The haulage way echoes. Water drips from a propped beam.',
      approach: 'The tunnel widens. Ahead, a barred gate of scrap iron.',
    },
  },
  {
    id: 'barrow',
    weight: 2,
    noun: ['Barrow', 'Mound', 'Howe'],
    adjective: ['Sunken', 'Grassy', 'Old', 'Windy'],
    foeNames: ['Barrow Wight', 'Mound Guard', 'Turf Revenant', 'Howe Stalker'],
    lesserFoeNames: ['Mound Revenant', 'Rootbound Dead', 'Turf Revenant', 'Howe Stalker'],
    combatTag: 'undead',
    trapNames: ['collapsing sod', 'pit of bones', 'rune snare'],
    chestName: 'burial casket',
    keyDefId: 'bone_key',
    lootCommon: ['widow_coin', 'bone_charm', 'healing_draught', 'grave_cloth', 'field_bandage'],
    lootRare: ['sunburst_pendant', 'ashen_circlet', 'moonpearl', 'widow_coin', 'warden_hauberk'],
    shortLabels: {
      sideA: 'side chamber',
      sideB: 'grave niche',
      path: 'passage',
      stairs: 'earthen stair',
      floor2: 'lower chamber',
      approach: 'threshold',
      boss: 'burial hall',
      pocket: 'cist',
    },
    flavor: {
      entrance: 'A turf-cut mouth opens under a low mound. Wind moans across the hill.',
      hub: 'Packed earth and old timber. Passages curve like ribs.',
      boss: 'A long burial hall. Offerings lie where fear left them.',
      side: 'A side chamber of stacked stones. Something was buried in haste.',
      path: 'The passage dips. Roots claw through the ceiling.',
      approach: 'Stone slabs frame a dark threshold. The air grows colder.',
    },
  },
  {
    id: 'flooded_vault',
    weight: 2,
    highThreatBias: 2,
    noun: ['Vault', 'Cistern', 'Reservoir'],
    adjective: ['Flooded', 'Drowned', 'Sunken', 'Brackish'],
    foeNames: ['Drowned Keeper', 'Cistern Beast', 'Vault Lurker', 'Tide Thrall'],
    lesserFoeNames: ['Sluice Eel', 'Drowned Crawler', 'Cistern Lurker', 'Cave Howler'],
    combatTag: 'beast',
    trapNames: ['slick ledge', 'rising sluice', 'rotten grate'],
    chestName: 'waterproof chest',
    keyDefId: 'rusted_gate_key',
    lootCommon: ['healing_draught', 'silver_amulet', 'travel_rations', 'field_bandage', 'tinder_box'],
    lootRare: ['moonpearl', 'glowing_orb', 'stormedge', 'brackish_pearl', 'oathplate'],
    shortLabels: {
      sideA: 'side cistern',
      sideB: 'pump room',
      path: 'flooded hall',
      stairs: 'wet stair',
      floor2: 'lower reservoir',
      approach: 'gate chamber',
      boss: 'deep vault',
      pocket: 'ledge',
    },
    flavor: {
      entrance: 'Water laps at the threshold. A grate hangs half-open over black water.',
      hub: 'Arches drip. Walkways skirt a sunken court.',
      boss: 'The deep vault breathes damp cold. Something large moved the water recently.',
      side: 'A side cistern. Ripples move when they should not.',
      path: 'The flooded hall forces careful steps. Echoes come late.',
      approach: 'A gate chamber, bars furred with green. Beyond: deeper dark.',
    },
  },
  {
    id: 'ruined_temple',
    weight: 2,
    highThreatBias: 2,
    noun: ['Temple', 'Shrine', 'Sanctum'],
    adjective: ['Ruined', 'Desecrated', 'Broken', 'Silent'],
    foeNames: ['Fallen Acolyte', 'Idol Warden', 'Choir Shade', 'Altar Beast'],
    lesserFoeNames: ['Idol Zealot', 'Incense Witch', 'Fallen Acolyte', 'Shrine Defiler'],
    combatTag: 'cult',
    trapNames: ['falling idol', 'blessed snare', 'false floor'],
    chestName: 'offering chest',
    keyDefId: 'brass_key',
    lootCommon: ['healing_draught', 'silver_amulet', 'sunburst_pendant', 'ash_incense', 'pilgrim_badge'],
    lootRare: ['sunburst_pendant', 'ashen_circlet', 'moonpearl', 'ash_incense', 'veil_rapier', 'greater_draught'],
    shortLabels: {
      sideA: 'side chapel',
      sideB: 'vestry',
      path: 'nave',
      stairs: 'choir stair',
      floor2: 'crypt nave',
      approach: 'high altar',
      boss: 'inner sanctum',
      pocket: 'confessional',
    },
    flavor: {
      entrance: 'Broken pillars frame a doorway. Faded sunburst carvings watch the road.',
      hub: 'A unroofed court of cracked mosaics. Passages open like wounds.',
      boss: 'The inner sanctum. The altar is wrong — and something stands where prayer should.',
      side: 'A side chapel of toppled saints. Dust holds the shape of kneeling.',
      path: 'The nave stretches on. Ash and incense ghosts the air.',
      approach: 'Before the high altar, a chill like held breath.',
    },
  },
];

export function pickTheme(rng: Rng, threat: number): DungeonTheme {
  const entries = DUNGEON_THEMES.map((t) => ({
    ...t,
    weight: t.weight + (threat >= 10 ? t.highThreatBias ?? 0 : 0),
  }));
  return pickWeighted(rng, entries);
}

export function dungeonDisplayName(theme: DungeonTheme, rng: Rng): string {
  return `${rng.pick(theme.adjective)} ${rng.pick(theme.noun)}`;
}
