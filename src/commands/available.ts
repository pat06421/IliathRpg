import type { GameState } from '../game/GameState';

export interface CommandOption {
  label: string;
  /** Full command line to execute. */
  run: string;
}

export interface UiCommand {
  id: string;
  /** Shown in the commands panel / help. */
  label: string;
  desc: string;
  /**
   * If set, clicking runs this immediately.
   * If omitted, `options` (or empty-arg `verb`) is used.
   */
  run?: string;
  /** Base verb when picking an option (`go`, `talk`, …). */
  verb?: string;
  /** Live parameter choices. Empty means "none right now". */
  options?: (game: GameState) => CommandOption[];
}

function uniqueByLabel(opts: CommandOption[]): CommandOption[] {
  const seen = new Set<string>();
  const out: CommandOption[] = [];
  for (const o of opts) {
    const key = o.label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(o);
  }
  return out;
}

function withVerb(verb: string, labels: string[]): CommandOption[] {
  return uniqueByLabel(labels.filter(Boolean).map((label) => ({ label, run: `${verb} ${label}` })));
}

function exitOptions(game: GameState, verb: string): CommandOption[] {
  return withVerb(verb, Object.keys(game.place.exits));
}

function npcOptions(game: GameState, verb: string): CommandOption[] {
  return withVerb(
    verb,
    game.place.npcIds.map((id) => game.world.npcs[id]?.name ?? '').filter(Boolean),
  );
}

function groundItemOptions(game: GameState, verb: string): CommandOption[] {
  return withVerb(
    verb,
    game.place.itemUids.map((uid) => {
      const inst = game.world.items[uid];
      return inst ? game.resolveItem(inst)?.name ?? inst.defId : '';
    }),
  );
}

function inventoryOptions(game: GameState, verb: string, kind?: string): CommandOption[] {
  return withVerb(
    verb,
    game.player.inventory
      .map((inst) => {
        const def = game.resolveItem(inst);
        if (!def) return '';
        if (kind && def.kind !== kind) return '';
        return def.name;
      })
      .filter(Boolean),
  );
}

function equipOptions(game: GameState): CommandOption[] {
  return withVerb(
    'equip',
    game.player.inventory
      .map((inst) => {
        const def = game.resolveItem(inst);
        if (!def || (def.kind !== 'weapon' && def.kind !== 'armor')) return '';
        if (def.kind === 'weapon' && inst.uid === game.player.equippedWeaponUid) return '';
        if (def.kind === 'armor' && inst.uid === game.player.equippedArmorUid) return '';
        return def.name;
      })
      .filter(Boolean),
  );
}

function unequipOptions(game: GameState): CommandOption[] {
  const opts: CommandOption[] = [];
  if (game.equippedWeapon()) {
    const def = game.resolveItem(game.equippedWeapon()!);
    opts.push({ label: `weapon (${def?.name ?? 'weapon'})`, run: 'unequip weapon' });
  }
  if (game.equippedArmor()) {
    const def = game.resolveItem(game.equippedArmor()!);
    opts.push({ label: `armor (${def?.name ?? 'armor'})`, run: 'unequip armor' });
  }
  return opts;
}

function unlockOptions(game: GameState): CommandOption[] {
  const labels: string[] = [];
  for (const [label, exit] of Object.entries(game.place.exits)) {
    if (exit.locked) labels.push(label);
  }
  for (const c of game.place.containers) {
    if (c.locked && !c.opened) labels.push(c.name);
  }
  return withVerb('unlock', labels);
}

function examineOptions(game: GameState): CommandOption[] {
  const labels: string[] = [
    ...Object.keys(game.place.exits),
    ...game.place.npcIds.map((id) => game.world.npcs[id]?.name ?? ''),
    ...game.place.itemUids.map((uid) => {
      const inst = game.world.items[uid];
      return inst ? game.resolveItem(inst)?.name ?? inst.defId : '';
    }),
    ...game.player.inventory.map((inst) => game.resolveItem(inst)?.name ?? inst.defId),
    ...game.place.containers.map((c) => c.name),
  ];
  return withVerb('examine', labels.filter(Boolean));
}

