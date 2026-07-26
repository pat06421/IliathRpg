import { GameState, type CommandResult } from '../game/GameState';
import { availableCommands } from './available';
import { handleAttack, handleCombat } from './combat';
import { handleSay, handleTalk } from './dialogue';
import {
  handleBuy,
  handleDrop,
  handleEquip,
  handleExamine,
  handleInventory,
  handleList,
  handleSell,
  handleTake,
  handleUnequip,
  handleUse,
} from './inventory';
import { handleGo, handleSearch, handleUnlock } from './places';
import { handleQuests } from './quests';
import { ok } from './result';
import {
  handleFactions,
  handleMap,
  handleRest,
  handleTravel,
  handleTravelChoice,
} from './travel';
import { bootTitle, handleChargen, handleLoad, handleStatus, handleTitle, saveGame } from './title';
import { checkChronicle } from '../story/chronicle';

export { availableCommands, bootTitle };

export function handleCommand(game: GameState, raw: string): CommandResult {
  const wasTitle = game.mode === 'title';
  const res = dispatchCommand(game, raw);
  // Resolve any state-based Chronicle beats (visiting places, taking items,
  // slaying wardens) after the action, but not on the title screen.
  if (!wasTitle && game.mode === 'playing' && !res.clearScreen) {
    const storyLines = checkChronicle(game);
    if (storyLines.length) res.lines = [...res.lines, '', ...storyLines];
  }
  return res;
}

function dispatchCommand(game: GameState, raw: string): CommandResult {
  const line = raw.trim();

  // Character generation captures raw (case-preserving) input.
  if (game.mode === 'title' && game.chargen) {
    return handleChargen(game, line);
  }

  if (!line) return ok([]);

  const parts = line.match(/(?:[^\s"]+|"[^"]*")+/g)?.map((p) => p.replace(/^"|"$/g, '')) ?? [];
  const verb = (parts[0] ?? '').toLowerCase();
  const arg = parts.slice(1).join(' ').trim();

  if (game.mode === 'title') {
    return handleTitle(game, verb, arg);
  }

  if (game.player.combat) {
    return handleCombat(game, verb, arg);
  }

  if (game.player.travelEvent) {
    if (verb === 'help' || verb === '?') {
      return ok([
        'Commands:',
        ...availableCommands(game).map((c) => `  ${c.cmd.padEnd(22)} ${c.desc}`),
      ]);
    }
    return handleTravelChoice(game, verb, arg);
  }

  if (game.player.talkingToNpcId && (verb === 'say' || /^\d+$/.test(verb))) {
    const topicArg = verb === 'say' ? arg : verb;
    return handleSay(game, topicArg);
  }

  switch (verb) {
    case 'help':
    case '?':
      return ok([
        'Commands:',
        ...availableCommands(game).map((c) => `  ${c.cmd.padEnd(22)} ${c.desc}`),
      ]);
    case 'look':
    case 'l':
      return ok(game.describePlace());
    case 'go':
    case 'enter':
    case 'move':
      return handleGo(game, arg);
    case 'search':
      return handleSearch(game);
    case 'unlock':
      return handleUnlock(game, arg);
    case 'talk':
    case 'speak':
      return handleTalk(game, arg);
    case 'say':
      return handleSay(game, arg);
    case 'bye':
    case 'leave':
      game.player.talkingToNpcId = null;
      return ok('You step back from the conversation.');
    case 'take':
    case 'get':
    case 'pick':
      return handleTake(game, arg.replace(/^up\s+/i, ''));
    case 'drop':
      return handleDrop(game, arg);
    case 'equip':
    case 'wear':
    case 'wield':
      return handleEquip(game, arg);
    case 'unequip':
    case 'remove':
      return handleUnequip(game, arg);
    case 'inventory':
    case 'i':
    case 'inv':
      return handleInventory(game);
    case 'examine':
    case 'x':
    case 'inspect':
      return handleExamine(game, arg);
    case 'use':
    case 'drink':
    case 'eat':
      return handleUse(game, arg);
    case 'list':
      return handleList(game);
    case 'buy':
      return handleBuy(game, arg);
    case 'sell':
      return handleSell(game, arg);
    case 'quests':
    case 'journal':
      return handleQuests(game);
    case 'travel':
      return handleTravel(game, arg);
    case 'map':
      return handleMap(game);
    case 'factions':
    case 'rep':
      return handleFactions(game);
    case 'rest':
      return handleRest(game);
    case 'wait':
      return ok([...game.advanceHours(1), 'Time passes.']);
    case 'time':
      return ok(
        `Day ${game.player.day}, ${game.player.hour}:00 (${game.timeOfDay()}). Weather: ${game.player.weather}.`,
      );
    case 'status':
    case 'stats':
      return handleStatus(game);
    case 'save':
      return ok(saveGame(game));
    case 'load':
      return handleLoad(game);
    case 'attack':
    case 'kill':
    case 'hit':
      return handleAttack(game, arg);
    case 'flee':
      return ok('You are not in combat.');
    case 'pay':
    case 'sneak':
    case 'fight':
    case 'listen':
      return ok('Those choices only work during a road encounter.');
    default:
      return ok(`Unknown command '${verb}'. Type 'help' for a list.`);
  }
}
