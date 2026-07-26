import { BASE_ITEM_DEFS } from '../items/defs';
import type {
  Dungeon,
  ItemDef,
  ItemInstance,
  Npc,
  Place,
  Quest,
  Settlement,
  World,
} from '../world/types';
import { RACES } from '../world/races';
import { installChronicle, STORY_ITEM_DEFS } from '../story/chronicle';
import { worldFactionTable } from '../game/guilds';
import { buildDungeon } from './dungeons/build';
import { connect, emptyPlace, resetUid } from './primitives';
import { createRng, hashString, type Rng } from './rng';
import { attachQuestsFromCatalog } from './quests/catalog';
import { buildSettlement, pickTierPlan } from './settlements';

const TOWN_PREFIXES = [
  'Ash', 'Cold', 'Dun', 'Elder', 'Fair', 'Grey', 'High', 'Iron', 'Mist', 'North',
  'Oak', 'Raven', 'Stone', 'South', 'West', 'White', 'Willow', 'Bright', 'Deep', 'Gold',
];
const TOWN_SUFFIXES = [
  'ford', 'haven', 'mere', 'wick', 'stead', 'bridge', 'fall', 'moor', 'vale', 'holt',
  'gate', 'reach', 'crest', 'burrow', 'field', 'spire', 'watch', 'cross',
];