function shopBuyOptions(game: GameState): CommandOption[] {
  const npc = game.findShopkeeper();
  if (!npc?.shop?.length) return [];
  return withVerb(
    'buy',
    npc.shop
      .filter((s) => s.qty > 0)
      .map((s) => game.itemDef(s.defId)?.name ?? s.defId),
  );
}

function shopSellOptions(game: GameState): CommandOption[] {
  return withVerb(
    'sell',
    game.player.inventory
      .map((inst) => {
        const def = game.resolveItem(inst);
        if (!def || def.kind === 'quest' || def.kind === 'key') return '';
        return def.name;
      })
      .filter(Boolean),
  );
}

function travelOptions(game: GameState): CommandOption[] {
  const here = game.settlement;
  if (!here) return [];
  return withVerb(
    'travel',
    here.connectedSettlementIds.map((id) => game.world.settlements[id]?.name ?? ''),
  );
}

function sayOptions(game: GameState): CommandOption[] {
  const npcId = game.player.talkingToNpcId;
  if (!npcId) return [];
  const npc = game.world.npcs[npcId];
  if (!npc) return [];
  return game.visibleTopics(npc).map((t, i) => ({
    label: `${i + 1}. ${t.label}`,
    run: `say ${i + 1}`,
  }));
}

function roadChoiceOptions(game: GameState): CommandOption[] {
  const ev = game.player.travelEvent;
  if (!ev) return [];
  return ev.choices.map((c, i) => ({
    label: `${i + 1}. ${c.label}`,
    run: String(i + 1),
  }));
}

