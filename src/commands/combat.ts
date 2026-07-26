import type { GameState } from '../game/GameState';
import type { CommandResult } from '../game/GameState';
import {
  canMoraleBreak,
  intentPrompt,
  rollIntent,
  verbCountersIntent,
} from '../game/combatKit';
import { dungeonFoeEncounter } from '../game/travelEvents';
import { startKingEncounter } from '../game/throneApproaches';
import { createRng } from '../gen/rng';
import type { Encounter, FactionId } from '../world/types';
import { availableCommands } from './available';
import { handleInventory, handleUse } from './inventory';
import { finishPendingTravel } from './travel';
import { ok } from './result';

function combatRng(game: GameState, enc: Encounter) {
  return createRng(
    (game.world.seed + game.player.day * 41 + game.player.hour * 7 + enc.hp * 3) >>> 0,
  );
}

function statusLines(game: GameState, enc: Encounter): string[] {
  const lines = [
    `Foe HP ~${Math.max(0, enc.hp)}. Yours: ${game.player.hp}/${game.player.maxHp}.`,
  ];
  if (enc.playerOffBalance) lines.push('You are off-balance.');
  if (enc.intentText) lines.push(enc.intentText);
  return lines;
}

function rollNextIntent(game: GameState, enc: Encounter): void {
  const intent = rollIntent(enc.tag, combatRng(game, enc));
  enc.intent = intent;
  enc.intentText = intentPrompt(enc.name, intent);
  enc.playerGuard = false;
}

function foeHit(game: GameState, enc: Encounter, mult = 1): number {
  let raw = enc.damage * mult;
  let dmg = Math.max(1, Math.round(raw) - game.armorValue());
  if (enc.playerGuard) dmg = Math.max(1, Math.floor(dmg * 0.5));
  return dmg;
}

function finishKill(game: GameState, enc: Encounter, lines: string[], moraleBreak: boolean): string[] {
  if (moraleBreak) {
    lines.push(`The ${enc.name} breaks and runs!`);
    const xp = Math.max(1, Math.round(enc.xp * 0.6));
    const gold = Math.max(0, Math.round(enc.gold * 0.6));
    lines.push(...game.addXp(xp));
    if (gold) {
      game.player.gold += gold;
      lines.push(`You scavenge ${gold} gold from what they dropped.`);
    }
  } else {
    lines.push(`The ${enc.name} falls!`);
    lines.push(...game.addXp(enc.xp));
    if (enc.gold) {
      game.player.gold += enc.gold;
      lines.push(`You loot ${enc.gold} gold.`);
    }
    if (enc.lootDefId) {
      const inst = game.giveItemToPlayer(enc.lootDefId);
      lines.push(`You find ${game.resolveItem(inst)?.name ?? enc.lootDefId}.`);
    }
  }

  const npcId = game.player.flags.combatNpcId;
  if (typeof npcId === 'string') {
    game.removeNpc(npcId);
    delete game.player.flags.combatNpcId;
    for (const d of Object.values(game.world.dungeons)) {
      if (d.bossNpcId === npcId) {
        d.cleared = true;
        lines.push(`The ${d.name} falls quiet. Cleared.`);
      }
    }
  }
  game.clearCombat();
  if (game.player.flags.pendingTravelSettlementId) {
    lines.push(...finishPendingTravel(game));
  }
  return lines;
}

function checkMoraleBreak(enc: Encounter): boolean {
  if (!canMoraleBreak(enc.tag, enc.morale)) return false;
  const maxHp = enc.maxHp ?? enc.hp;
  const lowHp = enc.hp <= Math.max(1, Math.floor(maxHp * 0.3));
  const moraleGone = (enc.morale ?? 100) <= 0;
  return moraleGone || (lowHp && (enc.morale ?? 100) < 70);
}

