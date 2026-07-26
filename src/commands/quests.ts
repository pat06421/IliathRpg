import type { GameState } from '../game/GameState';
import type { Quest } from '../world/types';
import { chronicleStatusLines } from '../story/chronicle';
import { ok } from './result';
import type { CommandResult } from '../game/GameState';

export function handleQuests(game: GameState): CommandResult {
  const all = Object.values(game.world.quests);
  const active = all.filter((q) => q.status === 'active');
  const done = all.filter((q) => q.status === 'completed');
  const failed = all.filter((q) => q.status === 'failed');
  const lines = ['— Journal —'];
  const chron = chronicleStatusLines(game);
  if (chron.length) {
    lines.push(...chron, '');
  }
  if (!active.length) lines.push('No active quests. Talk to townsfolk.');
  for (const q of active) {
    const stage = q.stages[q.stageIndex];
    lines.push(`* ${q.title} [${q.kind}] stage ${q.stageIndex + 1}/${q.stages.length}`);
    lines.push(`  ${q.description}`);
    if (stage) lines.push(`  Next: ${stage.hint}`);
    if (q.deadlineDay != null) lines.push(`  Deadline: day ${q.deadlineDay}`);
  }
  if (done.length) {
    lines.push('', `Completed (${done.length}): ${done.map((q) => q.title).join('; ')}`);
  }
  if (failed.length) {
    lines.push(`Failed (${failed.length}): ${failed.map((q) => q.title).join('; ')}`);
  }
  return ok(lines);
}

function stageSatisfied(game: GameState, q: Quest): boolean {
  const stage = q.stages[q.stageIndex];
  if (!stage) return true;
  switch (stage.require) {
    case 'none':
      return true;
    case 'item':
      return !!stage.itemDefId && game.hasItemDef(stage.itemDefId);
    case 'talk':
      return (
        !!stage.talkNpcId &&
        game.player.talkingToNpcId === stage.talkNpcId &&
        (!stage.itemDefId || game.hasItemDef(stage.itemDefId))
      );
    case 'place':
      return !!stage.placeId && game.player.placeId === stage.placeId;
    case 'kill':
      return !!stage.killNpcId && game.removedNpcIds.includes(stage.killNpcId);
    default:
      return false;
  }
}

/** Try to advance or complete a quest. */
export function advanceQuest(game: GameState, questId: string): string[] {
  const q = game.world.quests[questId];
  if (!q) return ['That quest is unknown.'];
  if (q.status === 'completed') return ['Already completed.'];
  if (q.status === 'failed') return ['That quest has failed.'];
  if (q.status !== 'active') return ['You have not accepted that quest yet.'];

  const lines: string[] = [];
  const stage = q.stages[q.stageIndex];
  if (!stage) {
    return finishQuest(game, q);
  }

  if (!stageSatisfied(game, q)) {
    return [`Not yet: ${stage.hint}`];
  }

  if (stage.grantItemDefId && !game.hasItemDef(stage.grantItemDefId)) {
    game.giveItemToPlayer(stage.grantItemDefId);
    lines.push(`You receive ${game.itemDef(stage.grantItemDefId)?.name ?? stage.grantItemDefId}.`);
  }

  if (stage.removeItem && stage.itemDefId) {
    game.removeItemDef(stage.itemDefId);
  }

  q.stageIndex += 1;
  game.refreshSettlementGossip(q.settlementId);

  if (q.stageIndex >= q.stages.length) {
    lines.push(...finishQuest(game, q));
  } else {
    const next = q.stages[q.stageIndex]!;
    lines.push(`Quest progress: ${q.title}.`);
    lines.push(`Next: ${next.hint}`);
  }
  return lines;
}

