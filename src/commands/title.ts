import { CLASS_NAMES, GameState, type CommandResult } from '../game/GameState';
import { hasSave, loadSave, saveGame } from '../save/save';
import { RACES, RACE_IDS } from '../world/races';
import type { RaceId } from '../world/types';
import { chronicleStatusLines } from '../story/chronicle';
import { LEVEL_CAP, xpToNext } from '../game/progression';
import { availableCommands } from './available';
import { ok } from './result';

const CLASS_BLURB: Record<string, string> = {
  Wanderer: 'a jack of all trades, even-handed in every skill',
  Sellsword: 'a fighter — heavy on might, light on lore',
  Scholar: 'a reader of runes — deep lore, poor at arms',
  Scout: 'a pathfinder — keen guile and survival',
  Mendicant: 'a wandering devotee — balanced toward lore and guile',
};

export function bootTitle(): string[] {
  const saveHint = hasSave() ? "Type 'load' to continue a saved game." : 'No save on disk yet.';
  return [
    '══════════════════════════════════════',
    '  ILIATH — A Procedural Text Realm',
    '══════════════════════════════════════',
    '',
    'A Daggerfall-inspired text adventure.',
    'Towns, roads, dungeons, quests — all seeded.',
    '',
    "Type 'new' to begin (or 'new 12345' for a seed).",
    saveHint,
    "Type 'help' for commands.",
  ];
}

export function handleLoad(game: GameState): CommandResult {
  const data = loadSave();
  if (!data) return ok('No save found.');
  const loaded = GameState.fromSave(data);
  Object.assign(game, loaded);
  game.mode = 'playing';
  return ok(['Game loaded.', '', ...game.describePlace()]);
}

export function handleTitle(game: GameState, verb: string, arg: string): CommandResult {
  switch (verb) {
    case 'help':
    case '?':
      return ok([
        'Commands:',
        ...availableCommands(game).map((c) => `  ${c.cmd.padEnd(22)} ${c.desc}`),
      ]);
    case 'new':
    case 'start': {
      const seed = arg ? Number(arg) : undefined;
      if (arg && Number.isNaN(seed)) return ok('Seed must be a number.');
      game.chargen = { step: 'name', seed };
      return ok([
        '── New Character ──',
        'What name will the Chronicle remember you by?',
        "(type a name, or 'random')",
      ]);
    }
    case 'load':
      return handleLoad(game);
    default:
      return ok("Type 'new' to begin, 'load' to continue, or 'help'.");
  }
}

function racePrompt(): string[] {
  return [
    'Which people are you?',
    ...RACE_IDS.map((r, i) => `  ${i + 1}. ${RACES[r].name} — ${RACES[r].blurb}`),
    "(type a number or name, or 'random')",
  ];
}

function classPrompt(): string[] {
  return [
    'What is your calling?',
    ...CLASS_NAMES.map((c, i) => `  ${i + 1}. ${c} — ${CLASS_BLURB[c]}`),
    "(type a number or name, or 'random')",
  ];
}

function matchRace(text: string): RaceId | null {
  const t = text.toLowerCase().trim();
  if (t === 'random' || t === 'r') return RACE_IDS[Math.floor(Math.random() * RACE_IDS.length)]!;
  const n = Number(t);
  if (Number.isInteger(n) && n >= 1 && n <= RACE_IDS.length) return RACE_IDS[n - 1]!;
  return RACE_IDS.find((r) => RACES[r].name.toLowerCase() === t || RACES[r].name.toLowerCase().startsWith(t)) ?? null;
}

function matchClass(text: string): string | null {
  const t = text.toLowerCase().trim();
  const list = [...CLASS_NAMES];
  if (t === 'random' || t === 'r') return list[Math.floor(Math.random() * list.length)]!;
  const n = Number(t);
  if (Number.isInteger(n) && n >= 1 && n <= list.length) return list[n - 1]!;
  return list.find((c) => c.toLowerCase() === t || c.toLowerCase().startsWith(t)) ?? null;
}

