import type { ItemInstance, Npc, Place } from '../../world/types';
import { makeItem, pickWeighted, uid } from '../primitives';
import type { Rng } from '../rng';
import { makeNpc } from '../settlements';
import type { DungeonTheme } from './themes';

export type RoomModuleId =
  | 'flavor'
  | 'trap'
  | 'cache'
  | 'locked_cache'
  | 'shrine'
  | 'barracks'
  | 'warren';

export interface RoomModule {
  id: RoomModuleId;
  weight: number;
  /** Needs a key placed in a keySource room. */
  needsKey?: boolean;
}

export const ROOM_MODULES: RoomModule[] = [
  { id: 'flavor', weight: 3 },
  { id: 'trap', weight: 3 },
  { id: 'cache', weight: 2 },
  { id: 'locked_cache', weight: 2, needsKey: true },
  { id: 'shrine', weight: 2 },
  { id: 'barracks', weight: 2 },
  { id: 'warren', weight: 2 },
];

export interface ModuleContext {
  rng: Rng;
  theme: DungeonTheme;
  place: Place;
  items: Record<string, ItemInstance>;
  npcs: Record<string, Npc>;
  threat: number;
  /** When set, locked_cache / door locks use this key and stash it here. */
  keyStash?: Place;
}

export function pickModule(rng: Rng, allowLocked: boolean): RoomModule {
  const pool = allowLocked ? ROOM_MODULES : ROOM_MODULES.filter((m) => !m.needsKey);
  return pickWeighted(rng, pool);
}

export function spawnLesserFoe(ctx: ModuleContext): Npc {
  const foe = makeNpc(ctx.rng, ctx.place.id, 'guard', undefined);
  foe.name = ctx.rng.pick(ctx.theme.lesserFoeNames);
  foe.role = 'dungeon foe';
  foe.level = Math.max(1, ctx.threat);
  foe.description = `${foe.name} stalks the chamber, guarding the way deeper.`;
  foe.dialogue.greeting = `"Another step and the dark keeps you."`;
  foe.dialogue.topics = [
    {
      key: 'threaten',
      label: 'Order them aside',
      response: `"Come move me."`,
    },
  ];
  ctx.npcs[foe.id] = foe;
  ctx.place.npcIds.push(foe.id);
  return foe;
}

export function applyRoomModule(ctx: ModuleContext, module: RoomModule): void {
  const { rng, theme, place, items } = ctx;
  switch (module.id) {
    case 'flavor':
      // description already set by builder
      if (rng.chance(0.25)) {
        place.hiddenItemUids.push(makeItem(rng.pick(theme.lootCommon), items).uid);
      }
      break;
    case 'trap':
      place.trap = {
        name: rng.pick(theme.trapNames),
        damage: rng.int(4, 7),
        skill: rng.chance(0.5) ? 'guile' : 'survival',
        difficulty: rng.int(9, 11),
      };
      break;
    case 'cache':
      if (rng.chance(0.45)) {
        place.containers.push({
          id: uid('chest'),
          name: theme.chestName,
          locked: true,
          pickDifficulty: 10,
          itemUids: [makeItem(rng.pick(theme.lootCommon), items).uid],
        });
      } else {
        place.containers.push({
          id: uid('chest'),
          name: theme.chestName,
          itemUids: [makeItem(rng.pick(theme.lootCommon), items).uid],
        });
      }
      break;
    case 'locked_cache': {
      const keyPlace = ctx.keyStash ?? place;
      const keyDefId = theme.keyDefId;
      keyPlace.hiddenItemUids.push(makeItem(keyDefId, items).uid);
      place.containers.push({
        id: uid('chest'),
        name: theme.chestName,
        locked: true,
        keyDefId,
        itemUids: [makeItem(rng.pick([...theme.lootCommon, ...theme.lootRare]), items).uid],
      });
      break;
    }
    case 'shrine':
      place.description = `${place.description} A small shrine huddles in the corner.`;
      place.hiddenItemUids.push(
        makeItem(rng.pick([...theme.lootCommon, 'healing_draught', 'silver_amulet']), items).uid,
      );
      break;
    case 'barracks':
      place.description = `${place.description} Bedrolls and discarded gear speak of a camp.`;
      if (rng.chance(0.7)) {
        place.itemUids.push(makeItem(rng.pick(theme.lootCommon), items).uid);
      }
      break;
    case 'warren':
      place.description = `${place.description} Tracks and fresh scraps show that the chamber is occupied.`;
      spawnLesserFoe(ctx);
      break;
  }
}
