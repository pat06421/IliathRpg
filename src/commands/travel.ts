import type { GameState } from '../game/GameState';
import type { CommandResult } from '../game/GameState';
import { rankName } from '../game/guilds';
import { makeRoadEvent, travelFlavor } from '../game/travelEvents';
import type { TravelChoice, TravelOutcome } from '../world/types';
import { ok } from './result';

export function finishPendingTravel(game: GameState): string[] {
  const pending = game.player.flags.pendingTravelSettlementId;
  if (typeof pending !== 'string') return [];
  const target = game.world.settlements[pending];
  delete game.player.flags.pendingTravelSettlementId;
  game.player.travelFrom = null;
  game.clearTravelEvent();
  if (!target) return ['You stumble onward, lost for a time.'];
  game.player.placeId = target.squareId;
  game.markVisited();
  return [`You reach ${target.name}.`, '', ...game.describePlace()];
}

function applyOutcome(game: GameState, outcome: TravelOutcome): string[] {
  const lines: string[] = [];
  switch (outcome.type) {
    case 'pass':
      if (outcome.message) lines.push(outcome.message);
      lines.push(...finishPendingTravel(game));
      break;
    case 'gold': {
      game.player.gold = Math.max(0, game.player.gold + outcome.amount);
      lines.push(outcome.message ?? `Gold ${outcome.amount >= 0 ? '+' : ''}${outcome.amount}.`);
      if (outcome.amount <= 0 || !outcome.message?.includes('pay')) {
        /* continue travel after gold drain tolls */
      }
      lines.push(...finishPendingTravel(game));
      break;
    }
    case 'loot': {
      const inst = game.giveItemToPlayer(outcome.defId);
      lines.push(outcome.message ?? `You gain ${game.resolveItem(inst)?.name}.`);
      lines.push(...finishPendingTravel(game));
      break;
    }
    case 'damage': {
      game.player.hp -= outcome.amount;
      lines.push(outcome.message ?? `You take ${outcome.amount} damage.`);
      if (game.player.hp <= 0) {
        game.player.hp = 1;
        lines.push('You stagger onward, barely alive.');
      }
      lines.push(...finishPendingTravel(game));
      break;
    }
    case 'faction':
      lines.push(outcome.message ?? '');
      lines.push(game.addRep(outcome.faction, outcome.delta));
      lines.push(...finishPendingTravel(game));
      break;
    case 'combat':
      game.startEncounter(outcome.encounter);
      lines.push(outcome.encounter.description);
      lines.push(`A level ${outcome.encounter.level} ${outcome.encounter.name}!`);
      if (game.player.combat?.intentText) lines.push(game.player.combat.intentText);
      lines.push('(strike / guard / feint / read / press / flee)');
      break;
  }
  return lines.filter(Boolean);
}

/** Circle Elder papers discount paid road tolls without touching vignette data. */
function discountToll(game: GameState, choice: TravelChoice, outcome: TravelOutcome): TravelOutcome {
  if (choice.goldCost == null) return outcome;
  if (outcome.type !== 'gold' || outcome.amount >= 0) return outcome;
  const discounted = game.tollCost(-outcome.amount);
  if (discounted === -outcome.amount) return outcome;
  return {
    ...outcome,
    amount: -discounted,
    message: `${outcome.message ?? 'You pay and pass.'} (Circle paper: ${discounted} gold.)`,
  };
}

function resolveChoice(game: GameState, choice: TravelChoice): string[] {
  const lines: string[] = [];
  const goldCost = choice.goldCost != null ? game.tollCost(choice.goldCost) : null;
  if (goldCost != null && game.player.gold < goldCost) {
    return [`You need ${goldCost} gold for that.`];
  }

  let success = !!choice.freeSuccess;
  if (choice.skill && choice.difficulty != null) {
    let diff = choice.difficulty;
    if (game.player.weather === 'fog' && choice.skill === 'guile') diff -= 1;
    if (game.player.weather === 'rain' && choice.skill === 'survival') diff += 1;
    success = game.skillCheck(choice.skill, diff);
  }

  // goldCost for freeSuccess pay options applied via outcome
  const outcome = discountToll(game, choice, success ? choice.success : choice.fail);
  lines.push(...applyOutcome(game, outcome));
  if (outcome.type !== 'combat') {
    game.clearTravelEvent();
  }
  return lines;
}

