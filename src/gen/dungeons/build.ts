import type { Dungeon, ItemInstance, Npc, Place, Settlement } from '../../world/types';
import { connect, emptyPlace, makeItem, softConnect, uid } from '../primitives';
import type { Rng } from '../rng';
import { makeNpc } from '../settlements';
import type { LayoutEdge } from './layouts';
import { pickLayout } from './layouts';
import { applyRoomModule, pickModule, spawnLesserFoe } from './rooms';
import type { DungeonTheme } from './themes';
import { dungeonDisplayName, pickTheme } from './themes';

function slotLabel(theme: DungeonTheme, token: string): string {
  const map: Record<string, string> = {
    sideA: theme.shortLabels.sideA,
    sideB: theme.shortLabels.sideB,
    path: theme.shortLabels.path,
    stairs: theme.shortLabels.stairs,
    approach: theme.shortLabels.approach,
    boss: theme.shortLabels.boss,
    pocket: theme.shortLabels.pocket,
    hall: theme.shortLabels.floor2,
    floor2: theme.shortLabels.floor2,
    galleryA: 'gallery',
    galleryB: 'far gallery',
    left: 'left passage',
    right: 'right passage',
    merge: 'junction',
    shaft1: 'upper shaft',
    shaft2: 'lower shaft',
    spur: theme.shortLabels.approach,
  };
  return map[token] ?? token;
}

function roomName(dungeonName: string, theme: DungeonTheme, slotId: string, role: string): string {
  if (role === 'entrance') return `${dungeonName} entrance`;
  if (role === 'hub') return `${dungeonName} hub`;
  if (role === 'boss') return `${dungeonName} ${theme.shortLabels.boss}`;
  if (role === 'stairs') return `${dungeonName} ${theme.shortLabels.stairs}`;
  if (slotId === 'sideA') return `${dungeonName} ${theme.shortLabels.sideA}`;
  if (slotId === 'sideB') return `${dungeonName} ${theme.shortLabels.sideB}`;
  if (slotId === 'pocket') return `${dungeonName} ${theme.shortLabels.pocket}`;
  if (slotId === 'approach' || slotId === 'spur') {
    return `${dungeonName} ${theme.shortLabels.approach}`;
  }
  if (slotId === 'floor2') return `${dungeonName} ${theme.shortLabels.floor2}`;
  if (slotId === 'path' || slotId === 'shaft1' || slotId === 'shaft2' || slotId.startsWith('gallery')) {
    return `${dungeonName} ${slotLabel(theme, slotId)}`;
  }
  return `${dungeonName} ${slotLabel(theme, slotId)}`;
}

function roomDesc(theme: DungeonTheme, role: string, slotId: string): string {
  if (role === 'entrance') return theme.flavor.entrance;
  if (role === 'hub') return theme.flavor.hub;
  if (role === 'boss') return theme.flavor.boss;
  if (role === 'side' || role === 'pocket') return theme.flavor.side;
  if (role === 'approach') return theme.flavor.approach;
  if (role === 'path' || slotId.startsWith('gallery') || slotId.startsWith('shaft')) {
    return theme.flavor.path;
  }
  if (role === 'stairs') return `A ${theme.shortLabels.stairs} sinks into colder dark.`;
  return theme.flavor.path;
}

function wireEdge(
  placesBySlot: Record<string, Place>,
  theme: DungeonTheme,
  edge: LayoutEdge,
  keyDefId: string,
): void {
  const from = placesBySlot[edge.from]!;
  const to = placesBySlot[edge.to]!;
  const labelFrom = slotLabel(theme, edge.labelFrom);
  const labelTo = slotLabel(theme, edge.labelTo);
  if (edge.soft) {
    softConnect(from, to, labelFrom);
    softConnect(to, from, labelTo);
    return;
  }
  if (edge.lockFrom) {
    connect(from, to, labelFrom, labelTo, {
      locked: true,
      keyDefId,
      lockOn: 'a',
    });
    return;
  }
  connect(from, to, labelFrom, labelTo);
}

