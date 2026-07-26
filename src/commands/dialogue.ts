import type { GameState } from '../game/GameState';
import type { CommandResult } from '../game/GameState';
import type { Npc } from '../world/types';
import { advanceQuest, offerQuest, tryCompleteQuest } from './quests';
import { advanceChronicleByTalk } from '../story/chronicle';
import { crisisStage, rumorCrisisLine } from '../game/crisisAtmosphere';
import { resolveThroneApproach } from '../game/throneApproaches';
import { applySuccessionChoice, successionChoice } from '../story/succession';
import { ok } from './result';

function matchTopic(npc: Npc, query: string, game: GameState) {
  const q = query.toLowerCase().trim();
  const topics = game.visibleTopics(npc);
  const byIndex = /^(\d+)$/.exec(q);
  if (byIndex) {
    const idx = Number(byIndex[1]) - 1;
    return topics[idx] ?? null;
  }
  return (
    topics.find((t) => t.key === q) ||
    topics.find((t) => t.label.toLowerCase().includes(q) || t.key.includes(q)) ||
    null
  );
}

export function handleTalk(game: GameState, arg: string): CommandResult {
  if (!arg) {
    const names = game.place.npcIds.map((id) => game.world.npcs[id]?.name).filter(Boolean);
    if (!names.length) return ok('There is no one to talk to.');
    return ok(`Talk to whom? Here: ${names.join(', ')}.`);
  }
  const npc = game.findNpc(arg);
  if (!npc) return ok(`No one called '${arg}' is here.`);

  if (npc.faction) {
    const rep = game.player.factions[npc.faction] ?? 0;
    if (rep <= -15 && game.skill('guile') < 4) {
      return ok(`${npc.name} turns away. ("Your reputation precedes you.")`);
    }
  }

  game.player.talkingToNpcId = npc.id;
  const topics = game.visibleTopics(npc);
  const lines = [
    `You approach ${npc.name}.`,
    npc.dialogue.greeting,
    'Topics:',
    ...topics.map((t, i) => `  ${i + 1}. ${t.label}`),
    "Say a number or topic keyword, or 'bye'.",
  ];
  if (npc.shop?.length) {
    lines.push(`(They keep a shop — try 'list', 'buy', 'sell'.)`);
  }
  return ok(lines);
}

export function handleSay(game: GameState, arg: string): CommandResult {
  const npcId = game.player.talkingToNpcId;
  if (!npcId) return ok('You are not talking to anyone. Use talk <name>.');
  const npc = game.world.npcs[npcId];
  if (!npc) {
    game.player.talkingToNpcId = null;
    return ok('They are gone.');
  }
  const topics = game.visibleTopics(npc);
  if (!arg) {
    return ok(['Topics:', ...topics.map((t, i) => `  ${i + 1}. ${t.label}`)]);
  }
  const topic = matchTopic(npc, arg, game);
  if (!topic) return ok(`They shrug. Try say 1, or 'bye'.`);

  const crisisRumor =
    topic.key === 'rumors'
      ? rumorCrisisLine(
          crisisStage(game.player.story.flags),
          successionChoice(game.player.story.flags),
        )
      : null;
  let response = topic.response;
  if (topic.responses?.length) {
    const counterKey = `dialogue:${npc.id}:${topic.key}`;
    const prior = Number(game.player.flags[counterKey] ?? 0);
    response = topic.responses[prior % topic.responses.length]!;
    game.player.flags[counterKey] = prior + 1;
  }
  const lines: string[] = [crisisRumor ?? response];
  const action = topic.action;
  if (action) {
    switch (action.type) {
      case 'offer_quest':
        lines.push(...offerQuest(game, action.questId));
        break;
      case 'complete_quest':
      case 'advance_quest':
        lines.push(...tryCompleteQuest(game, action.questId));
        break;
      case 'heal': {
        const cost = game.healCost(action.cost);
        if (game.player.gold < cost) {
          lines.push(`You lack the offering (${cost} gold).`);
          break;
        }
        game.player.gold -= cost;
        game.player.hp = game.player.maxHp;
        lines.push(`Warm light closes your wounds (${cost} gold). HP restored.`);
        break;
      }
      case 'rest': {
        const cost = game.restCost(action.cost);
        if (game.player.gold < cost) {
          lines.push(`Not enough gold for a room (${cost}).`);
          break;
        }
        game.player.gold -= cost;
        game.player.hp = game.player.maxHp;
        lines.push(...game.advanceHours(8));
        lines.push(`You sleep deeply (${cost} gold). HP restored.`);
        break;
      }
      case 'faction':
        lines.push(game.addRep(action.faction, action.delta));
        break;
      case 'join_guild':
        lines.push(...game.joinGuild(action.guildId));
        break;
      case 'promote_guild':
        lines.push(...game.promoteGuild(action.guildId));
        break;
      case 'charter_intel':
        lines[0] = game.charterRoadIntel();
        break;
      case 'ledger_intel':
        lines[0] = game.ledgerCaravanIntel();
        break;
      case 'temple_intel':
        lines[0] = game.templeShrineIntel();
        break;
      case 'market_intel':
        lines[0] = game.nightMarketIntel();
        break;
      case 'hearth_intel':
        lines[0] = game.hearthLodgeIntel();
        break;
      case 'throne_approach':
        lines.push(...resolveThroneApproach(game, npc.id, action.approach));
        break;
      case 'succession_choice':
        lines.push(...applySuccessionChoice(game, action.choice));
        break;
      case 'advance_chronicle':
        lines.push(...advanceChronicleByTalk(game, action.role));
        break;
    }
  }

  for (const q of game.activeQuests()) {
    const stage = q.stages[q.stageIndex];
    if (stage?.require === 'talk' && stage.talkNpcId === npc.id) {
      lines.push(...advanceQuest(game, q.id));
    }
  }

  if (game.world.npcs[npc.id]) {
    lines.push('', 'Topics:', ...game.visibleTopics(npc).map((t, i) => `  ${i + 1}. ${t.label}`));
  } else {
    game.player.talkingToNpcId = null;
  }
  return ok(lines);
}