/** Rich command list used by the clickable panel and by help text. */
export function uiCommands(game: GameState): UiCommand[] {
  if (game.mode === 'title') {
    return [
      { id: 'new', label: 'new', desc: 'Start a new game', run: 'new' },
      { id: 'load', label: 'load', desc: 'Load the last save', run: 'load' },
      { id: 'help', label: 'help', desc: 'List commands', run: 'help' },
    ];
  }

  if (game.player.combat) {
    return [
      { id: 'strike', label: 'strike', desc: 'Normal weapon hit', run: 'strike' },
      { id: 'guard', label: 'guard', desc: 'Half damage dealt; take less', run: 'guard' },
      { id: 'feint', label: 'feint', desc: 'Guile — bonus hit, shake morale', run: 'feint' },
      { id: 'read', label: 'read', desc: 'Lore — blunt a telegraph', run: 'read' },
      { id: 'press', label: 'press', desc: 'Survival — push; may break them', run: 'press' },
      { id: 'flee', label: 'flee', desc: 'Try to escape', run: 'flee' },
      { id: 'inventory', label: 'inventory', desc: 'Check your gear', run: 'inventory' },
      {
        id: 'use',
        label: 'use <item>',
        desc: 'Use a consumable',
        verb: 'use',
        options: (g) => inventoryOptions(g, 'use', 'consumable'),
      },
      { id: 'help', label: 'help', desc: 'List commands', run: 'help' },
    ];
  }

  if (game.player.travelEvent) {
    return [
      {
        id: 'road',
        label: 'choose…',
        desc: 'Pick a road action',
        options: roadChoiceOptions,
      },
      { id: 'help', label: 'help', desc: 'List commands', run: 'help' },
    ];
  }

  if (game.player.talkingToNpcId) {
    const cmds: UiCommand[] = [
      {
        id: 'say',
        label: 'say <topic>',
        desc: 'Choose a dialogue option',
        verb: 'say',
        options: sayOptions,
      },
      { id: 'bye', label: 'bye', desc: 'End conversation', run: 'bye' },
    ];
    const shop = game.findShopkeeper();
    if (shop?.shop?.length) {
      cmds.push(
        { id: 'list', label: 'list', desc: 'List shop wares', run: 'list' },
        {
          id: 'buy',
          label: 'buy <item>',
          desc: 'Buy from a shopkeeper',
          verb: 'buy',
          options: shopBuyOptions,
        },
        {
          id: 'sell',
          label: 'sell <item>',
          desc: 'Sell to a shopkeeper',
          verb: 'sell',
          options: shopSellOptions,
        },
      );
    }
    cmds.push({ id: 'help', label: 'help', desc: 'List commands', run: 'help' });
    return cmds;
  }

  const list: UiCommand[] = [
    { id: 'help', label: 'help', desc: 'List available commands', run: 'help' },
    { id: 'look', label: 'look', desc: 'Describe your surroundings', run: 'look' },
    {
      id: 'go',
      label: 'go <place>',
      desc: 'Move to a nearby place',
      verb: 'go',
      options: (g) => exitOptions(g, 'go'),
    },
    {
      id: 'enter',
      label: 'enter <place>',
      desc: 'Same as go',
      verb: 'enter',
      options: (g) => exitOptions(g, 'enter'),
    },
    { id: 'search', label: 'search', desc: 'Search for hidden items and chests', run: 'search' },
    {
      id: 'unlock',
      label: 'unlock <name>',
      desc: 'Unlock a door or container',
      verb: 'unlock',
      options: unlockOptions,
    },
    {
      id: 'talk',
      label: 'talk <name>',
      desc: 'Speak with someone here',
      verb: 'talk',
      options: (g) => npcOptions(g, 'talk'),
    },
    {
      id: 'take',
      label: 'take <item>',
      desc: 'Pick something up',
      verb: 'take',
      options: (g) => groundItemOptions(g, 'take'),
    },
    {
      id: 'drop',
      label: 'drop <item>',
      desc: 'Drop something',
      verb: 'drop',
      options: (g) => inventoryOptions(g, 'drop'),
    },
    {
      id: 'equip',
      label: 'equip <item>',
      desc: 'Equip a weapon or armor',
      verb: 'equip',
      options: equipOptions,
    },
    {
      id: 'unequip',
      label: 'unequip <slot>',
      desc: 'Unequip weapon or armor',
      verb: 'unequip',
      options: unequipOptions,
    },
    { id: 'inventory', label: 'inventory', desc: 'List carried items', run: 'inventory' },
    {
      id: 'examine',
      label: 'examine <thing>',
      desc: 'Inspect an item, person, or place',
      verb: 'examine',
      options: examineOptions,
    },
    {
      id: 'use',
      label: 'use <item>',
      desc: 'Use a consumable',
      verb: 'use',
      options: (g) => inventoryOptions(g, 'use', 'consumable'),
    },
    { id: 'list', label: 'list', desc: 'List shop wares', run: 'list' },
    {
      id: 'buy',
      label: 'buy <item>',
      desc: 'Buy from a shopkeeper',
      verb: 'buy',
      options: shopBuyOptions,
    },
    {
      id: 'sell',
      label: 'sell <item>',
      desc: 'Sell to a shopkeeper',
      verb: 'sell',
      options: shopSellOptions,
    },
    { id: 'quests', label: 'quests', desc: 'Show your journal', run: 'quests' },
    {
      id: 'travel',
      label: 'travel <town>',
      desc: 'Take the road (outskirts, or hamlet square)',
      verb: 'travel',
      options: travelOptions,
    },
    { id: 'map', label: 'map', desc: 'Show the world map and roads', run: 'map' },
    { id: 'factions', label: 'factions', desc: 'Show guild standing and ranks', run: 'factions' },
    { id: 'rest', label: 'rest', desc: 'Rest if at an inn (or wait)', run: 'rest' },
    { id: 'wait', label: 'wait', desc: 'Pass an hour', run: 'wait' },
    { id: 'time', label: 'time', desc: 'Check the hour and day', run: 'time' },
    { id: 'status', label: 'status', desc: 'Show HP, gold, skills, and class', run: 'status' },
    { id: 'save', label: 'save', desc: 'Save progress', run: 'save' },
    { id: 'load', label: 'load', desc: 'Load the last save', run: 'load' },
  ];

  if (game.place.tags.includes('dungeon_room') || game.place.tags.includes('dungeon_entrance')) {
    list.push({
      id: 'attack',
      label: 'attack <name>',
      desc: 'Attack a hostile here',
      verb: 'attack',
      options: (g) => npcOptions(g, 'attack'),
    });
  }

  return list;
}

/** Help / legacy shape: `{ cmd, desc }`. */
export function availableCommands(game: GameState): { cmd: string; desc: string }[] {
  return uiCommands(game).map((c) => ({ cmd: c.label, desc: c.desc }));
}