function resolveFoeTurn(
  game: GameState,
  enc: Encounter,
  lines: string[],
  opts: { negated: boolean; skip: boolean; strikePunish: boolean },
): string[] {
  if (opts.skip) {
    lines.push(`The ${enc.name} hesitates, caught out.`);
    rollNextIntent(game, enc);
    lines.push(...statusLines(game, enc));
    return lines;
  }

  const intent = enc.intent ?? 'strike';
  const countered = opts.negated;

  if (intent === 'heavy') {
    if (countered || enc.playerGuard) {
      const dmg = foeHit(game, enc, enc.playerGuard ? 0.75 : 1);
      game.player.hp -= dmg;
      lines.push(
        countered
          ? `You read the blow — it lands softer (${dmg}).`
          : `You catch the heavy strike on your guard (${dmg}).`,
      );
    } else {
      const dmg = foeHit(game, enc, 1.5);
      game.player.hp -= dmg;
      lines.push(`A crushing blow lands for ${dmg}!`);
    }
  } else if (intent === 'spring') {
    if (countered || enc.playerGuard) {
      const dmg = foeHit(game, enc, 0.8);
      game.player.hp -= dmg;
      lines.push(`You spoil the spring — only ${dmg} gets through.`);
    } else {
      const dmg = foeHit(game, enc, 1.35);
      game.player.hp -= dmg;
      lines.push(`They spring — ${dmg} damage!`);
    }
  } else if (intent === 'chant') {
    if (countered) {
      lines.push('You break their concentration; the chant dies.');
    } else {
      const dmg = foeHit(game, enc, 1);
      game.player.hp -= dmg;
      enc.playerOffBalance = true;
      lines.push(`The chant bites — ${dmg} damage, and you stumble off-balance.`);
    }
  } else if (intent === 'feint') {
    if (countered) {
      lines.push('You refuse the feint; their opening never comes.');
    } else {
      const dmg = foeHit(game, enc, 1);
      game.player.hp -= dmg + (opts.strikePunish ? 2 : 0);
      lines.push(
        opts.strikePunish
          ? `Their feint punishes your rush — ${dmg + 2} damage!`
          : `The feint lands — ${dmg} damage.`,
      );
      enc.playerOffBalance = true;
    }
  } else {
    const dmg = foeHit(game, enc, 1);
    game.player.hp -= dmg;
    lines.push(`The ${enc.name} hits you for ${dmg}.`);
  }

  if (game.player.hp <= 0) return [...lines, ...playerDeath(game)];

  rollNextIntent(game, enc);
  lines.push(...statusLines(game, enc));
  return lines;
}

export function handleAttack(game: GameState, arg: string): CommandResult {
  if (game.player.combat) return handleCombat(game, 'attack', arg);

  if (arg && !game.place.tags.includes('dungeon_room') && !game.place.tags.includes('dungeon_entrance')) {
    const npc = game.findNpc(arg);
    if (npc && npc.role !== 'dungeon foe') {
      const lines = [
        `${npc.name} shouts for the guard! This is no place for murder.`,
        game.addRep('merchants', -5),
        game.addRep('temple', -3),
      ];
      for (const q of game.activeQuests()) {
        if (q.settlementId === game.settlement?.id && q.status === 'active') {
          q.status = 'failed';
          lines.push(`Quest failed amid the chaos: ${q.title}.`);
          game.refreshSettlementGossip(q.settlementId);
        }
      }
      return ok(lines);
    }
  }

  const npc = arg
    ? game.findNpc(arg)
    : game.place.npcIds
        .map((id) => game.world.npcs[id])
        .find((n) => n?.role === 'dungeon foe' || n?.storyRole === 'king');
  if (!npc) return ok('Attack whom?');

  if (npc.storyRole === 'king') {
    const ready = game.player.story?.flags?.['has_runeblade'] && game.player.story?.flags?.['dragon_ally'];
    if (!ready) {
      return ok([
        'You raise your weapon — and every courtier turns as one. Without a blade that cuts oaths and an ally at your back, the throne will simply add your voice to its chorus.',
        'You are not ready to face him.',
      ]);
    }
    return ok([
      'From far off, a great cry answers yours — wings.',
      ...startKingEncounter(game, npc.id, 'might'),
    ]);
  }

  if (npc.role !== 'dungeon foe') {
    return ok(`${npc.name} is not looking for a fight in the streets.`);
  }

  const themeId = game.place.dungeonId
    ? game.world.dungeons[game.place.dungeonId]?.themeId
    : undefined;
  const enc = dungeonFoeEncounter(npc.name, npc.level ?? game.settlement?.threat ?? 1, {
    themeId,
  });
  if (npc.storyRole === 'rune_warden_1') {
    enc.tag = 'undead';
    enc.hp = Math.round(enc.hp * 1.2);
    enc.damage = Math.max(1, enc.damage - 1);
    enc.description =
      'The Keeper of Still Breath tears open its own seals. Fever-cold vapor spills around an iron body built to outlast sickness.';
    enc.morale = 9999;
  } else if (npc.storyRole === 'rune_warden_2') {
    enc.tag = 'bandit';
    enc.damage += 2;
    enc.fleeChance = 0;
    enc.description =
      'The Warrant of the Road stamps one iron foot down. Every scored road in the chamber points toward you like an accusation.';
    enc.morale = 9999;
  } else if (npc.storyRole === 'rune_warden_3') {
    enc.tag = 'boss';
    enc.hp = Math.round(enc.hp * 1.1);
    enc.damage += 1;
    enc.description =
      'The Voice of the Oath unfolds from its ledgers. A choir of stolen promises begins a single binding chant behind its visor.';
    enc.morale = 9999;
  } else if (npc.storyRole?.startsWith('rune_warden')) {
    enc.morale = 9999;
  }
  const lateWarrant = !!game.player.story.flags.warden_warrant_late;
  if (
    lateWarrant &&
    (npc.storyRole === 'rune_warden_2' || npc.storyRole === 'rune_warden_3')
  ) {
    enc.hp = Math.round(enc.hp * 1.2);
    enc.damage += 1;
    enc.description += ' Unwatched roads let it entrench; the warrant that would have thinned this came too late.';
  }
  game.startEncounter(enc);
  game.player.flags.combatNpcId = npc.id;
  return ok([
    game.player.combat!.description,
    `Combat with ${npc.name} (level ${game.player.combat!.level})!`,
    ...statusLines(game, game.player.combat!),
    '(strike / guard / feint / read / press / flee)',
  ]);
}