function canTravelFrom(game: GameState): boolean {
  const place = game.place;
  const settlement = game.settlement;
  if (!settlement) return false;
  if (place.tags.includes('outskirts') || place.tags.includes('road_access')) return true;
  // Hamlets are the edge community — travel from the square.
  if (settlement.tier === 'hamlet' && place.id === settlement.squareId) return true;
  return false;
}

export function handleTravel(game: GameState, arg: string): CommandResult {
  const here = game.settlement;
  if (!here) return ok('There is nowhere to travel from.');
  if (!canTravelFrom(game)) {
    if (here.tier === 'hamlet') {
      return ok('Return to the square to take the road.');
    }
    return ok('You need to reach the outskirts before taking the road.');
  }
  if (!arg) {
    const names = here.connectedSettlementIds.map((id) => game.world.settlements[id]!.name);
    return ok(`Travel where? Roads: ${names.join(', ')}.`);
  }
  const target = Object.values(game.world.settlements).find(
    (s) => s.name.toLowerCase() === arg.toLowerCase() || s.name.toLowerCase().includes(arg.toLowerCase()),
  );
  if (!target) return ok(`No known town called '${arg}'.`);
  if (!here.connectedSettlementIds.includes(target.id)) {
    return ok(`No direct road from ${here.name} to ${target.name}.`);
  }

  const lines = [...travelFlavor(game, here.name, target.name)];
  if (target.threat > game.player.level + 2) {
    lines.push(
      `The road signs bear old warnings. ${target.name} is dangerous country (threat ~${target.threat}).`,
    );
  }
  lines.push(...game.advanceHours(4));

  game.player.travelFrom = here.id;
  game.player.flags.pendingTravelSettlementId = target.id;

  const event = makeRoadEvent(game);
  if (!event) {
    game.player.placeId = target.squareId;
    game.markVisited();
    game.player.travelFrom = null;
    delete game.player.flags.pendingTravelSettlementId;
    lines.push(`You arrive in ${target.name}.`);
    lines.push('');
    lines.push(...game.describePlace());
    return ok(lines);
  }

  if ('hp' in event) {
    game.startEncounter(event);
    lines.push(event.description);
    lines.push(`A level ${event.level} ${event.name} blocks the road!`);
    if (game.player.combat?.intentText) lines.push(game.player.combat.intentText);
    lines.push('(strike / guard / feint / read / press / flee)');
    return ok(lines);
  }

  game.startTravelEvent(event);
  lines.push(event.description);
  if (event.landmark) lines.push(`Landmark: ${event.landmark}.`);
  lines.push('Choices:');
  event.choices.forEach((c, i) => lines.push(`  ${i + 1}. ${c.label} (${c.id})`));
  lines.push("Type pay, sneak, fight, listen — or the number.");
  return ok(lines);
}

export function handleTravelChoice(game: GameState, verb: string, arg: string): CommandResult {
  const ev = game.player.travelEvent;
  if (!ev) return ok('You are not facing a road choice.');

  const token = (arg || verb).toLowerCase();
  let choice = ev.choices.find((c) => c.id === token);
  if (!choice && /^\d+$/.test(token)) {
    choice = ev.choices[Number(token) - 1];
  }
  if (!choice) {
    choice = ev.choices.find((c) => c.label.toLowerCase().includes(token));
  }
  if (!choice) {
    return ok([
      'Choose:',
      ...ev.choices.map((c, i) => `  ${i + 1}. ${c.label} (${c.id})`),
    ]);
  }
  return ok(resolveChoice(game, choice));
}

const MAP_W = 46;
const MAP_H = 19;
const NODE_MARKERS = '123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function markerFor(index: number): string {
  return NODE_MARKERS[index] ?? '*';
}