function finishQuest(game: GameState, q: Quest): string[] {
  q.status = 'completed';
  game.player.gold += q.rewardGold;
  const lines = [`Quest complete: ${q.title}!`, `You receive ${q.rewardGold} gold.`];
  lines.push(...game.addXp(q.rewardXp ?? Math.max(30, Math.round(q.rewardGold * 1.5))));
  if (q.faction) lines.push(game.addRep(q.faction, q.rewardRep));
  else if (q.rewardRep) lines.push(game.addRep('merchants', q.rewardRep));
  if (q.reputationEffects?.length) {
    lines.push(...game.applyReputationEffects(q.reputationEffects));
  }
  const guildId = q.guildId ?? q.faction;
  if (guildId) lines.push(...game.recordGuildJob(guildId));
  if (q.rewardSkills) {
    for (const [sk, delta] of Object.entries(q.rewardSkills)) {
      if (delta) lines.push(game.addSkill(sk as keyof typeof q.rewardSkills, delta));
    }
  }
  if (q.completionFlags) {
    const preparationNames: Record<string, string> = {
      charter_route: 'Warden route',
      circle_papers: 'Crown papers',
      temple_oath_lore: 'Counter-oath',
      night_infiltration: 'Night route',
      hearth_shelter: 'Shelter network',
    };
    for (const [flag, value] of Object.entries(q.completionFlags)) {
      game.player.story.flags[flag] = value;
      lines.push(
        `Chronicle preparation gained: ${preparationNames[flag] ?? flag}. It may matter at the throne.`,
      );
    }
  }
  if (q.choiceGroup) {
    for (const sibling of Object.values(game.world.quests)) {
      if (
        sibling.id !== q.id &&
        sibling.choiceGroup === q.choiceGroup &&
        (sibling.status === 'available' || sibling.status === 'active')
      ) {
        sibling.status = 'failed';
        game.refreshSettlementGossip(sibling.settlementId);
        lines.push(`Choice closed: ${sibling.title}.`);
      }
    }
  }
  game.refreshSettlementGossip(q.settlementId);
  return lines;
}

export function tryCompleteQuest(game: GameState, questId: string): string[] {
  return advanceQuest(game, questId);
}

export function offerQuest(game: GameState, questId: string): string[] {
  const q = game.world.quests[questId];
  if (!q) return ['Unknown quest.'];
  if (q.choiceGroup) {
    const settled = Object.values(game.world.quests).find(
      (other) =>
        other.id !== q.id &&
        other.choiceGroup === q.choiceGroup &&
        (other.status === 'active' || other.status === 'completed'),
    );
    if (settled) {
      return [`That choice is closed. You already chose: ${settled.title}.`];
    }
  }
  if (q.status === 'completed') return ['That matter is already settled.'];
  if (q.status === 'failed') return ['That chance has passed.'];
  if (q.status === 'active') return ['You are already on that task.'];

  const gateGuild = q.guildId ?? q.faction;
  if (q.faction && q.minFaction != null) {
    const rep = game.player.factions[q.faction] ?? 0;
    if (rep < q.minFaction) {
      return [
        `They refuse you. (${game.world.factions[q.faction].name} reputation ${rep}, need ${q.minFaction}.)`,
      ];
    }
  }
  if (gateGuild && q.minGuildRank != null) {
    const progress = game.guildProgress(gateGuild);
    if (!progress.joined || progress.rank < q.minGuildRank) {
      const name = game.world.factions[gateGuild]?.name ?? gateGuild;
      return [
        `They refuse you. (Need ${name} rank ${q.minGuildRank}; you are ${progress.joined ? progress.rank : 'unjoined'}.)`,
      ];
    }
  }

  q.status = 'active';
  q.stageIndex = 0;
  if (q.deadlineDaysFromAccept != null) {
    q.deadlineDay = game.player.day + q.deadlineDaysFromAccept;
  }
  const lines = [`Quest accepted: ${q.title}.`];
  if (q.deadlineDay != null) lines.push(`Deadline: day ${q.deadlineDay}.`);
  if (q.choiceGroup) {
    for (const sibling of Object.values(game.world.quests)) {
      if (
        sibling.id !== q.id &&
        sibling.choiceGroup === q.choiceGroup &&
        sibling.status === 'available'
      ) {
        sibling.status = 'failed';
        game.refreshSettlementGossip(sibling.settlementId);
        lines.push(`Choice closed: ${sibling.title}.`);
      }
    }
  }
  const stage = q.stages[0];
  if (stage?.require === 'none') {
    lines.push(...advanceQuest(game, questId));
  } else if (stage) {
    lines.push(`Next: ${stage.hint}`);
  }
  game.refreshSettlementGossip(q.settlementId);
  return lines;
}

/** Auto-check place/item stages when looking or moving. */
export function autoCheckQuests(game: GameState): string[] {
  const lines: string[] = [];
  for (const q of game.activeQuests()) {
    const stage = q.stages[q.stageIndex];
    if (!stage) continue;
    if (stage.require === 'place' && stageSatisfied(game, q)) {
      lines.push(...advanceQuest(game, q.id));
    }
    if (stage.require === 'item' && stageSatisfied(game, q) && stage.talkNpcId == null) {
      // Don't auto-finish item stages that need turn-in; only notify
      if (q.stages[q.stageIndex + 1]?.require === 'talk') {
        lines.push(`You have what ${q.title} needs. Report back when ready.`);
      }
    }
  }
  return lines;
}
