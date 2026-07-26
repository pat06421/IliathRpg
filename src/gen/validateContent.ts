import { FACTION_IDS, GUILD_DEFS } from '../game/guilds';
import { MONSTER_CATALOG } from '../game/monsters';
import { TRAVEL_VIGNETTES } from '../game/travelVignettes';
import { BASE_ITEM_DEFS } from '../items/defs';
import { STORY_ITEM_DEFS } from '../story/chronicle';
import type { FactionId, ItemDef, Quest, SettlementFeature, World } from '../world/types';
import { DUNGEON_THEMES } from './dungeons/themes';
import { LOOT_TABLES } from './lootTables';
import { NPC_ARCHETYPES } from './npcArchetypes';
import { QUEST_CATALOG } from './quests/catalog';

const VALID_FEATURES: SettlementFeature[] = [
  'inn',
  'temple',
  'outskirts',
  'market',
  'smith',
  'general',
  'guild',
  'residential',
  'castle',
  'graveyard',
  'dungeon',
  'charter',
];

const VALID_TAGS = new Set(['beast', 'bandit', 'cult', 'undead', 'boss']);
const VALID_HABITATS = new Set(['road', 'dungeon']);
const VALID_CHRONICLE_TOOL_FLAGS = new Set([
  'charter_route',
  'circle_papers',
  'temple_oath_lore',
  'night_infiltration',
  'hearth_shelter',
]);

/** Anchors the Chronicle beats resolve against; a missing one strands the story. */
const REQUIRED_STORY_ANCHORS = [
  'place:dig_site',
  'npc:crown_captain',
  'npc:temple_scribe',
  'npc:rune_warden_1',
  'npc:rune_warden_2',
  'npc:rune_warden_3',
  'place:dragon_roost',
  'npc:dragon',
  'place:throne',
  'npc:king',
];

/** Items planted or granted by guild quest packs; typos here break boards silently. */
const GUILD_QUEST_ITEM_IDS = [
  'delver_badge',
  'sealed_warrant',
  'spice_crate',
  'circle_contract',
  'caravan_manifest',
  'forged_seal',
  'debt_marker',
  'sunburst_seal',
  'corrupted_ash',
  'archive_scrap',
  'lifted_purse',
  'sealed_crate',
  'fenced_silver',
  'forged_papers',
  'tool_bundle',
  'feast_basket',
  'aid_parcel',
];

export interface ContentValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
  counts: {
    items: number;
    monsters: number;
    vignettes: number;
    questTemplates: number;
    npcArchetypes: number;
    lootTables: number;
    themes: number;
    guilds: number;
  };
}

function allItemDefs(): Record<string, ItemDef> {
  return { ...BASE_ITEM_DEFS, ...STORY_ITEM_DEFS };
}

function needItem(errors: string[], defs: Record<string, ItemDef>, id: string, where: string): void {
  if (!id) return;
  if (!defs[id]) errors.push(`Missing item def '${id}' referenced by ${where}`);
}

