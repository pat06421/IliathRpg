import type { ShopStock } from '../world/types';
import { pickWeighted } from './primitives';
import type { Rng } from './rng';

export interface LootEntry {
  defId: string;
  weight: number;
  /** Shop stock only: base price override; defaults to item value later if omitted. */
  price?: number;
  qtyMin?: number;
  qtyMax?: number;
  /** Chance this stock line appears at all (shops). Default 1. */
  chance?: number;
}

export interface LootTable {
  id: string;
  entries: LootEntry[];
}

export const LOOT_TABLES: Record<string, LootTable> = {
  shop_smith: {
    id: 'shop_smith',
    entries: [
      { defId: 'iron_blade', weight: 3, price: 60, qtyMin: 1, qtyMax: 3 },
      { defId: 'leather_vest', weight: 2, price: 40, qtyMin: 1, qtyMax: 2 },
      { defId: 'chain_shirt', weight: 2, price: 90, qtyMin: 0, qtyMax: 2 },
      { defId: 'steel_hatchet', weight: 2, price: 55, qtyMin: 0, qtyMax: 2 },
      { defId: 'riveted_coat', weight: 1, price: 110, qtyMin: 0, qtyMax: 1 },
      { defId: 'oak_spear', weight: 2, price: 48, qtyMin: 0, qtyMax: 2 },
      { defId: 'padded_jack', weight: 2, price: 28, qtyMin: 1, qtyMax: 2 },
      { defId: 'rune_cleaver', weight: 1, price: 125, qtyMin: 0, qtyMax: 1, chance: 0.45 },
      { defId: 'warden_hauberk', weight: 1, price: 175, qtyMin: 0, qtyMax: 1, chance: 0.25 },
      { defId: 'iron_nail_bundle', weight: 2, price: 12, qtyMin: 1, qtyMax: 4 },
    ],
  },
  shop_merchant: {
    id: 'shop_merchant',
    entries: [
      { defId: 'travel_rations', weight: 4, price: 5, qtyMin: 4, qtyMax: 10 },
      { defId: 'healing_draught', weight: 3, price: 30, qtyMin: 1, qtyMax: 4 },
      { defId: 'silver_amulet', weight: 2, price: 45, qtyMin: 0, qtyMax: 2 },
      { defId: 'brass_key', weight: 1, price: 12, qtyMin: 0, qtyMax: 1, chance: 0.4 },
      { defId: 'field_bandage', weight: 2, price: 18, qtyMin: 1, qtyMax: 3 },
      { defId: 'spiced_wine', weight: 2, price: 14, qtyMin: 0, qtyMax: 3 },
      { defId: 'wayfarer_cordial', weight: 2, price: 26, qtyMin: 1, qtyMax: 3 },
      { defId: 'greater_draught', weight: 1, price: 70, qtyMin: 0, qtyMax: 1, chance: 0.35 },
    ],
  },
  shop_general: {
    id: 'shop_general',
    entries: [
      { defId: 'travel_rations', weight: 4, price: 5, qtyMin: 3, qtyMax: 8 },
      { defId: 'healing_draught', weight: 3, price: 28, qtyMin: 1, qtyMax: 3 },
      { defId: 'bone_charm', weight: 2, price: 35, qtyMin: 0, qtyMax: 2 },
      { defId: 'iron_key', weight: 1, price: 8, qtyMin: 0, qtyMax: 1, chance: 0.35 },
      { defId: 'field_bandage', weight: 2, price: 16, qtyMin: 0, qtyMax: 3 },
      { defId: 'padded_jack', weight: 2, price: 30, qtyMin: 0, qtyMax: 2 },
      { defId: 'tinder_box', weight: 2, price: 10, qtyMin: 0, qtyMax: 2 },
      { defId: 'wayfarer_cordial', weight: 2, price: 28, qtyMin: 0, qtyMax: 2 },
    ],
  },
  shop_thief: {
    id: 'shop_thief',
    entries: [
      { defId: 'bone_charm', weight: 3, price: 30, qtyMin: 1, qtyMax: 3 },
      { defId: 'widow_coin', weight: 2, price: 22, qtyMin: 0, qtyMax: 3 },
      { defId: 'hooked_knife', weight: 2, price: 48, qtyMin: 0, qtyMax: 2 },
      { defId: 'field_bandage', weight: 2, price: 15, qtyMin: 1, qtyMax: 3 },
      { defId: 'silver_amulet', weight: 1, price: 40, qtyMin: 0, qtyMax: 2 },
      { defId: 'moonpearl', weight: 1, price: 180, qtyMin: 0, qtyMax: 1, chance: 0.3 },
      { defId: 'veil_rapier', weight: 1, price: 165, qtyMin: 0, qtyMax: 1, chance: 0.25 },
    ],
  },
  dungeon_common: {
    id: 'dungeon_common',
    entries: [
      { defId: 'healing_draught', weight: 3 },
      { defId: 'bone_charm', weight: 2 },
      { defId: 'travel_rations', weight: 2 },
      { defId: 'widow_coin', weight: 2 },
      { defId: 'field_bandage', weight: 2 },
      { defId: 'iron_nail_bundle', weight: 1 },
      { defId: 'wayfarer_cordial', weight: 2 },
    ],
  },
  dungeon_rare: {
    id: 'dungeon_rare',
    entries: [
      { defId: 'moonpearl', weight: 2 },
      { defId: 'glowing_orb', weight: 2 },
      { defId: 'ashen_circlet', weight: 1 },
      { defId: 'stormedge', weight: 1 },
      { defId: 'sunburst_pendant', weight: 2 },
      { defId: 'riveted_coat', weight: 1 },
      { defId: 'veil_rapier', weight: 1 },
      { defId: 'oath_maul', weight: 1 },
      { defId: 'warden_hauberk', weight: 1 },
      { defId: 'oathplate', weight: 1 },
      { defId: 'greater_draught', weight: 2 },
      { defId: 'ironroot_elixir', weight: 1 },
    ],
  },
  road_loot: {
    id: 'road_loot',
    entries: [
      { defId: 'healing_draught', weight: 3 },
      { defId: 'travel_rations', weight: 3 },
      { defId: 'field_bandage', weight: 2 },
      { defId: 'spiced_wine', weight: 1 },
      { defId: 'silver_amulet', weight: 1 },
      { defId: 'oak_spear', weight: 1 },
      { defId: 'wayfarer_cordial', weight: 1 },
    ],
  },
  blueprint_common: {
    id: 'blueprint_common',
    entries: [
      { defId: 'travel_rations', weight: 3 },
      { defId: 'widow_coin', weight: 2 },
      { defId: 'healing_draught', weight: 2 },
      { defId: 'bone_charm', weight: 2 },
      { defId: 'silver_amulet', weight: 1 },
      { defId: 'field_bandage', weight: 2 },
      { defId: 'wayfarer_cordial', weight: 1 },
    ],
  },
  blueprint_rare: {
    id: 'blueprint_rare',
    entries: [
      { defId: 'moonpearl', weight: 2 },
      { defId: 'stormedge', weight: 1 },
      { defId: 'ashen_circlet', weight: 1 },
      { defId: 'sunburst_pendant', weight: 2 },
      { defId: 'brackish_pearl', weight: 1 },
      { defId: 'rune_cleaver', weight: 1 },
      { defId: 'greater_draught', weight: 1 },
    ],
  },
};