export function buildDungeon(
  rng: Rng,
  settlement: Settlement,
  outskirts: Place,
  places: Record<string, Place>,
  npcs: Record<string, Npc>,
  items: Record<string, ItemInstance>,
  dungeons: Record<string, Dungeon>,
): void {
  const theme = pickTheme(rng, settlement.threat);
  const layout = pickLayout(rng);
  const dungeonId = uid('dungeon');
  const name = dungeonDisplayName(theme, rng);

  const placesBySlot: Record<string, Place> = {};
  const roomIds: string[] = [];

  for (const slot of layout.slots) {
    const tags: Place['tags'] =
      slot.role === 'entrance' ? ['dungeon_entrance', 'outskirts'] : ['dungeon_room'];
    const place = emptyPlace(
      roomName(name, theme, slot.id, slot.role),
      `${roomDesc(theme, slot.role, slot.id)} The ${name} waits.`,
      settlement.id,
      tags,
      { dungeonId, floor: slot.floor },
    );
    // entrance description should not double "waits"
    if (slot.role === 'entrance') {
      place.description = `${theme.flavor.entrance} The ${name} waits.`;
    } else if (slot.role === 'boss') {
      place.description = theme.flavor.boss;
    } else if (slot.role === 'hub') {
      place.description = theme.flavor.hub;
    }
    places[place.id] = place;
    placesBySlot[slot.id] = place;
    if (slot.role !== 'entrance') roomIds.push(place.id);
  }

  const entrance = placesBySlot['entrance']!;
  connect(outskirts, entrance, name.toLowerCase(), 'outskirts');

  // Place theme key once for all layout locks (same keyDefId).
  const keySources = layout.keySources
    .map((id) => placesBySlot[id])
    .filter((p): p is Place => !!p);
  const keyStash =
    keySources.find((_, i) => layout.slots.find((s) => s.id === layout.keySources[i])?.keyPrefer) ??
    keySources[0] ??
    placesBySlot['hub'] ??
    entrance;
  keyStash.hiddenItemUids.push(makeItem(theme.keyDefId, items).uid);

  for (const edge of layout.edges) {
    wireEdge(placesBySlot, theme, edge, theme.keyDefId);
  }

  // Room modules on modular slots (skip boss/entrance).
  let usedLockedCache = false;
  const lesserFoeTarget = settlement.threat >= 20 ? 3 : settlement.threat >= 10 ? 2 : 1;
  let lesserFoesPlaced = 0;
  for (const slot of layout.slots) {
    if (!slot.modular || slot.role === 'boss' || slot.role === 'entrance') continue;
    const place = placesBySlot[slot.id]!;
    const allowLocked = !usedLockedCache && layout.lockTargets.length > 0;
    let mod = pickModule(rng, allowLocked);
    if (mod.id === 'warren' && lesserFoesPlaced >= lesserFoeTarget) {
      mod = { id: 'flavor', weight: 1 };
    }
    if (mod.needsKey) usedLockedCache = true;
    applyRoomModule(
      {
        rng,
        theme,
        place,
        items,
        npcs,
        threat: settlement.threat,
        keyStash: mod.needsKey ? keyStash : undefined,
      },
      mod,
    );
    if (mod.id === 'warren') lesserFoesPlaced += 1;
  }

  // Every delve has opposition before its boss, with denser resistance in
  // higher-threat regions even when the room-module roll produced none.
  const foeRooms = rng.shuffle(
    layout.slots
      .filter((slot) => slot.modular && slot.role !== 'boss' && slot.role !== 'entrance')
      .map((slot) => placesBySlot[slot.id]!)
      .filter((place) => !place.npcIds.length),
  );
  while (lesserFoesPlaced < lesserFoeTarget && foeRooms.length) {
    const place = foeRooms.shift()!;
    spawnLesserFoe({
      rng,
      theme,
      place,
      items,
      npcs,
      threat: settlement.threat,
    });
    lesserFoesPlaced += 1;
  }

  // Guaranteed light content on sideA-equivalent keyPrefer modular rooms if empty of interest.
  for (const slot of layout.slots) {
    if (!slot.keyPrefer || !slot.modular) continue;
    const place = placesBySlot[slot.id]!;
    if (
      !place.trap &&
      !place.containers.length &&
      !place.hiddenItemUids.length &&
      !place.itemUids.length
    ) {
      place.itemUids.push(makeItem(rng.pick(theme.lootCommon), items).uid);
    }
  }

  const bossPlace = placesBySlot['boss']!;
  const boss = makeNpc(rng, bossPlace.id, 'guard', undefined);
  boss.name = rng.pick(theme.foeNames);
  boss.role = 'dungeon foe';
  boss.description = `${boss.name} blocks the ${theme.shortLabels.boss}, eyes like wet coals.`;
  boss.dialogue.greeting = `"Turn back, living thing."`;
  boss.dialogue.topics = [
    {
      key: 'threaten',
      label: 'Demand they stand aside',
      response: `"Then steel will decide."`,
    },
  ];
  npcs[boss.id] = boss;
  bossPlace.npcIds.push(boss.id);

  // Chronicle / Clear the Depths invariant
  bossPlace.itemUids.push(makeItem('rat_fang', items).uid);
  if (rng.chance(0.6)) {
    bossPlace.itemUids.push(makeItem(rng.pick(theme.lootRare), items).uid);
  }

  dungeons[dungeonId] = {
    id: dungeonId,
    name,
    settlementId: settlement.id,
    entrancePlaceId: entrance.id,
    roomIds,
    bossNpcId: boss.id,
    cleared: false,
    themeId: theme.id,
    layoutId: layout.id,
  };
  settlement.dungeonEntranceIds.push(entrance.id);
  settlement.placeIds.push(entrance.id, ...roomIds);
  if (!settlement.features.includes('dungeon')) settlement.features.push('dungeon');
}