/** Pure catalog integrity — no world required. */
export function validateCatalogs(): ContentValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const defs = allItemDefs();

  for (const monster of MONSTER_CATALOG) {
    if (!VALID_TAGS.has(monster.tag)) {
      errors.push(`Monster ${monster.id}: invalid tag '${monster.tag}'`);
    }
    for (const h of monster.habitats) {
      if (!VALID_HABITATS.has(h)) {
        errors.push(`Monster ${monster.id}: invalid habitat '${h}'`);
      }
    }
    if (monster.lootDefId) needItem(errors, defs, monster.lootDefId, `monster ${monster.id}`);
    if (monster.themes) {
      for (const tid of monster.themes) {
        if (!DUNGEON_THEMES.some((t) => t.id === tid)) {
          errors.push(`Monster ${monster.id}: unknown theme '${tid}'`);
        }
      }
    }
  }

  for (const table of Object.values(LOOT_TABLES)) {
    for (const entry of table.entries) {
      needItem(errors, defs, entry.defId, `loot table ${table.id}`);
    }
  }

  for (const theme of DUNGEON_THEMES) {
    for (const id of theme.lootCommon) needItem(errors, defs, id, `theme ${theme.id} common`);
    for (const id of theme.lootRare) needItem(errors, defs, id, `theme ${theme.id} rare`);
    needItem(errors, defs, theme.keyDefId, `theme ${theme.id} key`);
    if (!VALID_TAGS.has(theme.combatTag)) {
      errors.push(`Theme ${theme.id}: invalid combatTag '${theme.combatTag}'`);
    }
    const themed = MONSTER_CATALOG.filter(
      (monster) =>
        monster.habitats.includes('dungeon') &&
        (!monster.themes || monster.themes.includes(theme.id)),
    );
    const onTag = themed.filter((monster) => monster.tag === theme.combatTag);
    if (onTag.length < 4) {
      errors.push(
        `Theme ${theme.id}: need at least 4 ${theme.combatTag} monsters, got ${onTag.length}`,
      );
    }
  }

  for (const arch of NPC_ARCHETYPES) {
    if (arch.shopTable && !LOOT_TABLES[arch.shopTable]) {
      errors.push(`NPC archetype ${arch.id}: unknown shopTable '${arch.shopTable}'`);
    }
    if (arch.greetings.length < 8) {
      errors.push(`NPC archetype ${arch.id}: need 8 greetings, got ${arch.greetings.length}`);
    }
    if (arch.flavor.length < 8) {
      errors.push(`NPC archetype ${arch.id}: need 8 flavor lines, got ${arch.flavor.length}`);
    }
    const rumors = arch.topicPools.find((pool) => pool.key === 'rumors')?.responses.length ?? 0;
    const history = arch.topicPools.find((pool) => pool.key === 'history')?.responses.length ?? 0;
    if (rumors < 6) {
      errors.push(`NPC archetype ${arch.id}: need 6 rumors, got ${rumors}`);
    }
    if (history < 3) {
      errors.push(`NPC archetype ${arch.id}: need 3 history lines, got ${history}`);
    }
    if (!arch.topicPools.length) warnings.push(`NPC archetype ${arch.id}: no topic pools`);
  }

  const reachableItems = new Set<string>(['rusty_sword']);
  for (const table of Object.values(LOOT_TABLES)) {
    for (const entry of table.entries) reachableItems.add(entry.defId);
  }
  for (const theme of DUNGEON_THEMES) {
    [...theme.lootCommon, ...theme.lootRare].forEach((id) => reachableItems.add(id));
  }
  for (const monster of MONSTER_CATALOG) {
    if (monster.lootDefId) reachableItems.add(monster.lootDefId);
  }
  for (const item of Object.values(BASE_ITEM_DEFS)) {
    if (item.kind !== 'quest' && item.kind !== 'key' && !reachableItems.has(item.id)) {
      errors.push(`Item ${item.id}: unreachable from starting gear, shops, loot, themes, or monsters`);
    }
  }

  for (const template of QUEST_CATALOG) {
    for (const f of template.requires) {
      if (!VALID_FEATURES.includes(f)) {
        errors.push(`Quest ${template.id}: invalid feature '${f}'`);
      }
    }
    for (const f of template.requiresTarget ?? []) {
      if (!VALID_FEATURES.includes(f)) {
        errors.push(`Quest ${template.id}: invalid target feature '${f}'`);
      }
    }
  }

  for (const id of GUILD_QUEST_ITEM_IDS) {
    needItem(errors, defs, id, 'guild quest pack');
  }

  if (MONSTER_CATALOG.length < 30) {
    errors.push(`Expected ≥30 monsters, got ${MONSTER_CATALOG.length}`);
  }
  if (TRAVEL_VIGNETTES.length < 20) {
    errors.push(`Expected ≥20 travel vignettes, got ${TRAVEL_VIGNETTES.length}`);
  }
  if (Object.keys(BASE_ITEM_DEFS).length < 65) {
    errors.push(`Expected ≥65 base items, got ${Object.keys(BASE_ITEM_DEFS).length}`);
  }
  if (QUEST_CATALOG.length < 18) {
    errors.push(`Expected ≥18 quest templates, got ${QUEST_CATALOG.length}`);
  }
  if (NPC_ARCHETYPES.length < 10) {
    errors.push(`Expected ≥10 NPC archetypes, got ${NPC_ARCHETYPES.length}`);
  }

  for (const id of FACTION_IDS) {
    const def = GUILD_DEFS[id];
    if (!def) {
      errors.push(`Missing guild def for ${id}`);
      continue;
    }
    if (def.rankNames.length < 5) {
      errors.push(`Guild ${id}: need 5 rank names`);
    }
    if (def.promotionJobs.length < 5 || def.promotionStanding.length < 5) {
      errors.push(`Guild ${id}: promotion tables must cover ranks 0–4`);
    }
  }
  if (FACTION_IDS.length < 5) {
    errors.push(`Expected ≥5 factions, got ${FACTION_IDS.length}`);
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    counts: {
      items: Object.keys(BASE_ITEM_DEFS).length,
      monsters: MONSTER_CATALOG.length,
      vignettes: TRAVEL_VIGNETTES.length,
      questTemplates: QUEST_CATALOG.length,
      npcArchetypes: NPC_ARCHETYPES.length,
      lootTables: Object.keys(LOOT_TABLES).length,
      themes: DUNGEON_THEMES.length,
      guilds: FACTION_IDS.length,
    },
  };
}