export function getLootTable(id: string): LootTable {
  const table = LOOT_TABLES[id];
  if (!table) throw new Error(`Unknown loot table: ${id}`);
  return table;
}

export function pickLootDefId(rng: Rng, tableId: string, extra: string[] = []): string {
  const table = getLootTable(tableId);
  const merged = [
    ...table.entries,
    ...extra.map((defId) => ({ defId, weight: 2 })),
  ];
  return pickWeighted(rng, merged).defId;
}

export function mergeLootIds(tableId: string, themeIds: string[]): string[] {
  const fromTable = getLootTable(tableId).entries.map((e) => e.defId);
  return [...new Set([...fromTable, ...themeIds])];
}

export function rollShopStock(rng: Rng, tableId: string): ShopStock[] {
  const table = getLootTable(tableId);
  const stock: ShopStock[] = [];
  for (const entry of table.entries) {
    if ((entry.chance ?? 1) < 1 && !rng.chance(entry.chance ?? 1)) continue;
    const qtyMin = entry.qtyMin ?? 1;
    const qtyMax = entry.qtyMax ?? qtyMin;
    const qty = qtyMax <= qtyMin ? qtyMin : rng.int(qtyMin, qtyMax);
    if (qty <= 0) continue;
    stock.push({
      defId: entry.defId,
      price: entry.price ?? 10,
      qty,
    });
  }
  return stock;
}
