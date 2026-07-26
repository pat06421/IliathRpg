import type { GameState } from '../game/GameState';
import type { CommandResult } from '../game/GameState';
import { dungeonFoeEncounter } from '../game/monsters';
import { createRng, hashString } from '../gen/rng';
import { autoCheckQuests } from './quests';
import { ok } from './result';

function triggerTrap(game: GameState): string[] {
  const trap = game.place.trap;
  if (!trap || trap.sprung) return [];
  const lines: string[] = [];
  if (game.skillCheck(trap.skill, trap.difficulty)) {
    trap.sprung = true;
    lines.push(`You notice a ${trap.name} and avoid it (${trap.skill} check).`);
  } else {
    trap.sprung = true;
    const dmg = Math.max(1, trap.damage - Math.floor(game.armorValue() / 2));
    game.player.hp -= dmg;
    lines.push(`A ${trap.name} catches you! (-${dmg} HP)`);
    if (game.player.hp <= 0) {
      game.player.hp = 1;
      lines.push('You barely survive.');
    }
  }
  return lines;
}

export function handleGo(game: GameState, arg: string): CommandResult {
  if (!arg) return ok('Go where? Try looking around.');
  const found = game.findExitEntry(arg);
  if (!found) return ok(`You don't see a way to '${arg}'.`);
  if (found.exit.locked) {
    if (found.exit.keyDefId) {
      const key = game.itemDef(found.exit.keyDefId)?.name ?? 'a key';
      return ok(`That way is locked. (${key} — try unlock ${found.label})`);
    }
    return ok(`That way is barred. (try unlock ${found.label})`);
  }
  const firstVisit = !game.player.visitedPlaceIds.includes(found.exit.placeId);
  game.player.placeId = found.exit.placeId;
  game.player.talkingToNpcId = null;
  game.markVisited();
  const lines = [...triggerTrap(game), ...game.describePlace(), ...autoCheckQuests(game)];
  const place = game.place;
  const hasPlacedFoe = place.npcIds.some(
    (id) => game.world.npcs[id]?.role === 'dungeon foe',
  );
  if (firstVisit && place.tags.includes('dungeon_room') && !hasPlacedFoe) {
    const dungeon = place.dungeonId ? game.world.dungeons[place.dungeonId] : undefined;
    const threat = game.settlement?.threat ?? 1;
    const rng = createRng(game.world.seed ^ hashString(`ambush:${place.id}`));
    const chance = Math.min(0.35, 0.12 + threat * 0.01);
    if (rng.chance(chance)) {
      const encounter = dungeonFoeEncounter('', threat, {
        themeId: dungeon?.themeId,
        rng,
      });
      game.startEncounter(encounter);
      lines.push(
        '',
        `Ambush! ${game.player.combat!.description}`,
        `Combat with ${game.player.combat!.name} (level ${game.player.combat!.level})!`,
        '(strike / guard / feint / read / press / flee)',
      );
    }
  }
  return ok(lines);
}

export function handleSearch(game: GameState): CommandResult {
  const p = game.place;
  const lines: string[] = [];
  lines.push(...triggerTrap(game));

  const difficulty = 8;
  const pass = game.skillCheck('guile', difficulty) || game.skillCheck('lore', difficulty + 1);
  if (!pass && !p.searched) {
    return ok([
      ...lines,
      'You search carefully but find nothing unusual. (Try again, or raise guile/lore.)',
    ]);
  }

  const foundNames: string[] = [];
  for (const uid of [...p.hiddenItemUids]) {
    p.hiddenItemUids = p.hiddenItemUids.filter((u) => u !== uid);
    p.itemUids.push(uid);
    const inst = game.world.items[uid];
    const name = inst ? game.resolveItem(inst)?.name ?? inst.defId : 'something';
    foundNames.push(name);
  }

  for (const chest of p.containers) {
    if (chest.opened) continue;
    if (chest.locked) {
      lines.push(`The ${chest.name} is locked. (unlock ${chest.name}, or use a key)`);
      continue;
    }
    chest.opened = true;
    for (const uid of chest.itemUids) {
      p.itemUids.push(uid);
      const inst = game.world.items[uid];
      foundNames.push(inst ? game.resolveItem(inst)?.name ?? inst.defId : 'loot');
    }
    chest.itemUids = [];
  }

  p.searched = true;
  if (foundNames.length) {
    lines.push(`You search and find: ${foundNames.join(', ')}.`);
  } else {
    lines.push('You search thoroughly. Nothing new turns up.');
  }
  lines.push(...autoCheckQuests(game));
  return ok(lines);
}

export function handleUnlock(game: GameState, arg: string): CommandResult {
  if (!arg) return ok('Unlock what? An exit or container name.');

  const q = arg.toLowerCase();
  const chest = game.place.containers.find((c) => c.name.toLowerCase().includes(q));
  if (chest) {
    if (!chest.locked || chest.opened) return ok(`The ${chest.name} is not locked.`);
    const keyId = chest.keyDefId;
    if (keyId && game.hasItemDef(keyId)) {
      chest.locked = false;
      return ok(`You unlock the ${chest.name} with the ${game.itemDef(keyId)?.name}.`);
    }
    const pickDiff = chest.pickDifficulty ?? 12;
    if (game.skillCheck('guile', pickDiff)) {
      chest.locked = false;
      return ok(`You pick the lock on the ${chest.name}.`);
    }
    if (keyId) {
      return ok(
        `The ${chest.name} won't open. You need ${game.itemDef(keyId)?.name}, or more guile.`,
      );
    }
    return ok(`The ${chest.name} won't open. Try again, or raise guile.`);
  }

  const found = game.findExitEntry(arg);
  if (!found) return ok(`Nothing called '${arg}' to unlock.`);
  if (!found.exit.locked) return ok('That way is already open.');
  const keyId = found.exit.keyDefId;
  if (keyId && game.hasItemDef(keyId)) {
    found.exit.locked = false;
    return ok(`You unlock the way to ${found.label} with the ${game.itemDef(keyId)?.name}.`);
  }
  const pickDiff = found.exit.pickDifficulty ?? 13;
  if (game.skillCheck('guile', pickDiff)) {
    found.exit.locked = false;
    return ok(`You pick the lock toward ${found.label}.`);
  }
  if (keyId) {
    return ok(
      `Still locked. Need ${game.itemDef(keyId)?.name}, or a better guile check.`,
    );
  }
  return ok(`Still barred. Try again, or raise guile.`);
}