export function handleChargen(game: GameState, input: string): CommandResult {
  const cg = game.chargen!;
  const text = input.trim();

  if (cg.step === 'name') {
    let name = text;
    if (!name) return ok(['Enter a name, or type ' + "'random'."]);
    if (name.toLowerCase() === 'random') {
      const r = RACE_IDS[Math.floor(Math.random() * RACE_IDS.length)]!;
      name = RACES[r].firstNames[Math.floor(Math.random() * RACES[r].firstNames.length)]!;
    }
    cg.name = name.slice(0, 24);
    cg.step = 'race';
    return ok([`Well met, ${cg.name}.`, '', ...racePrompt()]);
  }

  if (cg.step === 'race') {
    const race = matchRace(text);
    if (!race) return ok(racePrompt());
    cg.race = race;
    cg.step = 'class';
    return ok([`${RACES[race].name}. ${RACES[race].blurb}`, '', ...classPrompt()]);
  }

  // class step — finalize the character
  const className = matchClass(text);
  if (!className) return ok(classPrompt());

  const next = new GameState(cg.seed);
  next.configureCharacter(cg.name ?? next.player.name, cg.race ?? next.player.race, className);
  Object.assign(game, next);
  game.mode = 'playing';
  game.chargen = null;
  game.markVisited();

  const p = game.player;
  const sk = p.skills;
  return ok([
    '══════════════════════════════════════',
    '  ILIATH — A Procedural Text Realm',
    '══════════════════════════════════════',
    `Seed: ${game.world.seed}`,
    `You are ${p.name}, a ${RACES[p.race].name} ${p.className}.`,
    `Level ${p.level}.`,
    `Skills — might ${sk.might}, guile ${sk.guile}, lore ${sk.lore}, survival ${sk.survival}`,
    `Gold: ${p.gold}. A rusty sword weighs at your hip.`,
    '',
    ...game.describePlace(),
    '',
    ...chronicleStatusLines(game),
    '',
    "Type 'help' for commands. Try 'go inn', 'search', or 'talk' to someone.",
  ]);
}

export function handleStatus(game: GameState): CommandResult {
  const p = game.player;
  const sk = p.skills;
  const wpn = game.equippedWeapon();
  const arm = game.equippedArmor();
  const wpnDef = wpn ? game.resolveItem(wpn) : null;
  const armDef = arm ? game.resolveItem(arm) : null;
  const wpnLine = wpnDef
    ? `weapon ${wpnDef.name} (${wpnDef.damage ?? 0}+might → ${game.weaponDamage()})`
    : `weapon fists (${game.weaponDamage()})`;
  const armLine = armDef
    ? `armor ${armDef.name} (${armDef.armor ?? 0})`
    : 'armor none';
  return ok([
    `${p.name}, a ${RACES[p.race].name} ${p.className}`,
    p.level >= LEVEL_CAP
      ? `Level ${p.level} (maximum)`
      : `Level ${p.level} — ${p.xp}/${xpToNext(p.level)} XP`,
    `HP ${p.hp}/${p.maxHp}  gold ${p.gold}`,
    wpnLine,
    armLine,
    `Skills: might ${sk.might}, guile ${sk.guile}, lore ${sk.lore}, survival ${sk.survival}`,
    guildStatusLine(game),
    `Day ${p.day}, ${p.hour}:00 (${game.timeOfDay()}), weather ${p.weather}`,
    ...chronicleStatusLines(game),
  ]);
}

function guildStatusLine(game: GameState): string {
  game.normalizeGuildState();
  const joined = Object.entries(game.player.guilds)
    .filter(([, g]) => g.joined)
    .map(([id, g]) => {
      const name = game.world.factions[id as keyof typeof game.world.factions]?.name ?? id;
      return `${name} r${g.rank}`;
    });
  return joined.length ? `Guilds: ${joined.join(', ')}` : 'Guilds: none joined (see factions)';
}

export { saveGame };