function townName(rng: Rng, used: Set<string>): string {
  for (let i = 0; i < 40; i++) {
    const name = `${rng.pick(TOWN_PREFIXES)}${rng.pick(TOWN_SUFFIXES)}`;
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  const fallback = `Town${used.size}`;
  used.add(fallback);
  return fallback;
}

function assignThreatBands(
  seed: number,
  capital: Settlement,
  settlements: Record<string, Settlement>,
  dungeons: Record<string, Dungeon>,
  npcs: Record<string, Npc>,
): void {
  const distance = new Map<string, number>([[capital.id, 0]]);
  const queue = [capital.id];
  while (queue.length) {
    const currentId = queue.shift()!;
    const current = settlements[currentId];
    if (!current) continue;
    const nextDistance = (distance.get(currentId) ?? 0) + 1;
    for (const neighborId of current.connectedSettlementIds) {
      if (distance.has(neighborId)) continue;
      distance.set(neighborId, nextDistance);
      queue.push(neighborId);
    }
  }

  for (const settlement of Object.values(settlements)) {
    const d = distance.get(settlement.id) ?? 0;
    const jitter =
      d === 0 ? 0 : createRng(seed ^ hashString(`threat:${settlement.id}`)).int(0, 2);
    settlement.distanceFromCapital = d;
    settlement.threat = Math.min(50, 1 + d * 6 + jitter);
  }

  for (const dungeon of Object.values(dungeons)) {
    const settlement = settlements[dungeon.settlementId];
    const boss = dungeon.bossNpcId ? npcs[dungeon.bossNpcId] : undefined;
    if (settlement && boss) boss.level = Math.min(50, settlement.threat + 3);
  }
}

function clamp01(v: number): number {
  return v < 0.04 ? 0.04 : v > 0.96 ? 0.96 : v;
}

/**
 * Lay settlements out on the overworld deterministically: the capital sits at
 * the centre, other hubs ring it, and hamlets orbit their parent hub. Positions
 * are derived from the seed, so they never need saving.
 */
function assignMapPositions(seed: number, settlementList: Settlement[], capital: Settlement): void {
  const ringHubs = settlementList.filter((s) => s.tier !== 'hamlet' && s.id !== capital.id);
  const hamlets = settlementList.filter((s) => s.tier === 'hamlet');
  const cx = 0.5;
  const cy = 0.5;
  const radius = 0.36;

  capital.mapX = cx;
  capital.mapY = cy;

  const count = Math.max(ringHubs.length, 1);
  ringHubs.forEach((s, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / count;
    s.mapX = clamp01(cx + Math.cos(angle) * radius);
    // Slight vertical squash so the ring reads well in the wider-than-tall grid.
    s.mapY = clamp01(cy + Math.sin(angle) * radius * 0.82);
  });

  const byId = new Map(settlementList.map((s) => [s.id, s]));
  for (const hamlet of hamlets) {
    const parent = (hamlet.parentSettlementId && byId.get(hamlet.parentSettlementId)) || capital;
    const angle = (hashString(`pos:${hamlet.id}`) % 360) * (Math.PI / 180);
    hamlet.mapX = clamp01(parent.mapX + Math.cos(angle) * 0.14);
    hamlet.mapY = clamp01(parent.mapY + Math.sin(angle) * 0.12);
  }
}

function linkBidirectional(a: Settlement, b: Settlement): void {
  if (a.id === b.id) return;
  if (!a.connectedSettlementIds.includes(b.id)) a.connectedSettlementIds.push(b.id);
  if (!b.connectedSettlementIds.includes(a.id)) b.connectedSettlementIds.push(a.id);
}

function wireRoadGraph(rng: Rng, settlementList: Settlement[]): void {
  const hubs = settlementList.filter((s) => s.tier === 'town' || s.tier === 'city');
  const hamlets = settlementList.filter((s) => s.tier === 'hamlet');

  // Mesh hubs in a ring + some chords
  for (let i = 0; i < hubs.length; i++) {
    const a = hubs[i]!;
    const b = hubs[(i + 1) % hubs.length]!;
    linkBidirectional(a, b);
  }
  for (let i = 0; i < hubs.length; i += 2) {
    const a = hubs[i]!;
    const b = hubs[(i + 2) % hubs.length]!;
    linkBidirectional(a, b);
  }

  // Each hamlet orbits one parent hub
  for (const hamlet of hamlets) {
    const parent = rng.pick(hubs);
    hamlet.parentSettlementId = parent.id;
    linkBidirectional(hamlet, parent);
  }

  for (const s of settlementList) {
    s.connectedSettlementIds = [...new Set(s.connectedSettlementIds)].filter((id) => id !== s.id);
  }
}

export function generateWorld(seed: number): World {
  resetUid();
  const rng = createRng(seed);
  const itemDefs: Record<string, ItemDef> = { ...BASE_ITEM_DEFS };
  const places: Record<string, Place> = {};
  const settlements: Record<string, Settlement> = {};
  const npcs: Record<string, Npc> = {};
  const items: Record<string, ItemInstance> = {};
  const dungeons: Record<string, Dungeon> = {};
  const quests: Record<string, Quest> = {};
  const usedNames = new Set<string>();
  const settlementList: Settlement[] = [];
  const outskirtsBySettlement = new Map<string, Place>();

  const tiers = pickTierPlan(rng);
  for (let t = 0; t < tiers.length; t++) {
    const tier = tiers[t]!;
    const name = townName(rng, usedNames);
    const built = buildSettlement({
      rng,
      name,
      tier,
      isCapital: t === 0,
      places,
      npcs,
      items,
    });
    settlements[built.settlement.id] = built.settlement;
    settlementList.push(built.settlement);
    if (built.outskirts) outskirtsBySettlement.set(built.settlement.id, built.outskirts);
  }

  wireRoadGraph(rng, settlementList);

  const capital = settlementList[0]!;
  capital.isCapital = true;
  capital.tier = 'city';
  capital.description = `${capital.name}, seat of the crown of Iliath — ${RACES[capital.majorityRace].name} banners over old walls, and lately an uneasy hush.`;

  assignMapPositions(seed, settlementList, capital);

  // Distances first so dungeon theme bias can use settlement.threat.
  assignThreatBands(seed, capital, settlements, dungeons, npcs);

  // Dungeons only on settlements with outskirts; guarantee enough for Chronicle wardens.
  const properDungeonCandidates = settlementList.filter(
    (s) => s.tier !== 'hamlet' && outskirtsBySettlement.has(s.id),
  );
  const dungeonCandidates =
    properDungeonCandidates.length >= 3
      ? properDungeonCandidates
      : settlementList.filter((s) => outskirtsBySettlement.has(s.id));
  let dungeonCount = 0;
  for (const s of dungeonCandidates) {
    const outskirts = outskirtsBySettlement.get(s.id)!;
    const force = s.isCapital || dungeonCount < 3;
    if (force || rng.chance(0.55)) {
      buildDungeon(rng, s, outskirts, places, npcs, items, dungeons);
      dungeonCount += 1;
    }
  }

  // Refresh boss levels now that dungeons exist.
  assignThreatBands(seed, capital, settlements, dungeons, npcs);

  const capitalOutskirts = capital.placeIds
    .map((id) => places[id]!)
    .find((p) => p.tags.includes('outskirts'));
  if (capitalOutskirts) {
    const digSite = emptyPlace(
      `${capital.name} royal dig`,
      'A raw gash in the hillside, shored with timber. Crown surveyors have hauled something old up from the dark, and the air here tastes of turned earth and iron.',
      capital.id,
      ['outskirts'],
      { storyTag: 'dig_site' },
    );
    places[digSite.id] = digSite;
    connect(capitalOutskirts, digSite, 'dig', 'outskirts');
    capital.placeIds.push(digSite.id);
  }

  // Quests after roads + dungeons so neighbor/remote and dungeon templates resolve
  for (const s of settlementList) {
    attachQuestsFromCatalog(rng, s, places, npcs, quests, items, settlements);
  }

  for (const [id, def] of Object.entries(STORY_ITEM_DEFS)) {
    itemDefs[id] = def;
  }

  const world: World = {
    seed,
    region: {
      id: 'region_iliath',
      name: 'Iliath',
      settlementIds: settlementList.map((s) => s.id),
    },
    settlements,
    places,
    npcs,
    items,
    itemDefs,
    dungeons,
    quests,
    factions: worldFactionTable(),
    startingPlaceId: capital.squareId,
    capitalSettlementId: capital.id,
    storyAnchors: {},
  };

  installChronicle(world);

  return world;
}