/** World instance checks: shop stock and placed items resolve. */
export function validateWorldContent(world: World): string[] {
  const errors: string[] = [];
  const choiceGroups = new Map<string, Quest[]>();
  for (const npc of Object.values(world.npcs)) {
    for (const stock of npc.shop ?? []) {
      if (!world.itemDefs[stock.defId]) {
        errors.push(`NPC ${npc.name} shop stock missing def '${stock.defId}'`);
      }
    }
  }
  for (const place of Object.values(world.places)) {
    for (const uid of [...place.itemUids, ...place.hiddenItemUids]) {
      const inst = world.items[uid];
      if (!inst) {
        errors.push(`Place ${place.name}: missing item instance ${uid}`);
        continue;
      }
      if (!world.itemDefs[inst.defId]) {
        errors.push(`Place ${place.name}: item '${inst.defId}' has no def`);
      }
    }
    for (const c of place.containers) {
      for (const uid of c.itemUids) {
        const inst = world.items[uid];
        if (inst && !world.itemDefs[inst.defId]) {
          errors.push(`Container ${c.name}: item '${inst.defId}' has no def`);
        }
      }
      if (c.keyDefId && !world.itemDefs[c.keyDefId]) {
        errors.push(`Container ${c.name}: key '${c.keyDefId}' has no def`);
      }
    }
  }
  for (const q of Object.values(world.quests)) {
    for (const stage of q.stages) {
      if (stage.itemDefId && !world.itemDefs[stage.itemDefId]) {
        errors.push(`Quest ${q.title}: stage item '${stage.itemDefId}' missing`);
      }
      if (stage.grantItemDefId && !world.itemDefs[stage.grantItemDefId]) {
        errors.push(`Quest ${q.title}: grant '${stage.grantItemDefId}' missing`);
      }
    }
    if (q.faction && !world.factions[q.faction]) {
      errors.push(`Quest ${q.title}: unknown faction '${q.faction}'`);
    }
    if (q.guildId && !world.factions[q.guildId]) {
      errors.push(`Quest ${q.title}: unknown guildId '${q.guildId}'`);
    }
    for (const flag of Object.keys(q.completionFlags ?? {})) {
      if (!VALID_CHRONICLE_TOOL_FLAGS.has(flag)) {
        errors.push(`Quest ${q.title}: unknown completion flag '${flag}'`);
      }
    }
    if (q.choiceGroup) {
      const grouped = choiceGroups.get(q.choiceGroup) ?? [];
      grouped.push(q);
      choiceGroups.set(q.choiceGroup, grouped);
    }
  }
  for (const [group, quests] of choiceGroups) {
    const titles = new Set(quests.map((q) => q.title));
    if (titles.size < 2) errors.push(`Choice group ${group}: needs at least two alternatives`);
    const guilds = new Set(quests.map((q) => q.guildId ?? q.faction));
    if (guilds.size !== 1) errors.push(`Choice group ${group}: alternatives must share a guild`);
    const ranks = new Set(quests.map((q) => q.minGuildRank ?? 0));
    if (ranks.size !== 1) errors.push(`Choice group ${group}: alternatives must share a rank gate`);
    const storyGates = new Set(
      quests.map((q) =>
        world.npcs[q.giverNpcId]?.dialogue.topics.find(
          (topic) => topic.action?.type === 'offer_quest' && topic.action.questId === q.id,
        )?.requireStoryFlag,
      ),
    );
    if (storyGates.size !== 1 || storyGates.has(undefined)) {
      errors.push(`Choice group ${group}: alternatives must share a story gate`);
    }
  }
  for (const dungeon of Object.values(world.dungeons)) {
    const lesserFoes = Object.values(world.npcs).filter(
      (npc) =>
        npc.role === 'dungeon foe' &&
        npc.id !== dungeon.bossNpcId &&
        world.places[npc.placeId]?.dungeonId === dungeon.id,
    );
    if (!lesserFoes.length) errors.push(`Dungeon ${dungeon.name}: no placed lesser foe`);
  }
  for (const id of FACTION_IDS) {
    if (!world.factions[id]) errors.push(`World missing faction '${id}'`);
  }
  // Every Chronicle beat target must exist, or the story cannot be finished.
  for (const anchor of REQUIRED_STORY_ANCHORS) {
    const id = world.storyAnchors[anchor];
    if (!id) {
      errors.push(`World missing story anchor '${anchor}'`);
      continue;
    }
    const found = anchor.startsWith('npc:') ? world.npcs[id] : world.places[id];
    if (!found) errors.push(`Story anchor '${anchor}' points at missing ${id}`);
  }
  for (const s of Object.values(world.settlements)) {
    for (const fid of s.factionPresence) {
      if (!FACTION_IDS.includes(fid as FactionId)) {
        errors.push(`${s.name}: invalid factionPresence '${fid}'`);
      }
    }
  }
  return errors;
}