function plotRoad(grid: string[][], x0: number, y0: number, x1: number, y1: number): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  let ch = '-';
  if (Math.abs(dy) > Math.abs(dx) * 1.8) ch = '|';
  else if (Math.abs(dx) > Math.abs(dy) * 1.8) ch = '-';
  else ch = dx * dy >= 0 ? '\\' : '/';

  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  if (steps === 0) return;
  for (let i = 1; i < steps; i++) {
    const x = Math.round(x0 + (dx * i) / steps);
    const y = Math.round(y0 + (dy * i) / steps);
    if (y < 0 || y >= grid.length || x < 0 || x >= grid[0]!.length) continue;
    if (grid[y]![x] === ' ') grid[y]![x] = ch;
  }
}

function renderWorldGrid(game: GameState, settlements: { id: string; mapX: number; mapY: number }[]): string[] {
  const grid: string[][] = Array.from({ length: MAP_H }, () => Array<string>(MAP_W).fill(' '));
  const col = (x: number) => Math.min(MAP_W - 1, Math.max(0, Math.round(x * (MAP_W - 1))));
  const row = (y: number) => Math.min(MAP_H - 1, Math.max(0, Math.round(y * (MAP_H - 1))));

  const seen = new Set<string>();
  for (const s of settlements) {
    const full = game.world.settlements[s.id]!;
    for (const nid of full.connectedSettlementIds) {
      const key = [s.id, nid].sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const n = game.world.settlements[nid];
      if (!n) continue;
      plotRoad(grid, col(s.mapX), row(s.mapY), col(n.mapX), row(n.mapY));
    }
  }

  settlements.forEach((s, i) => {
    const isYou = game.settlement?.id === s.id;
    grid[row(s.mapY)]![col(s.mapX)] = isYou ? '@' : markerFor(i);
  });

  const border = `+${'-'.repeat(MAP_W)}+`;
  const lines = [border];
  for (const r of grid) lines.push(`|${r.join('')}|`);
  lines.push(border);
  return lines;
}

export function handleMap(game: GameState): CommandResult {
  const settlements = game.world.region.settlementIds.map((id) => game.world.settlements[id]!);
  const lines = [`— ${game.world.region.name} — world map (seed ${game.world.seed})`, ''];
  lines.push(...renderWorldGrid(game, settlements));
  lines.push('');

  settlements.forEach((s, i) => {
    const marker = game.settlement?.id === s.id ? '@' : markerFor(i);
    const here = game.settlement?.id === s.id ? ' (here)' : '';
    const dungeon = s.dungeonEntranceIds.length ? ' [dungeon]' : '';
    const parent = s.parentSettlementId
      ? ` near ${game.world.settlements[s.parentSettlementId]?.name ?? 'town'}`
      : '';
    lines.push(`${marker}  ${s.name} [${s.tier}]${dungeon} — threat ~${s.threat}${parent}${here}`);
    const roads = s.connectedSettlementIds.map((id) => game.world.settlements[id]!.name).join(', ');
    if (roads) lines.push(`   roads: ${roads}`);
  });

  return ok(lines);
}

export function handleFactions(game: GameState): CommandResult {
  game.normalizeGuildState();
  const lines = ['— Guilds & factions —'];
  for (const f of Object.values(game.world.factions)) {
    const rep = game.player.factions[f.id] ?? 0;
    const progress = game.guildProgress(f.id);
    const membership = progress.joined
      ? `rank ${progress.rank} (${rankName(f.id, progress.rank)}), ${progress.completedJobs} jobs`
      : 'not joined';
    lines.push(`${f.name}: standing ${rep} — ${membership}`);
    lines.push(`  ${f.description}`);
  }
  return ok(lines);
}

export function handleRest(game: GameState): CommandResult {
  if (game.place.tags.includes('inn')) {
    return ok("Speak with the innkeeper and choose rest, or type 'talk innkeeper'.");
  }
  if (game.place.tags.includes('dungeon_room')) {
    return ok('This is no place to rest easy. You wait an hour instead.');
  }
  const lines = [...game.advanceHours(2), 'You rest briefly by the wayside.'];
  game.player.hp = Math.min(game.player.maxHp, game.player.hp + 3 + Math.floor(game.skill('survival') / 2));
  lines.push(`HP now ${game.player.hp}/${game.player.maxHp}.`);
  return ok(lines);
}