export function handleCombat(game: GameState, verb: string, arg: string): CommandResult {
  const enc = game.player.combat;
  if (!enc) return ok('No fight here.');

  if (verb === 'help' || verb === '?') {
    return ok([
      'Commands:',
      ...availableCommands(game).map((c) => `  ${c.cmd.padEnd(22)} ${c.desc}`),
    ]);
  }
  if (verb === 'inventory' || verb === 'i') return handleInventory(game);
  if (verb === 'use' || verb === 'drink') return handleUse(game, arg);

  if (verb === 'flee') {
    const bonus = game.skill('survival') * 0.04 + game.skill('guile') * 0.02;
    const roll = Math.random();
    if (roll < enc.fleeChance + bonus) {
      game.clearCombat();
      const lines = ['You break away and escape!'];
      if (game.player.flags.pendingTravelSettlementId) {
        const fromId = game.player.travelFrom;
        delete game.player.flags.pendingTravelSettlementId;
        if (typeof fromId === 'string') {
          const from = game.world.settlements[fromId];
          if (from) {
            const outskirts = Object.values(game.world.places).find(
              (p) => p.settlementId === from.id && p.tags.includes('outskirts'),
            );
            const road =
              outskirts ??
              (from.tier === 'hamlet'
                ? game.world.places[from.squareId]
                : Object.values(game.world.places).find(
                    (p) => p.settlementId === from.id && p.tags.includes('road_access'),
                  ));
            if (road) {
              game.player.placeId = road.id;
              game.markVisited();
            }
          }
        }
        game.player.travelFrom = null;
        lines.push('You retreat back along the road.');
        lines.push(...game.describePlace());
      }
      return ok(lines);
    }
    const dmg = foeHit(game, enc, 1);
    game.player.hp -= dmg;
    const lines = [`You fail to escape! The ${enc.name} hits you for ${dmg}.`];
    if (game.player.hp <= 0) return ok([...lines, ...playerDeath(game)]);
    rollNextIntent(game, enc);
    lines.push(...statusLines(game, enc));
    return ok(lines);
  }

  const action =
    verb === 'attack' || verb === 'hit' || verb === 'kill' || verb === 'fight'
      ? 'strike'
      : verb;
  if (!['strike', 'guard', 'feint', 'read', 'press'].includes(action)) {
    return ok('In combat! Try strike, guard, feint, read, press, flee, use, or help.');
  }

  const lines: string[] = [];
  let negated = false;
  let skipFoe = false;
  let strikePunish = false;
  const wasOffBalance = !!enc.playerOffBalance;
  enc.playerGuard = false;

  if (action === 'strike') {
    let dmg = game.weaponDamage() + Math.floor(Math.random() * 3);
    if (wasOffBalance) {
      dmg = Math.max(1, Math.floor(dmg * 0.5));
      lines.push('Off-balance, your strike is clumsy.');
    }
    enc.hp -= dmg;
    lines.push(`You strike the ${enc.name} for ${dmg} damage.`);
    if (enc.intent === 'feint' && !verbCountersIntent('strike', enc.intent)) {
      strikePunish = true;
    }
  } else if (action === 'guard') {
    enc.playerGuard = true;
    let dmg = Math.max(1, Math.floor((game.weaponDamage() + Math.floor(Math.random() * 3)) / 2));
    if (wasOffBalance) dmg = Math.max(1, Math.floor(dmg * 0.5));
    enc.hp -= dmg;
    lines.push(`You guard up, still scoring ${dmg} as you close.`);
  } else if (action === 'feint') {
    if (game.skillCheck('guile', 10)) {
      const dmg = game.weaponDamage() + 3 + Math.floor(Math.random() * 3);
      enc.hp -= dmg;
      enc.morale = (enc.morale ?? 100) - 25;
      skipFoe = true;
      lines.push(`Your feint works — ${dmg} damage, and their nerve slips.`);
      if (verbCountersIntent('feint', enc.intent)) {
        lines.push('You answer their feint with one of your own.');
      }
    } else {
      enc.playerOffBalance = true;
      lines.push('The feint fails; you overcommit and go off-balance.');
    }
  } else if (action === 'read') {
    if (game.skillCheck('lore', 10)) {
      if (verbCountersIntent('read', enc.intent)) {
        negated = true;
        lines.push(`You read their tell — ${enc.intentText ?? 'the opening'}.`);
      } else {
        lines.push('You study them, but this beat holds no special trick.');
      }
    } else {
      lines.push('You try to read them and learn nothing useful.');
    }
  } else if (action === 'press') {
    if (game.skillCheck('survival', 11)) {
      const dmg = game.weaponDamage() + 2 + Math.floor(Math.random() * 4);
      enc.hp -= dmg;
      enc.morale = (enc.morale ?? 100) - 35;
      lines.push(`You press hard — ${dmg} damage. Their will wavers.`);
      if (verbCountersIntent('press', enc.intent)) {
        negated = true;
        lines.push('You spoil their spring with sheer pressure.');
      }
    } else {
      lines.push('Your press meets solid resistance.');
      const dmg = Math.max(1, Math.floor(game.weaponDamage() / 2));
      enc.hp -= dmg;
      lines.push(`Only ${dmg} scrapes through.`);
    }
  }

  // Off-balance from a prior turn clears after you act (unless feint just set it).
  if (wasOffBalance && action !== 'feint') {
    enc.playerOffBalance = false;
  }

  if (enc.hp <= 0) {
    return ok(finishKill(game, enc, lines, false));
  }

  if (
    (action === 'press' || (action === 'feint' && skipFoe)) &&
    checkMoraleBreak(enc)
  ) {
    return ok(finishKill(game, enc, lines, true));
  }

  return ok(
    resolveFoeTurn(game, enc, lines, {
      negated,
      skip: skipFoe,
      strikePunish,
    }),
  );
}

function playerDeath(game: GameState): string[] {
  game.clearCombat();
  game.clearTravelEvent();
  delete game.player.flags.pendingTravelSettlementId;
  game.player.hp = Math.max(1, Math.floor(game.player.maxHp / 2));
  const goldLost = Math.min(game.player.gold, 30);
  game.player.gold -= goldLost;
  const sid = game.place.settlementId ?? game.world.region.settlementIds[0]!;
  const town = game.world.settlements[sid]!;
  game.player.placeId = town.squareId;
  game.markVisited();

  const dayLines = game.advanceHours(24);
  const localFaction = (town.factionPresence[0] as FactionId | undefined) ?? 'merchants';
  const standingLines = [game.addRep(localFaction, -2), game.addRep('temple', -1)];

  return [
    'Darkness takes you...',
    `You awaken a full day later in ${town.name}, poorer and worse regarded. (-${goldLost} gold, -1 day)`,
    ...standingLines,
    ...dayLines,
    ...game.describePlace(),
  ];
}
