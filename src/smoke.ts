import { handleCommand } from './commands/parser';
import { GameState } from './game/GameState';
import { dungeonFoeEncounter, makeRoadEvent, travelFlavor } from './game/travelEvents';
import { TRAVEL_VIGNETTES } from './game/travelVignettes';
import {
  crisisDangerStage,
  crisisLandmarks,
  crisisStage,
  placeCrisisLine,
  roadThreatNudge,
  rumorCrisisLine,
  travelCrisisLine,
} from './game/crisisAtmosphere';
import { applySuccessionChoice } from './story/succession';
import { FACTION_IDS, GUILD_DEFS } from './game/guilds';
import { xpToNext } from './game/progression';
import { advanceQuest, offerQuest } from './commands/quests';
import {
  availableThroneApproaches,
  resolveThroneApproach,
} from './game/throneApproaches';
import { CHRONICLE_BEATS, chronicleStatusLines } from './story/chronicle';
import { generateWorld } from './gen/worldGen';
import { INN_BLUEPRINTS } from './gen/blueprints/inns';
import { DUNGEON_LAYOUTS } from './gen/dungeons/layouts';
import { DUNGEON_THEMES } from './gen/dungeons/themes';
import { QUEST_CATALOG, settlementsAtHops } from './gen/quests/catalog';
import { validateCatalogs, validateWorldContent } from './gen/validateContent';
import { createRng } from './gen/rng';
import type { FactionId, Place } from './world/types';

const assert = {
  ok(value: unknown, message = 'smoke assertion failed') {
    if (!value) throw new Error(message);
  },
  equal(actual: unknown, expected: unknown) {
    if (actual !== expected) throw new Error(`expected ${String(expected)}, got ${String(actual)}`);
  },
  deepEqual(actual: unknown, expected: unknown) {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);
    if (a !== b) throw new Error(`expected ${b}, got ${a}`);
  },
};

const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => void store.set(k, String(v)),
  removeItem: (k) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
};

function run(game: GameState, cmd: string) {
  const r = handleCommand(game, cmd);
  return r.lines;
}

const game = new GameState(42);
game.mode = 'title';
// Character generation flow: new -> name -> race -> class
run(game, 'new 42');
console.log('chargen step after new', game.chargen?.step);
run(game, 'Test Hero');
run(game, '2'); // race by number
const finalize = run(game, 'Scholar'); // class by name
console.log('chargen done, playing?', (game.mode as string) === 'playing', 'race', game.player.race);
console.log('intro has chronicle', finalize.some((l) => /Chronicle/.test(l)));
console.log('seed', game.world.seed);
console.log('towns', Object.keys(game.world.settlements).length);
const capitalSett = game.world.settlements[game.world.capitalSettlementId]!;
console.log('capital', capitalSett.name, 'tier', capitalSett.tier);
assert.equal(capitalSett.tier, 'city');
assert.ok(capitalSett.features.includes('outskirts'));
assert.ok(
  Object.values(game.world.places).some(
    (p) => p.settlementId === capitalSett.id && p.storyTag === 'dig_site',
  ),
);
console.log('skills', game.player.skills);
assert.ok(game.player.equippedWeaponUid, 'starter sword should be equipped');
assert.equal(game.equippedWeapon()?.defId, 'rusty_sword');
assert.equal(game.player.equippedArmorUid, null);
const fistDmg = (() => {
  game.unequipSlot('weapon');
  return game.weaponDamage();
})();
assert.ok(fistDmg >= 2, 'fists should deal base damage');
const equipLines = run(game, 'equip rusty sword');
assert.ok(equipLines.some((l) => /equip/i.test(l)), `equip failed: ${equipLines.join(' | ')}`);
assert.equal(game.equippedWeapon()?.defId, 'rusty_sword');
const swordDmg = game.weaponDamage();
assert.ok(swordDmg > fistDmg, `equipped sword should outdamage fists (${swordDmg} vs ${fistDmg})`);

// Give armor, equip, verify armorValue, then drop clears slot.
const vest = game.giveItemToPlayer('leather_vest');
run(game, 'equip leather vest');
assert.equal(game.player.equippedArmorUid, vest.uid);
assert.ok(game.armorValue() >= 2, 'leather vest should grant armor');
run(game, 'drop leather vest');
assert.equal(game.player.equippedArmorUid, null);
assert.equal(game.armorValue(), 0);
console.log('equip ok', 'weapon', game.equippedWeapon()?.defId, 'dmg', game.weaponDamage());
console.log('dungeons', Object.keys(game.world.dungeons).length);
console.log('quests', Object.keys(game.world.quests).length);
const capitalThreat = game.world.settlements[game.world.capitalSettlementId]!.threat;
const farthest = Object.values(game.world.settlements).sort(
  (a, b) => b.distanceFromCapital - a.distanceFromCapital || b.threat - a.threat,
)[0]!;
assert.equal(capitalThreat, 1);
assert.ok(farthest.threat >= capitalThreat);
const nearFoe = dungeonFoeEncounter('near foe', capitalThreat);
const farFoe = dungeonFoeEncounter('far foe', farthest.threat);
assert.ok(farFoe.hp >= nearFoe.hp && farFoe.damage >= nearFoe.damage);
console.log('threat', capitalThreat, '→', farthest.threat, 'scaled hp', nearFoe.hp, '→', farFoe.hp);
console.log(
  'wardens',
  ['npc:rune_warden_1', 'npc:rune_warden_2', 'npc:rune_warden_3'].filter((k) => game.world.storyAnchors[k]).length,
);
const wardenLevels = ['npc:rune_warden_1', 'npc:rune_warden_2', 'npc:rune_warden_3'].map(
  (key) => game.world.npcs[game.world.storyAnchors[key]!]!.level,
);
assert.deepEqual(wardenLevels, [8, 15, 22]);
assert.equal(game.world.npcs[game.world.storyAnchors['npc:king']!]!.level, 30);
console.log('story boss levels', [...wardenLevels, 30]);

// Living Crisis derives entirely from existing Chronicle flags.
assert.equal(crisisStage({}), 0);
assert.equal(crisisStage({ heard_dig: true }), 1);
assert.equal(crisisStage({ heard_dig: true, knows_wardens: true }), 2);
assert.equal(crisisStage({ knows_truth: true }), 3);
assert.equal(crisisStage({ knows_truth: true, dragon_ally: true }), 4);
const crisisRng = createRng(42);
assert.equal(travelCrisisLine(0, crisisRng), null);
assert.ok(travelCrisisLine(1, crisisRng));
assert.ok(rumorCrisisLine(2)?.includes('warden'));
assert.ok(crisisLandmarks(3).length >= 2);
assert.equal(roadThreatNudge(0), 0);
assert.equal(roadThreatNudge(2), 1);
assert.equal(roadThreatNudge(4), 2);
assert.ok(
  TRAVEL_VIGNETTES.filter((v) => (v.crisisStageMin ?? 0) > 0).length >= 7,
);
assert.ok(TRAVEL_VIGNETTES.some((v) => v.crisisStageMin === 4));
const capitalForCrisis = game.world.settlements[game.world.capitalSettlementId]!;
assert.equal(placeCrisisLine(0, capitalForCrisis), null);
assert.ok(placeCrisisLine(1, capitalForCrisis)?.includes(capitalForCrisis.name));
game.player.story.flags.heard_dig = true;
assert.ok(travelFlavor(game, capitalForCrisis.name, farthest.name).some((l) => /cough|cot/i.test(l)));
assert.ok(game.describePlace().some((l) => l.startsWith('Crisis:')));
run(game, 'save');
run(game, 'load');
assert.equal(crisisStage(game.player.story.flags), 1);
assert.ok(game.describePlace().some((l) => l.startsWith('Crisis:')));
const crisisInnkeeper = Object.values(game.world.npcs).find(
  (n) => n.role === 'innkeeper' && n.dialogue.topics.some((t) => t.key === 'rumors'),
)!;
game.player.placeId = crisisInnkeeper.placeId;
game.player.talkingToNpcId = crisisInnkeeper.id;
assert.ok(run(game, 'say rumors').some((l) => /Quiet Sickness/i.test(l)));

// Each promoted warden owns a distinct room fantasy and combat intent tag.
const expectedWardenTags = ['undead', 'bandit', 'boss'];
const wardenKeywords = [/grey|fever|sealed|still/i, /warrant|road/i, /oath|ledger|binding|chant/i];
const wardenIntelCalls = ['hearth', 'charter', 'ledger'] as const;
for (let i = 0; i < 3; i++) {
  const wg = new GameState(42);
  wg.mode = 'playing';
  const wid = wg.world.storyAnchors[`npc:rune_warden_${i + 1}`]!;
  const warden = wg.world.npcs[wid]!;
  const dungeon = Object.values(wg.world.dungeons).find((d) => d.bossNpcId === wid)!;
  const entrance = wg.world.places[dungeon.entrancePlaceId]!;
  const bossPlace = wg.world.places[warden.placeId]!;
  assert.ok(wardenKeywords[i]!.test(warden.description), `warden ${i + 1} description lacks fantasy`);
  assert.ok(
    wardenKeywords[i]!.test(`${entrance.description} ${bossPlace.description}`),
    `warden ${i + 1} rooms lack fantasy`,
  );
  wg.player.placeId = bossPlace.id;
  run(wg, `attack ${warden.name}`);
  assert.equal(wg.player.combat?.tag, expectedWardenTags[i]);

  const settlement = wg.world.settlements[dungeon.settlementId]!;
  wg.player.placeId = settlement.squareId;
  const intel =
    wardenIntelCalls[i] === 'hearth'
      ? wg.hearthLodgeIntel()
      : wardenIntelCalls[i] === 'charter'
        ? wg.charterRoadIntel()
        : wg.ledgerCaravanIntel();
  assert.ok(
    new RegExp(i === 0 ? 'First Warden' : i === 1 ? 'Second Warden' : 'Last Warden').test(intel),
    `warden ${i + 1} missing from guild intel: ${intel}`,
  );
}

// Level-up is numeric only: HP plus a deterministic class-favored skill.
const levelGame = new GameState(99);
levelGame.configureCharacter('Leveler', 'ashborn', 'Scholar');
const loreBefore = levelGame.player.skills.lore;
const hpBefore = levelGame.player.maxHp;
levelGame.player.xp = xpToNext(1) - 1;
const levelLines = levelGame.addXp(1);
assert.equal(levelGame.player.level, 2);
assert.equal(levelGame.player.skills.lore, loreBefore + 1);
assert.equal(levelGame.player.maxHp, hpBefore + 4);
assert.ok(levelLines.some((line) => line.includes('Level 2')));

// Combat kills award encounter XP; attack aliases strike.
const killGame = new GameState(101);
killGame.mode = 'playing';
killGame.startEncounter({
  name: 'smoke foe',
  description: 'A disposable test foe.',
  tag: 'bandit',
  hp: 1,
  damage: 0,
  gold: 0,
  fleeChance: 0,
  level: 1,
  xp: 33,
});
assert.ok(killGame.player.combat?.intentText, 'encounter should telegraph');
run(killGame, 'attack');
assert.equal(killGame.player.xp, 33);

// Guard reduces incoming damage vs a heavy hit.
const guardGame = new GameState(103);
guardGame.mode = 'playing';
guardGame.player.hp = 40;
guardGame.player.maxHp = 40;
guardGame.startEncounter({
  name: 'test brute',
  description: 'A bruiser for guard tests.',
  tag: 'bandit',
  hp: 40,
  damage: 10,
  gold: 0,
  fleeChance: 0,
  level: 1,
  xp: 10,
  intent: 'heavy',
  intentText: 'test brute winds up for a crushing blow. (guard/read)',
  morale: 100,
});
// Force heavy intent after startEncounter may have overwritten it
guardGame.player.combat!.intent = 'heavy';
guardGame.player.combat!.intentText = 'test brute winds up for a crushing blow. (guard/read)';
guardGame.player.combat!.damage = 10;
const beforeHp = guardGame.player.hp;
run(guardGame, 'guard');
const guardedTaken = beforeHp - guardGame.player.hp;
assert.ok(guardGame.player.combat, 'fight should continue');
assert.ok(guardedTaken <= 6, `guard should blunt heavy hit, took ${guardedTaken}`);

// Press can force a morale break on a rattled low-HP bandit.
const breakGame = new GameState(104);
breakGame.mode = 'playing';
breakGame.player.skills.survival = 20;
breakGame.startEncounter({
  name: 'shaky brigand',
  description: 'Ready to run.',
  tag: 'bandit',
  hp: 12,
  maxHp: 40,
  damage: 2,
  gold: 20,
  fleeChance: 0.5,
  level: 1,
  xp: 40,
  morale: 30,
});
const breakLines = run(breakGame, 'press');
assert.ok(
  breakLines.some((l) => /breaks and runs/i.test(l)),
  `expected morale break: ${breakLines.join(' | ')}`,
);
assert.ok(breakGame.player.xp > 0 && breakGame.player.xp < 40);
assert.equal(breakGame.player.combat, null);

// Quest completion awards its authored XP.
const questGame = new GameState(102);
const xpQuest = Object.values(questGame.world.quests)[0]!;
xpQuest.status = 'active';
xpQuest.stageIndex = xpQuest.stages.length;
const questLines = advanceQuest(questGame, xpQuest.id);
assert.ok(questLines.some((line) => line.includes(`${xpQuest.rewardXp} XP`)));

const sampleQuest = Object.values(game.world.quests)[0];
console.log('sample quest stages', sampleQuest?.stages.length, sampleQuest?.title);

run(game, 'go inn');
console.log('at', game.place.name, 'exits', Object.keys(game.place.exits));
console.log(
  'visited',
  game.player.visitedPlaceIds.length,
  game.player.visitedPlaceIds.includes(game.world.startingPlaceId),
  game.player.visitedPlaceIds.includes(game.player.placeId),
);

run(game, 'go square');
run(game, 'go market');
const list = run(game, 'list');
console.log('list', list.slice(0, 3).join(' | '));
console.log('buy', run(game, 'buy rations')[0]);

run(game, 'go square');
run(game, 'go inn');
// force search / pick success for smoke determinism
game.player.skills.guile = 10;
game.player.skills.lore = 10;
console.log(
  'search inn',
  run(game, 'search')
    .filter((l) => /find|nothing|search/i.test(l))
    .join(' | '),
);
// Take any key found in the common room, then unlock/enter whatever exit the scenario offers.
for (const uid of [...game.player.inventory.map((i) => i.uid), ...game.place.itemUids]) {
  const inst = game.world.items[uid] ?? game.player.inventory.find((i) => i.uid === uid);
  if (!inst) continue;
  const def = game.itemDef(inst.defId);
  if (def?.kind === 'key' && game.place.itemUids.includes(uid)) {
    run(game, `take ${def.name}`);
  }
}
const lockedExit = Object.entries(game.place.exits).find(([, e]) => e.locked);
const anyExtraExit = Object.keys(game.place.exits).find((label) => label !== 'square');
if (lockedExit) {
  console.log('unlock', run(game, `unlock ${lockedExit[0]}`)[0]);
  run(game, `go ${lockedExit[0]}`);
  console.log('inn room', game.place.name, 'scenario', game.settlement?.innScenarioId);
} else if (anyExtraExit) {
  run(game, `go ${anyExtraExit}`);
  console.log('inn room', game.place.name, 'scenario', game.settlement?.innScenarioId);
} else {
  console.log('inn room', game.place.name, 'scenario', game.settlement?.innScenarioId, '(quiet house)');
}

const dungeon = Object.values(game.world.dungeons)[0];
assert.ok(dungeon, 'expected at least one dungeon');
{
  const rooms = dungeon!.roomIds.map((id) => game.world.places[id]!);
  const boss = dungeon!.bossNpcId ? game.world.npcs[dungeon!.bossNpcId] : undefined;
  const fangHere = rooms.some((r) =>
    r.itemUids.some((uid) => game.world.items[uid]?.defId === 'rat_fang'),
  );
  assert.ok(boss?.role === 'dungeon foe', 'dungeon boss missing');
  assert.ok(fangHere, 'rat_fang missing from dungeon');
  console.log(
    'dungeon',
    dungeon!.name,
    'theme',
    dungeon!.themeId,
    'layout',
    dungeon!.layoutId,
    'floors',
    [...new Set(rooms.map((r) => r.floor))],
    'branched',
    rooms.some((r) => Object.keys(r.exits).length > 2),
  );
}

const outskirts = Object.values(game.world.places).find(
  (p) => p.settlementId === game.settlement?.id && p.tags.includes('outskirts'),
);
assert.ok(outskirts, 'capital should have outskirts for travel');
game.player.placeId = outskirts!.id;
game.player.flags.pendingTravelSettlementId = game.settlement!.connectedSettlementIds[0]!;
game.player.travelFrom = game.settlement!.id;
let choiceOk = false;
for (let i = 0; i < 80 && !choiceOk; i++) {
  game.player.day = 20 + i;
  game.player.hour = (i * 3) % 24;
  game.player.skills.survival = 0;
  const ev = makeRoadEvent(game);
  if (ev && !('hp' in ev)) {
    game.startTravelEvent(ev);
    const choice = run(game, ev.choices[0]!.id);
    console.log('vignette', ev.id, '→', choice[0]);
    choiceOk = true;
  }
}
console.log('choiceOk', choiceOk);

game.addXp(500);
const saveVest = game.giveItemToPlayer('leather_vest');
run(game, 'equip leather vest');
run(game, 'save');
const midGold = game.player.gold;
const midLevel = game.player.level;
const midXp = game.player.xp;
const midWpn = game.player.equippedWeaponUid;
const midArm = game.player.equippedArmorUid;
run(game, 'load');
console.log('save/load gold', midGold, game.player.gold, 'skills', game.player.skills.might);
console.log('save/load race', game.player.race, 'story chapter', game.player.story.chapter);
assert.equal(game.player.level, midLevel);
assert.equal(game.player.xp, midXp);
assert.equal(game.player.equippedWeaponUid, midWpn);
assert.equal(game.player.equippedArmorUid, midArm);
assert.equal(game.player.equippedArmorUid, saveVest.uid);
console.log('save/load level', game.player.level, 'xp', game.player.xp);
console.log('save/load equip', game.equippedWeapon()?.defId, game.equippedArmor()?.defId);

// --- Chronicle chapter 1 on a fresh, deterministic world ---
const c = new GameState(42);
c.mode = 'title';
run(c, 'new 42');
run(c, 'Chronicler');
run(c, '1');
run(c, '1');
const anchors = c.world.storyAnchors;
const captainId = anchors['npc:crown_captain'];
const scribeId = anchors['npc:temple_scribe'];
const digId = anchors['place:dig_site'];
console.log('anchors', !!captainId, !!scribeId, !!digId, 'beat', c.player.story.beatIndex);

// Talk to crown captain (beat 1)
const captain = c.world.npcs[captainId!]!;
c.player.placeId = captain.placeId;
run(c, 'talk captain');
run(c, 'say chronicle');
console.log('after captain, beat', c.player.story.beatIndex, 'heard_dig', c.player.story.flags.heard_dig);

// Visit the dig (beat 2), take shard (beat 3)
c.player.placeId = digId!;
run(c, 'look');
console.log('at dig, beat', c.player.story.beatIndex);
run(c, 'take humming');
console.log('has shard', c.hasItemDef('oath_shard'), 'beat', c.player.story.beatIndex);

// Bring shard to scribe (beat 4 -> chapter 2)
const scribe = c.world.npcs[scribeId!]!;
c.player.placeId = scribe.placeId;
run(c, 'talk scribe');
const scribeSay = run(c, 'say chronicle');
console.log('after scribe, chapter', c.player.story.chapter, 'beat', c.player.story.beatIndex);
console.log('scribe narrative present', scribeSay.some((l) => /oath-iron/i.test(l)));

// --- Inn scenario pool invariants across many seeds ---
function itemDefIdsInSettlement(
  world: ReturnType<typeof generateWorld>,
  settlementId: string,
  excludePlaceIds: Set<string>,
): Set<string> {
  const found = new Set<string>();
  for (const place of Object.values(world.places)) {
    if (place.settlementId !== settlementId) continue;
    if (excludePlaceIds.has(place.id)) continue;
    for (const uid of [...place.itemUids, ...place.hiddenItemUids]) {
      const inst = world.items[uid];
      if (inst) found.add(inst.defId);
    }
    for (const chest of place.containers) {
      for (const uid of chest.itemUids) {
        const inst = world.items[uid];
        if (inst) found.add(inst.defId);
      }
    }
  }
  return found;
}

function lockAccessible(
  world: ReturnType<typeof generateWorld>,
  place: Place,
  keyDefId: string | undefined,
  pickDifficulty: number | undefined,
  defaultPick: number,
): boolean {
  if (!keyDefId) {
    return (pickDifficulty ?? defaultPick) <= 10;
  }
  // Key must exist somewhere in the same settlement outside this locked space
  // (and not only inside a container that needs this same key).
  const exclude = new Set<string>([place.id]);
  const defs = itemDefIdsInSettlement(world, place.settlementId!, exclude);
  if (defs.has(keyDefId)) return true;
  // Also allow key sitting on this place but outside locked containers (e.g. common-room hide).
  for (const uid of [...place.itemUids, ...place.hiddenItemUids]) {
    if (world.items[uid]?.defId === keyDefId) return true;
  }
  return (pickDifficulty ?? defaultPick) <= 10;
}

const seenScenarios = new Set<string>();
const seenTiers = new Set<string>();
const seenQuestTemplates = new Set<string>();
let hamletTravelOk = false;

for (let seed = 1; seed <= 25; seed++) {
  const world = generateWorld(seed);
  const capital = world.settlements[world.capitalSettlementId]!;
  assert.equal(capital.tier, 'city');
  assert.ok(capital.features.includes('outskirts'));

  for (const settlement of Object.values(world.settlements)) {
    seenTiers.add(settlement.tier);
    assert.ok(settlement.features.includes('inn'));
    assert.ok(settlement.features.includes('temple'));
    assert.ok(settlement.innScenarioId, `seed ${seed} ${settlement.name}: missing innScenarioId`);
    seenScenarios.add(settlement.innScenarioId!);

    if (settlement.tier === 'hamlet') {
      assert.ok(
        settlement.features.includes('residential'),
        `hamlet ${settlement.name} missing residential lane`,
      );
      assert.ok(!settlement.features.includes('charter'), `hamlet ${settlement.name} has charter`);
      assert.ok(!settlement.features.includes('dungeon'), `hamlet ${settlement.name} has dungeon`);
      assert.ok(settlement.parentSettlementId, `hamlet ${settlement.name} missing parent`);
      assert.ok(
        settlement.connectedSettlementIds.includes(settlement.parentSettlementId!),
        `hamlet ${settlement.name} not linked to parent`,
      );
      const square = world.places[settlement.squareId]!;
      assert.ok(square.tags.includes('road_access') || square.tags.includes('town_square'));
      const hamletInn = settlement.placeIds
        .map((id) => world.places[id]!)
        .find((p) => p.tags.includes('inn') && p.name.endsWith(' inn'));
      const hamletKeeper = hamletInn?.npcIds
        .map((id) => world.npcs[id]!)
        .find((n) => n.role === 'innkeeper');
      assert.ok(
        hamletKeeper?.dialogue.topics.some((t) => t.key === 'charter_notice'),
        `hamlet ${settlement.name}: innkeeper missing charter notice`,
      );
      assert.ok(
        hamletKeeper?.dialogue.topics.some((t) => t.key === 'ledger_notice'),
        `hamlet ${settlement.name}: innkeeper missing ledger notice`,
      );
      assert.ok(
        hamletKeeper?.dialogue.topics.some((t) => t.key === 'night_market_notice'),
        `hamlet ${settlement.name}: innkeeper missing Night Market notice`,
      );
      assert.ok(!settlement.features.includes('guild'), `hamlet ${settlement.name} has guild hall`);
      hamletTravelOk = true;
    } else {
      assert.ok(settlement.features.includes('outskirts'), `${settlement.tier} missing outskirts`);
      assert.ok(settlement.features.includes('charter'), `${settlement.tier} missing charter`);
      const hall = settlement.placeIds
        .map((id) => world.places[id]!)
        .find((p) => p.tags.includes('charter'));
      assert.ok(hall, `${settlement.name}: missing charter hall place`);
      const marshal = hall!.npcIds.map((id) => world.npcs[id]!).find((n) => n.role === 'marshal');
      assert.ok(marshal, `${settlement.name}: missing marshal`);
      assert.equal(marshal!.faction, 'roadwardens');

      assert.ok(settlement.features.includes('guild'), `${settlement.tier} missing guild hall`);
      const circleHall = settlement.placeIds
        .map((id) => world.places[id]!)
        .find((p) => p.tags.includes('guild'));
      assert.ok(circleHall, `${settlement.name}: missing guild hall place`);
      const factor = circleHall!.npcIds
        .map((id) => world.npcs[id]!)
        .find((n) => n.role === 'guild');
      assert.ok(factor, `${settlement.name}: missing Circle factor`);
      assert.equal(factor!.faction, 'merchants');
      assert.ok(
        factor!.dialogue.topics.some((t) => t.key === 'sign_circle'),
        `${settlement.name}: factor missing join topic`,
      );

      const outskirtsPlace = settlement.placeIds
        .map((id) => world.places[id]!)
        .find((p) => p.tags.includes('outskirts'));
      assert.ok(outskirtsPlace, `${settlement.name}: missing outskirts place`);
      const nmThief = outskirtsPlace!.npcIds
        .map((id) => world.npcs[id]!)
        .find((n) => n.role === 'thief');
      assert.ok(nmThief, `${settlement.name}: missing outskirts thief`);
      assert.equal(nmThief!.faction, 'thieves');
      assert.ok(
        nmThief!.dialogue.topics.some((t) => t.key === 'sign_runner'),
        `${settlement.name}: thief missing Night Market join topic`,
      );
      assert.ok(
        nmThief!.shop && nmThief!.shop.length > 0,
        `${settlement.name}: thief missing black-market shop`,
      );
    }

    const innPlaces = settlement.placeIds
      .map((id) => world.places[id]!)
      .filter((p) => p.tags.includes('inn') && p.name.endsWith(' inn'));
    assert.equal(innPlaces.length, 1);

    const inn = innPlaces[0]!;
    const keepers = inn.npcIds
      .map((id) => world.npcs[id]!)
      .filter((n) => n.role === 'innkeeper');
    assert.equal(keepers.length, 1);
    assert.ok(
      keepers[0]!.dialogue.topics.some((t) => t.key === 'rest'),
      `seed ${seed} ${settlement.name}: innkeeper missing rest topic`,
    );
    assert.equal(keepers[0]!.faction, 'hearth');
    assert.ok(
      keepers[0]!.dialogue.topics.some((t) => t.key === 'join_guest'),
      `seed ${seed} ${settlement.name}: innkeeper missing Hearth join topic`,
    );

    if (settlement.features.includes('residential')) {
      const residents = Object.values(world.npcs).filter(
        (n) =>
          n.role === 'resident' &&
          world.places[n.placeId]?.settlementId === settlement.id &&
          n.dialogue.topics.some((t) => t.key === 'join_guest'),
      );
      assert.ok(
        residents.length >= 1,
        `${settlement.name}: missing residential Hearth lodge contact`,
      );
      assert.equal(residents[0]!.faction, 'hearth');
    }

    const templePlaces = settlement.placeIds
      .map((id) => world.places[id]!)
      .filter((p) => p.tags.includes('temple') && p.name.endsWith(' temple'));
    assert.equal(templePlaces.length, 1);
    const priests = templePlaces[0]!.npcIds
      .map((id) => world.npcs[id]!)
      .filter((n) => n.role === 'priest' || n.role === 'temple scribe');
    assert.ok(priests.length >= 1, `${settlement.name}: missing priest`);
    assert.ok(
      priests.some((p) => p.dialogue.topics.some((t) => t.key === 'novice_vows')),
      `${settlement.name}: priest missing Novice vows`,
    );
    assert.ok(
      priests.some((p) => p.dialogue.topics.some((t) => t.key === 'heal')),
      `${settlement.name}: priest missing ungated heal`,
    );

    for (const placeId of settlement.placeIds) {
      const place = world.places[placeId]!;
      for (const [label, exit] of Object.entries(place.exits)) {
        if (!exit.locked) continue;
        assert.ok(
          lockAccessible(world, place, exit.keyDefId, exit.pickDifficulty, 13),
          `seed ${seed} ${settlement.name}: locked exit '${label}' inaccessible`,
        );
      }
      for (const chest of place.containers) {
        if (!chest.locked) continue;
        assert.ok(
          lockAccessible(world, place, chest.keyDefId, chest.pickDifficulty, 12),
          `seed ${seed} ${settlement.name}: locked '${chest.name}' inaccessible`,
        );
      }
    }
  }

  for (const q of Object.values(world.quests)) {
    const giverTown = world.settlements[q.settlementId]!;
    const template = QUEST_CATALOG.find((t) => t.title === q.title);
    if (template) seenQuestTemplates.add(template.id);
    for (const feature of template?.requires ?? []) {
      assert.ok(
        giverTown.features.includes(feature),
        `quest ${q.title} in ${giverTown.name} missing feature ${feature}`,
      );
    }
    // Neighbor/remote: talk targets in other towns should be 1–2 hops when deliverNpc differs in settlement
    if (q.deliverNpcId) {
      const deliverNpc = world.npcs[q.deliverNpcId]!;
      const destSid = world.places[deliverNpc.placeId]?.settlementId;
      if (destSid && destSid !== q.settlementId) {
        const at1 = settlementsAtHops(giverTown, world.settlements, 1).some((s) => s.id === destSid);
        const at2 = settlementsAtHops(giverTown, world.settlements, 2).some((s) => s.id === destSid);
        assert.ok(at1 || at2, `quest ${q.title} deliver target not within 2 hops`);
      }
    }
  }
}

assert.ok(hamletTravelOk, 'no hamlets generated across seeds');
assert.ok(seenTiers.has('hamlet') && seenTiers.has('town') && seenTiers.has('city'));
const expectedIds = INN_BLUEPRINTS.map((s) => s.id);
for (const id of expectedIds) {
  assert.ok(seenScenarios.has(id), `inn scenario '${id}' never appeared in 25 seeds`);
}
assert.ok(seenQuestTemplates.size >= 6, `expected broad quest coverage, got ${seenQuestTemplates.size}`);
console.log('tiers seen', [...seenTiers].sort().join(', '));
console.log('inn scenarios seen', [...seenScenarios].sort().join(', '));
console.log('quest templates seen', [...seenQuestTemplates].sort().join(', '));

// Hamlet travel from square
const hGame = new GameState(7);
hGame.mode = 'playing';
const hamlet = Object.values(hGame.world.settlements).find((s) => s.tier === 'hamlet')!;
assert.ok(hamlet?.parentSettlementId, 'expected a hamlet with parent');
hGame.player.placeId = hamlet.squareId;
const parentName = hGame.world.settlements[hamlet.parentSettlementId!]!.name;
const travelLines = run(hGame, `travel ${parentName}`);
assert.ok(
  travelLines.some((l) => /reach|arrive|road|Choices|blocks|Landmark|travel/i.test(l)),
  `hamlet square travel failed: ${travelLines.join(' | ')}`,
);
console.log('hamlet travel ok', hamlet.name, '→', parentName);

// --- Dungeon theme / layout coverage ---
const seenThemes = new Set<string>();
const seenLayouts = new Set<string>();
const mapPositions = new Set<string>();
for (let seed = 1; seed <= 25; seed++) {
  const world = generateWorld(seed);
  assert.ok(Object.keys(world.dungeons).length >= 3, `seed ${seed}: need ≥3 dungeons for wardens`);
  const capital = world.settlements[world.capitalSettlementId]!;
  assert.ok(
    Math.abs(capital.mapX - 0.5) < 0.001 && Math.abs(capital.mapY - 0.5) < 0.001,
    `seed ${seed}: capital not centred on map`,
  );
  for (const s of Object.values(world.settlements)) {
    assert.ok(
      s.mapX >= 0 && s.mapX <= 1 && s.mapY >= 0 && s.mapY <= 1,
      `seed ${seed} ${s.name}: map position out of range`,
    );
    mapPositions.add(`${seed}:${s.mapX.toFixed(3)},${s.mapY.toFixed(3)}`);
  }
  for (const d of Object.values(world.dungeons)) {
    assert.ok(d.themeId, `dungeon ${d.name} missing themeId`);
    assert.ok(d.layoutId, `dungeon ${d.name} missing layoutId`);
    seenThemes.add(d.themeId!);
    seenLayouts.add(d.layoutId!);
    const boss = d.bossNpcId ? world.npcs[d.bossNpcId] : undefined;
    assert.ok(boss?.role === 'dungeon foe', `${d.name}: missing boss`);
    const bossPlace = boss ? world.places[boss.placeId] : undefined;
    assert.ok(
      bossPlace?.itemUids.some((uid) => world.items[uid]?.defId === 'rat_fang'),
      `${d.name}: rat_fang not in boss room`,
    );
    // Lock accessibility within dungeon rooms (+ entrance)
    const dungeonPlaceIds = new Set([d.entrancePlaceId, ...d.roomIds]);
    for (const pid of dungeonPlaceIds) {
      const place = world.places[pid]!;
      for (const [label, exit] of Object.entries(place.exits)) {
        if (!exit.locked) continue;
        assert.ok(
          lockAccessible(world, place, exit.keyDefId, exit.pickDifficulty, 13),
          `seed ${seed} ${d.name}: locked exit '${label}' inaccessible`,
        );
      }
      for (const chest of place.containers) {
        if (!chest.locked) continue;
        assert.ok(
          lockAccessible(world, place, chest.keyDefId, chest.pickDifficulty, 12),
          `seed ${seed} ${d.name}: locked '${chest.name}' inaccessible`,
        );
      }
    }
  }
}
assert.ok(seenThemes.size >= 3, `expected ≥3 themes, got ${[...seenThemes]}`);
assert.ok(seenLayouts.size >= 3, `expected ≥3 layouts, got ${[...seenLayouts]}`);
console.log('dungeon themes', [...seenThemes].sort().join(', '));
console.log('dungeon layouts', [...seenLayouts].sort().join(', '));
console.log(
  'theme/layout catalog',
  DUNGEON_THEMES.length,
  'themes /',
  DUNGEON_LAYOUTS.length,
  'layouts',
);

// --- World map render ---
const mapLines = run(game, 'map');
const gridRows = mapLines.filter((l) => l.startsWith('|') && l.endsWith('|'));
assert.ok(gridRows.length >= 10, `world map grid too small: ${gridRows.length} rows`);
assert.ok(mapLines.some((l) => l.includes('@')), 'world map missing "you are here" marker');
assert.ok(
  gridRows.some((l) => /[-|/\\]/.test(l)),
  'world map has no roads drawn',
);
console.log('world map', gridRows.length, 'rows, positions', mapPositions.size);

// --- Content catalogs ---
const catalog = validateCatalogs();
assert.ok(catalog.ok, `catalog validation failed:\n${catalog.errors.join('\n')}`);
assert.ok(catalog.counts.monsters >= 30, 'monster catalog too small');
assert.ok(catalog.counts.vignettes >= 20, 'vignette catalog too small');
assert.ok(catalog.counts.items >= 65, 'item catalog too small');
assert.ok(catalog.counts.questTemplates >= 18, 'quest catalog too small');
assert.ok(catalog.counts.npcArchetypes >= 10, 'npc archetype catalog too small');
for (const seed of [1, 7, 42]) {
  const worldErrors = validateWorldContent(generateWorld(seed));
  assert.ok(!worldErrors.length, `seed ${seed} content errors:\n${worldErrors.join('\n')}`);
}
const distributionWorld = generateWorld(314);
const guildPrefixes = ['charter_', 'ledger_', 'sunburst_', 'night_', 'hearth_'];
const presentTemplateIds = new Set(
  Object.values(distributionWorld.quests)
    .map((quest) => QUEST_CATALOG.find((template) => template.title === quest.title)?.id)
    .filter((id): id is string => !!id),
);
for (const template of QUEST_CATALOG.filter((entry) =>
  guildPrefixes.some((prefix) => entry.id.startsWith(prefix)),
)) {
  assert.ok(presentTemplateIds.has(template.id), `distributed board missing ${template.id}`);
}
for (const settlement of Object.values(distributionWorld.settlements)) {
  for (const guild of ['roadwardens', 'merchants', 'temple', 'thieves', 'hearth']) {
    const jobs = Object.values(distributionWorld.quests).filter(
      (quest) => quest.settlementId === settlement.id && quest.guildId === guild,
    );
    assert.ok(jobs.length < 7, `${settlement.name} carries the whole ${guild} board`);
  }
}
for (const dungeon of Object.values(distributionWorld.dungeons)) {
  const lesserFoes = Object.values(distributionWorld.npcs).filter(
    (npc) =>
      npc.role === 'dungeon foe' &&
      npc.id !== dungeon.bossNpcId &&
      distributionWorld.places[npc.placeId]?.dungeonId === dungeon.id,
  );
  assert.ok(lesserFoes.length >= 1 && lesserFoes.length <= 3);
}
// Story anchors are seed-sensitive (the roost needs a host with outskirts), so
// sweep wider than the deep-validation seeds to catch layouts that strand it.
for (let seed = 1000; seed < 1040; seed++) {
  const swept = generateWorld(seed);
  for (const anchor of ['place:dragon_roost', 'npc:dragon', 'place:throne', 'npc:king']) {
    assert.ok(swept.storyAnchors[anchor], `seed ${seed} missing story anchor ${anchor}`);
  }
}
// Theme-aware dungeon combat should not always be undead.
const mineFoe = dungeonFoeEncounter('Ore Warden', 10, { themeId: 'mine' });
assert.equal(mineFoe.tag, 'bandit');
const cryptFoe = dungeonFoeEncounter('Bone Warden', 10, { themeId: 'crypt' });
assert.equal(cryptFoe.tag, 'undead');
console.log(
  'content catalogs',
  catalog.counts.items,
  'items /',
  catalog.counts.monsters,
  'monsters /',
  catalog.counts.vignettes,
  'vignettes /',
  catalog.counts.questTemplates,
  'quests /',
  catalog.counts.guilds,
  'guilds',
);

// --- Guild foundation ---
assert.equal(FACTION_IDS.length, 5);
for (const id of FACTION_IDS) {
  assert.ok(game.world.factions[id], `world missing faction ${id}`);
  assert.ok(game.player.factions[id] != null, `player missing standing ${id}`);
  assert.ok(game.player.guilds[id], `player missing guild progress ${id}`);
  assert.ok(GUILD_DEFS[id].name, `guild def missing name ${id}`);
}
assert.ok(
  run(game, 'factions').some((l) => /Roadwardens|Ledger Circle|Hearth League/.test(l)),
  'factions command missing renamed guilds',
);
const joinLines = game.joinGuild('roadwardens');
assert.ok(joinLines.some((l) => /join/i.test(l)));
assert.ok(game.guildProgress('roadwardens').joined);
assert.equal(game.guildProgress('roadwardens').rank, 1);
game.addRep('roadwardens', 20);
game.guildProgress('roadwardens').completedJobs = 5;
const promo = game.promoteGuild('roadwardens');
assert.ok(promo.some((l) => /raised|rank/i.test(l)), `promote failed: ${promo.join(' | ')}`);
assert.ok(game.guildProgress('roadwardens').rank >= 2);
// Topic gates: minFaction / minGuildRank
const gateNpc = Object.values(game.world.npcs).find((n) => n.faction === 'merchants')!;
gateNpc.dialogue.topics.push({
  key: 'guild_secret',
  label: 'Ask about Circle ledgers',
  response: '"Quiet."',
  minFaction: 10,
  minGuildRank: 2,
  gateFaction: 'merchants',
});
assert.ok(!game.visibleTopics(gateNpc).some((t) => t.key === 'guild_secret'));
game.joinGuild('merchants');
game.player.guilds.merchants.rank = 2;
game.player.factions.merchants = 10;
assert.ok(game.visibleTopics(gateNpc).some((t) => t.key === 'guild_secret'));
run(game, 'save');
const guildRankBefore = game.guildProgress('roadwardens').rank;
const guildJobsBefore = game.guildProgress('roadwardens').completedJobs;
run(game, 'load');
assert.equal(game.guildProgress('roadwardens').rank, guildRankBefore);
assert.equal(game.guildProgress('roadwardens').completedJobs, guildJobsBefore);
assert.ok(game.player.guilds.hearth, 'hearth guild progress survives load');
console.log(
  'guilds ok',
  FACTION_IDS.map((id) => GUILD_DEFS[id].name).join(', '),
);

// --- Roadwardens' Charter ---
const charterIds = [
  'charter_patrol',
  'charter_escort_notice',
  'charter_ruin_survey',
  'charter_fang_warrant',
  'charter_road_threat',
  'charter_warden_intel',
];
const seenCharter = charterIds.filter((id) => seenQuestTemplates.has(id));
assert.ok(
  seenCharter.length >= 3,
  `expected ≥3 Charter templates across seeds, got ${seenCharter.join(', ') || 'none'}`,
);
assert.ok(QUEST_CATALOG.filter((t) => t.id.startsWith('charter_')).length === 6);

let foundHall = false;
let foundMarshal = false;
for (let seed = 1; seed <= 10; seed++) {
  const world = generateWorld(seed);
  for (const s of Object.values(world.settlements)) {
    if (s.tier === 'hamlet') continue;
    if (s.features.includes('charter')) foundHall = true;
    const m = Object.values(world.npcs).find(
      (n) => n.role === 'marshal' && world.places[n.placeId]?.settlementId === s.id,
    );
    if (m) foundMarshal = true;
  }
}
assert.ok(foundHall && foundMarshal, 'charter hall + marshal missing across seeds');

const rw = new GameState(42);
rw.mode = 'playing';
const marshalNpc = Object.values(rw.world.npcs).find((n) => n.role === 'marshal')!;
assert.ok(marshalNpc, 'seed 42 missing marshal');
rw.player.placeId = marshalNpc.placeId;
rw.player.talkingToNpcId = marshalNpc.id;
assert.ok(
  rw.visibleTopics(marshalNpc).some((t) => t.key === 'swear_charter'),
  'join topic hidden before join',
);
const joinViaTalk = run(rw, 'say swear');
assert.ok(joinViaTalk.some((l) => /join/i.test(l)), `join via dialogue failed: ${joinViaTalk.join(' | ')}`);
assert.ok(rw.guildProgress('roadwardens').joined);
assert.ok(!rw.visibleTopics(marshalNpc).some((t) => t.key === 'swear_charter'));
assert.ok(rw.visibleTopics(marshalNpc).some((t) => t.key === 'charter_board'));

// Warden Warrant gated on story flag
rw.player.guilds.roadwardens.rank = 3;
rw.player.factions.roadwardens = 20;
const warrantBoardQuest = Object.values(rw.world.quests).find(
  (q) => q.gossipKey === 'charter_warden',
)!;
const warrantMarshal = rw.world.npcs[warrantBoardQuest.giverNpcId]!;
assert.ok(!rw.visibleTopics(warrantMarshal).some((t) => t.key === 'warden_warrant'));
rw.player.story.flags.knows_wardens = true;
assert.ok(rw.visibleTopics(warrantMarshal).some((t) => t.key === 'warden_warrant'));

// Rank 2 promotion grants field bandage
const promoFresh = new GameState(7);
promoFresh.mode = 'playing';
promoFresh.joinGuild('roadwardens');
promoFresh.player.factions.roadwardens = 10;
promoFresh.player.guilds.roadwardens.completedJobs = 2;
promoFresh.player.inventory = promoFresh.player.inventory.filter((i) => i.defId !== 'field_bandage');
const beforeBandages = promoFresh.player.inventory.filter((i) => i.defId === 'field_bandage').length;
const promo2 = promoFresh.promoteGuild('roadwardens');
assert.equal(promoFresh.guildProgress('roadwardens').rank, 2);
assert.ok(promo2.some((l) => /bandage/i.test(l)), `rank 2 bandage line missing: ${promo2.join(' | ')}`);
assert.equal(
  promoFresh.player.inventory.filter((i) => i.defId === 'field_bandage').length,
  beforeBandages + 1,
);

// Rank 4 consumable buyPrice perk
promoFresh.player.guilds.roadwardens.rank = 4;
promoFresh.player.factions.roadwardens = 15;
promoFresh.player.skills.guile = 5;
const baseConsumable = promoFresh.buyPrice(100, 'field_bandage');
const baseWeapon = promoFresh.buyPrice(100, 'rusty_sword');
assert.ok(baseConsumable < baseWeapon, 'Charter officer consumable perk should beat weapon pricing');
promoFresh.player.factions.roadwardens = 0;
assert.equal(promoFresh.buyPrice(100, 'field_bandage'), promoFresh.buyPrice(100, 'rusty_sword'));

// Road intel action
const intel = rw.charterRoadIntel();
assert.ok(/charted|ruin|None|none/i.test(intel), `road intel odd: ${intel}`);

run(rw, 'save');
const charterRank = rw.guildProgress('roadwardens').rank;
run(rw, 'load');
assert.equal(rw.guildProgress('roadwardens').rank, charterRank);
assert.ok(rw.player.story.flags.knows_wardens);

console.log('charter ok', seenCharter.join(', '));

// --- Ledger Circle ---
const ledgerIds = [
  'ledger_shortage',
  'ledger_contract_run',
  'ledger_caravan_recovery',
  'ledger_forged_seal',
  'ledger_debt_collect',
  'ledger_oath_books',
  'ledger_oath_expose',
];
const seenLedger = ledgerIds.filter((id) => seenQuestTemplates.has(id));
assert.ok(
  seenLedger.length >= 3,
  `expected ≥3 Ledger templates across seeds, got ${seenLedger.join(', ') || 'none'}`,
);
assert.equal(QUEST_CATALOG.filter((t) => t.id.startsWith('ledger_')).length, 7);
for (const id of ledgerIds) {
  const t = QUEST_CATALOG.find((q) => q.id === id)!;
  assert.ok(t.requires.includes('guild'), `${id} must require a guild hall`);
}

let foundCircleHall = false;
let foundFactor = false;
for (let seed = 1; seed <= 10; seed++) {
  const world = generateWorld(seed);
  for (const s of Object.values(world.settlements)) {
    if (s.tier === 'hamlet') continue;
    if (s.features.includes('guild')) foundCircleHall = true;
    const f = Object.values(world.npcs).find(
      (n) => n.role === 'guild' && world.places[n.placeId]?.settlementId === s.id,
    );
    if (f) foundFactor = true;
  }
}
assert.ok(foundCircleHall && foundFactor, 'Circle hall + factor missing across seeds');

const lc = new GameState(42);
lc.mode = 'playing';
const factorNpc = Object.values(lc.world.npcs).find((n) => n.role === 'guild')!;
assert.ok(factorNpc, 'seed 42 missing Circle factor');
lc.player.placeId = factorNpc.placeId;
lc.player.talkingToNpcId = factorNpc.id;
assert.ok(
  lc.visibleTopics(factorNpc).some((t) => t.key === 'sign_circle'),
  'Circle join topic hidden before join',
);
assert.ok(!lc.visibleTopics(factorNpc).some((t) => t.key === 'request_promotion'));
const signLines = run(lc, 'say sign');
assert.ok(signLines.some((l) => /join/i.test(l)), `Circle join failed: ${signLines.join(' | ')}`);
assert.ok(lc.guildProgress('merchants').joined);
assert.ok(!lc.visibleTopics(factorNpc).some((t) => t.key === 'sign_circle'));
assert.ok(lc.visibleTopics(factorNpc).some((t) => t.key === 'ledger_board'));
assert.ok(!lc.visibleTopics(factorNpc).some((t) => t.key === 'caravan_intel'));

// Oath topics gated on rank 3 + knows_truth
lc.player.guilds.merchants.rank = 3;
lc.player.factions.merchants = 20;
assert.ok(lc.visibleTopics(factorNpc).some((t) => t.key === 'caravan_intel'));
assert.ok(!lc.visibleTopics(factorNpc).some((t) => t.key === 'oath_crown'));
assert.ok(!lc.visibleTopics(factorNpc).some((t) => t.key === 'oath_expose'));
lc.player.story.flags.knows_truth = true;
const oathTopics = lc.visibleTopics(factorNpc);
assert.ok(oathTopics.some((t) => t.key === 'oath_crown'), 'crown contract topic hidden after flag');
assert.ok(oathTopics.some((t) => t.key === 'oath_expose'), 'oath expose topic hidden after flag');

const caravanIntel = lc.ledgerCaravanIntel();
assert.ok(/Caravan reports|end of the line/i.test(caravanIntel), `caravan intel odd: ${caravanIntel}`);

// Rank 2 promotion grants travel rations
const lcPromo = new GameState(7);
lcPromo.mode = 'playing';
lcPromo.joinGuild('merchants');
lcPromo.player.factions.merchants = 10;
lcPromo.player.guilds.merchants.completedJobs = 2;
lcPromo.player.inventory = lcPromo.player.inventory.filter((i) => i.defId !== 'travel_rations');
const promoCircle = lcPromo.promoteGuild('merchants');
assert.equal(lcPromo.guildProgress('merchants').rank, 2);
assert.ok(
  promoCircle.some((l) => /rations/i.test(l)),
  `rank 2 rations line missing: ${promoCircle.join(' | ')}`,
);
assert.equal(lcPromo.player.inventory.filter((i) => i.defId === 'travel_rations').length, 1);

// Circle Elder economy perk: buy cheaper, sell higher, tolls lighter
lcPromo.player.skills.guile = 3;
lcPromo.player.guilds.merchants.rank = 3;
lcPromo.player.factions.merchants = 15;
const plainBuy = lcPromo.buyPrice(100, 'rusty_sword');
const plainSell = lcPromo.sellPrice(100);
const plainToll = lcPromo.tollCost(8);
lcPromo.player.guilds.merchants.rank = 4;
assert.ok(lcPromo.buyPrice(100, 'rusty_sword') < plainBuy, 'Circle Elder buy perk inactive');
assert.ok(lcPromo.sellPrice(100) > plainSell, 'Circle Elder sell perk inactive');
assert.equal(plainToll, 8);
assert.equal(lcPromo.tollCost(8), 5);
lcPromo.player.factions.merchants = 0;
assert.equal(lcPromo.tollCost(8), 8);

run(lc, 'save');
const circleRank = lc.guildProgress('merchants').rank;
run(lc, 'load');
assert.equal(lc.guildProgress('merchants').rank, circleRank);
assert.ok(lc.player.story.flags.knows_truth);

console.log('ledger ok', seenLedger.join(', '));

// --- Sunburst Temple ---
const templeIds = [
  'sunburst_mercy',
  'sunburst_pilgrim_run',
  'sunburst_relic_watch',
  'sunburst_corrupted_shrine',
  'sunburst_archive_gloss',
  'sunburst_hierarchy',
  'sunburst_fugitive',
];
const seenTemple = templeIds.filter((id) => seenQuestTemplates.has(id));
assert.ok(
  seenTemple.length >= 3,
  `expected ≥3 Sunburst templates across seeds, got ${seenTemple.join(', ') || 'none'}`,
);
assert.equal(QUEST_CATALOG.filter((t) => t.id.startsWith('sunburst_')).length, 7);
for (const id of templeIds) {
  const t = QUEST_CATALOG.find((q) => q.id === id)!;
  assert.ok(t.requires.includes('temple'), `${id} must require a temple`);
}

const st = new GameState(42);
st.mode = 'playing';
const priestNpc = Object.values(st.world.npcs).find(
  (n) =>
    (n.role === 'priest' || n.role === 'temple scribe') &&
    n.dialogue.topics.some((t) => t.key === 'novice_vows'),
)!;
assert.ok(priestNpc, 'seed 42 missing Sunburst priest');
assert.ok(priestNpc.dialogue.topics.some((t) => t.key === 'heal'), 'heal must stay on priest');
st.player.placeId = priestNpc.placeId;
st.player.talkingToNpcId = priestNpc.id;
assert.ok(st.visibleTopics(priestNpc).some((t) => t.key === 'novice_vows'));
assert.ok(st.visibleTopics(priestNpc).some((t) => t.key === 'heal'));
const vowLines = run(st, 'say novice');
assert.ok(vowLines.some((l) => /join/i.test(l)), `Temple join failed: ${vowLines.join(' | ')}`);
assert.ok(st.guildProgress('temple').joined);
assert.ok(!st.visibleTopics(priestNpc).some((t) => t.key === 'novice_vows'));
assert.ok(st.visibleTopics(priestNpc).some((t) => t.key === 'temple_board'));
assert.ok(st.visibleTopics(priestNpc).some((t) => t.key === 'heal'), 'heal stays after join');

// Hierarchy/fugitive gated on rank 3 + knows_truth
st.player.guilds.temple.rank = 3;
st.player.factions.temple = 20;
assert.ok(st.visibleTopics(priestNpc).some((t) => t.key === 'shrine_lore'));
const templeTruthQuest = Object.values(st.world.quests).find(
  (q) => q.gossipKey === 'sunburst_hierarchy',
)!;
const truthPriest = st.world.npcs[templeTruthQuest.giverNpcId]!;
assert.ok(!st.visibleTopics(truthPriest).some((t) => t.key === 'temple_hierarchy'));
assert.ok(!st.visibleTopics(truthPriest).some((t) => t.key === 'temple_fugitive'));
st.player.story.flags.knows_truth = true;
assert.ok(st.visibleTopics(truthPriest).some((t) => t.key === 'temple_hierarchy'));
assert.ok(st.visibleTopics(truthPriest).some((t) => t.key === 'temple_fugitive'));

// scribe_read archive topic
const archiveQuest = Object.values(st.world.quests).find(
  (q) => q.gossipKey === 'sunburst_archive',
)!;
const archivePriest = st.world.npcs[archiveQuest.giverNpcId]!;
assert.ok(!st.visibleTopics(archivePriest).some((t) => t.key === 'oath_archives'));
st.player.story.flags.scribe_read = true;
assert.ok(st.visibleTopics(archivePriest).some((t) => t.key === 'oath_archives'));

const shrineIntel = st.templeShrineIntel();
assert.ok(/shrine|ruin|quiet|sunburst|yard|Outskirts|outskirts|theme/i.test(shrineIntel), `shrine intel odd: ${shrineIntel}`);

// Rank 2 grants healing draught
const stPromo = new GameState(7);
stPromo.mode = 'playing';
stPromo.joinGuild('temple');
stPromo.player.factions.temple = 10;
stPromo.player.guilds.temple.completedJobs = 2;
stPromo.player.inventory = stPromo.player.inventory.filter((i) => i.defId !== 'healing_draught');
const promoTemple = stPromo.promoteGuild('temple');
assert.equal(stPromo.guildProgress('temple').rank, 2);
assert.ok(
  promoTemple.some((l) => /draught|Acolyte/i.test(l)),
  `rank 2 draught line missing: ${promoTemple.join(' | ')}`,
);
assert.equal(stPromo.player.inventory.filter((i) => i.defId === 'healing_draught').length, 1);

// Sunwarden healCost
stPromo.player.guilds.temple.rank = 3;
stPromo.player.factions.temple = 15;
assert.equal(stPromo.healCost(20), 20);
stPromo.player.guilds.temple.rank = 4;
assert.equal(stPromo.healCost(20), 12);
stPromo.player.factions.temple = 0;
assert.equal(stPromo.healCost(20), 20);

// Hamlet can join Temple (temple is universal)
const hamletJoin = new GameState(7);
hamletJoin.mode = 'playing';
const templeHamlet = Object.values(hamletJoin.world.settlements).find((s) => s.tier === 'hamlet')!;
const hamPriest = Object.values(hamletJoin.world.npcs).find(
  (n) =>
    n.role === 'priest' &&
    hamletJoin.world.places[n.placeId]?.settlementId === templeHamlet.id &&
    n.dialogue.topics.some((t) => t.key === 'novice_vows'),
)!;
assert.ok(hamPriest, 'hamlet missing joinable priest');
hamletJoin.player.placeId = hamPriest.placeId;
hamletJoin.player.talkingToNpcId = hamPriest.id;
const hamVow = run(hamletJoin, 'say novice');
assert.ok(hamVow.some((l) => /join/i.test(l)), `hamlet Temple join failed: ${hamVow.join(' | ')}`);

run(st, 'save');
const templeRank = st.guildProgress('temple').rank;
run(st, 'load');
assert.equal(st.guildProgress('temple').rank, templeRank);
assert.ok(st.player.story.flags.knows_truth);

console.log('temple ok', seenTemple.join(', '));

// --- Night Market ---
const nightIds = [
  'night_purse',
  'night_contraband_run',
  'night_fence_goods',
  'night_forged_papers',
  'night_listen_post',
  'night_warden_maps',
  'night_cut_charter',
];
const seenNight = nightIds.filter((id) => seenQuestTemplates.has(id));
assert.ok(
  seenNight.length >= 3,
  `expected ≥3 Night Market templates across seeds, got ${seenNight.join(', ') || 'none'}`,
);
assert.equal(QUEST_CATALOG.filter((t) => t.id.startsWith('night_')).length, 7);
for (const id of nightIds) {
  const t = QUEST_CATALOG.find((q) => q.id === id)!;
  assert.ok(t.requires.includes('outskirts'), `${id} must require outskirts`);
  assert.equal(t.build.length, 1);
}

const nm = new GameState(42);
nm.mode = 'playing';
const thiefNpc = Object.values(nm.world.npcs).find(
  (n) => n.role === 'thief' && n.dialogue.topics.some((t) => t.key === 'sign_runner'),
)!;
assert.ok(thiefNpc, 'seed 42 missing Night Market thief');
assert.ok(thiefNpc.shop && thiefNpc.shop.length > 0, 'thief must carry a black-market shop');
nm.player.placeId = thiefNpc.placeId;
nm.player.talkingToNpcId = thiefNpc.id;
assert.ok(nm.visibleTopics(thiefNpc).some((t) => t.key === 'sign_runner'));
const runnerLines = run(nm, 'say runner');
assert.ok(runnerLines.some((l) => /join/i.test(l)), `Night Market join failed: ${runnerLines.join(' | ')}`);
assert.ok(nm.guildProgress('thieves').joined);
assert.ok(!nm.visibleTopics(thiefNpc).some((t) => t.key === 'sign_runner'));
assert.ok(nm.visibleTopics(thiefNpc).some((t) => t.key === 'market_board'));

// Street intel gated at rank 2
assert.ok(!nm.visibleTopics(thiefNpc).some((t) => t.key === 'market_intel'));
nm.player.guilds.thieves.rank = 2;
nm.player.factions.thieves = 10;
assert.ok(nm.visibleTopics(thiefNpc).some((t) => t.key === 'market_intel'));
const marketIntel = nm.nightMarketIntel();
assert.ok(/Market|market|dig|stalls|quiet|Charter|end of the road/i.test(marketIntel), `market intel odd: ${marketIntel}`);

// Warden-map choice gated on rank 3 + knows_wardens
nm.player.guilds.thieves.rank = 3;
nm.player.factions.thieves = 20;
assert.ok(!nm.visibleTopics(thiefNpc).some((t) => t.key === 'sell_warden_maps'));
assert.ok(!nm.visibleTopics(thiefNpc).some((t) => t.key === 'cut_charter_throats'));
nm.player.story.flags.knows_wardens = true;
assert.ok(nm.visibleTopics(thiefNpc).some((t) => t.key === 'sell_warden_maps'));
assert.ok(nm.visibleTopics(thiefNpc).some((t) => t.key === 'cut_charter_throats'));

// Dig-buyer report gated on heard_dig
assert.ok(!nm.visibleTopics(thiefNpc).some((t) => t.key === 'report_dig_buyers'));
nm.player.story.flags.heard_dig = true;
assert.ok(nm.visibleTopics(thiefNpc).some((t) => t.key === 'report_dig_buyers'));

// Rank 2 grants a hooked knife
const nmPromo = new GameState(7);
nmPromo.mode = 'playing';
nmPromo.joinGuild('thieves');
nmPromo.player.factions.thieves = 10;
nmPromo.player.guilds.thieves.completedJobs = 2;
nmPromo.player.inventory = nmPromo.player.inventory.filter((i) => i.defId !== 'hooked_knife');
const promoNight = nmPromo.promoteGuild('thieves');
assert.equal(nmPromo.guildProgress('thieves').rank, 2);
assert.ok(
  promoNight.some((l) => /knife|Fence/i.test(l)),
  `rank 2 knife line missing: ${promoNight.join(' | ')}`,
);
assert.equal(nmPromo.player.inventory.filter((i) => i.defId === 'hooked_knife').length, 1);

// Market Voice sellPrice perk beats baseline
const nmSell = new GameState(7);
nmSell.mode = 'playing';
nmSell.joinGuild('thieves');
nmSell.player.skills.guile = 2;
nmSell.player.guilds.thieves.rank = 3;
nmSell.player.factions.thieves = 15;
const baseSell = nmSell.sellPrice(100);
nmSell.player.guilds.thieves.rank = 4;
const perkSell = nmSell.sellPrice(100);
assert.ok(perkSell > baseSell, `Market Voice sell perk should beat baseline (${perkSell} vs ${baseSell})`);
nmSell.player.factions.thieves = 0;
assert.equal(nmSell.sellPrice(100), baseSell);

// Circle Elder +1 and Market Voice +2 stack
const nmStack = new GameState(7);
nmStack.mode = 'playing';
nmStack.player.skills.guile = 2;
nmStack.joinGuild('thieves');
nmStack.joinGuild('merchants');
nmStack.player.guilds.thieves.rank = 4;
nmStack.player.factions.thieves = 15;
const thievesOnly = nmStack.sellPrice(100);
nmStack.player.guilds.merchants.rank = 4;
nmStack.player.factions.merchants = 15;
assert.ok(nmStack.sellPrice(100) >= thievesOnly, 'Circle + Market sell perks should stack');

run(nm, 'save');
const nightRank = nm.guildProgress('thieves').rank;
run(nm, 'load');
assert.equal(nm.guildProgress('thieves').rank, nightRank);
assert.ok(nm.player.story.flags.knows_wardens);

console.log('night market ok', seenNight.join(', '));

// --- Hearth League ---
const hearthIds = [
  'hearth_missing_hand',
  'hearth_tool_run',
  'hearth_feast_supplies',
  'hearth_mutual_aid',
  'hearth_strike_talk',
  'hearth_open_doors',
  'hearth_keep_quiet',
];
const seenHearth = hearthIds.filter((id) => seenQuestTemplates.has(id));
assert.ok(
  seenHearth.length >= 3,
  `expected ≥3 Hearth templates across seeds, got ${seenHearth.join(', ') || 'none'}`,
);
assert.equal(QUEST_CATALOG.filter((t) => t.id.startsWith('hearth_')).length, 7);
for (const id of hearthIds) {
  const t = QUEST_CATALOG.find((q) => q.id === id)!;
  assert.ok(t.requires.includes('inn'), `${id} must require inn`);
}

const hl = new GameState(42);
hl.mode = 'playing';
const hearthKeeper = Object.values(hl.world.npcs).find(
  (n) => n.role === 'innkeeper' && n.dialogue.topics.some((t) => t.key === 'join_guest'),
)!;
assert.ok(hearthKeeper, 'seed 42 missing Hearth innkeeper');
assert.ok(hearthKeeper.dialogue.topics.some((t) => t.key === 'rest'), 'rest must stay on innkeeper');
hl.player.placeId = hearthKeeper.placeId;
hl.player.talkingToNpcId = hearthKeeper.id;
assert.ok(hl.visibleTopics(hearthKeeper).some((t) => t.key === 'join_guest'));
assert.ok(hl.visibleTopics(hearthKeeper).some((t) => t.key === 'rest'));
const guestLines = run(hl, 'say guest');
assert.ok(guestLines.some((l) => /join/i.test(l)), `Hearth join failed: ${guestLines.join(' | ')}`);
assert.ok(hl.guildProgress('hearth').joined);
assert.ok(!hl.visibleTopics(hearthKeeper).some((t) => t.key === 'join_guest'));
assert.ok(hl.visibleTopics(hearthKeeper).some((t) => t.key === 'hearth_board'));
assert.ok(hl.visibleTopics(hearthKeeper).some((t) => t.key === 'rest'), 'rest stays after join');

// Lodge gossip at rank 2
assert.ok(!hl.visibleTopics(hearthKeeper).some((t) => t.key === 'lodge_gossip'));
hl.player.guilds.hearth.rank = 2;
hl.player.factions.hearth = 10;
assert.ok(hl.visibleTopics(hearthKeeper).some((t) => t.key === 'lodge_gossip'));
const lodgeIntel = hl.hearthLodgeIntel();
assert.ok(/lodge|hearth|Quiet|quiet|market|lane|alone/i.test(lodgeIntel), `lodge intel odd: ${lodgeIntel}`);

// Quiet Sickness choice gated on rank 3 + heard_dig
hl.player.guilds.hearth.rank = 3;
hl.player.factions.hearth = 20;
assert.ok(!hl.visibleTopics(hearthKeeper).some((t) => t.key === 'shelter_the_sick'));
assert.ok(!hl.visibleTopics(hearthKeeper).some((t) => t.key === 'keep_lodge_quiet'));
hl.player.story.flags.heard_dig = true;
assert.ok(hl.visibleTopics(hearthKeeper).some((t) => t.key === 'shelter_the_sick'));
assert.ok(hl.visibleTopics(hearthKeeper).some((t) => t.key === 'keep_lodge_quiet'));
assert.ok(hl.visibleTopics(hearthKeeper).some((t) => t.key === 'speak_quiet_sickness'));

// Denouement gated on chronicle_complete
assert.ok(!hl.visibleTopics(hearthKeeper).some((t) => t.key === 'after_throne'));
hl.player.story.flags.chronicle_complete = true;
assert.ok(hl.visibleTopics(hearthKeeper).some((t) => t.key === 'after_throne'));

// Town/city residential lodge contact
const residentialLodge = Object.values(hl.world.npcs).find(
  (n) =>
    n.role === 'resident' &&
    n.dialogue.topics.some((t) => t.key === 'join_guest') &&
    !n.dialogue.topics.some((t) => t.key === 'rest'),
);
assert.ok(residentialLodge, 'seed 42 missing residential lodge contact');
assert.equal(residentialLodge!.faction, 'hearth');

// Rank 2 grants spiced wine
const hlPromo = new GameState(7);
hlPromo.mode = 'playing';
hlPromo.joinGuild('hearth');
hlPromo.player.factions.hearth = 10;
hlPromo.player.guilds.hearth.completedJobs = 2;
hlPromo.player.inventory = hlPromo.player.inventory.filter((i) => i.defId !== 'spiced_wine');
const promoHearth = hlPromo.promoteGuild('hearth');
assert.equal(hlPromo.guildProgress('hearth').rank, 2);
assert.ok(
  promoHearth.some((l) => /wine|Lodge Kin/i.test(l)),
  `rank 2 wine line missing: ${promoHearth.join(' | ')}`,
);
assert.equal(hlPromo.player.inventory.filter((i) => i.defId === 'spiced_wine').length, 1);

// Hearthward restCost
hlPromo.player.guilds.hearth.rank = 3;
hlPromo.player.factions.hearth = 15;
assert.equal(hlPromo.restCost(10), 10);
hlPromo.player.guilds.hearth.rank = 4;
assert.equal(hlPromo.restCost(10), 6);
hlPromo.player.factions.hearth = 0;
assert.equal(hlPromo.restCost(10), 10);

// Hamlet can join Hearth
const hearthHamlet = new GameState(7);
hearthHamlet.mode = 'playing';
const hlHamlet = Object.values(hearthHamlet.world.settlements).find((s) => s.tier === 'hamlet')!;
const hamKeeper = Object.values(hearthHamlet.world.npcs).find(
  (n) =>
    n.role === 'innkeeper' &&
    hearthHamlet.world.places[n.placeId]?.settlementId === hlHamlet.id &&
    n.dialogue.topics.some((t) => t.key === 'join_guest'),
)!;
assert.ok(hamKeeper, 'hamlet missing joinable Hearth innkeeper');
hearthHamlet.player.placeId = hamKeeper.placeId;
hearthHamlet.player.talkingToNpcId = hamKeeper.id;
const hamGuest = run(hearthHamlet, 'say guest');
assert.ok(hamGuest.some((l) => /join/i.test(l)), `hamlet Hearth join failed: ${hamGuest.join(' | ')}`);

run(hl, 'save');
const hearthRank = hl.guildProgress('hearth').rank;
run(hl, 'load');
assert.equal(hl.guildProgress('hearth').rank, hearthRank);
assert.ok(hl.player.story.flags.heard_dig);
assert.ok(hl.player.story.flags.chronicle_complete);

console.log('hearth ok', seenHearth.join(', '));

// --- Milestone B: Convergence and Climax ---
assert.deepEqual(
  CHRONICLE_BEATS.map((beat) => beat.id),
  [
    'c1_captain',
    'c1_dig',
    'c1_shard',
    'c1_scribe',
    'c2_scribe',
    'c2_warden1',
    'c3_scribe',
    'c3_warden2',
    'c4_warden3',
    'c4_forge',
    'c5_roost',
    'c5_dragon',
    'c6_throne',
    'c6_king',
    'c6_end',
  ],
);

const toolQuestCases = [
  ['charter_warden', 'charter_route'],
  ['ledger_crown', 'circle_papers'],
  ['sunburst_fugitive', 'temple_oath_lore'],
  ['night_cut_charter', 'night_infiltration'],
  ['hearth_shelter', 'hearth_shelter'],
] as const;
for (const [gossipKey, flag] of toolQuestCases) {
  const toolGame = new GameState(42);
  toolGame.mode = 'playing';
  const quest = Object.values(toolGame.world.quests).find((q) => q.gossipKey === gossipKey)!;
  assert.ok(quest, `missing tool quest ${gossipKey}`);
  assert.deepEqual(Object.keys(quest.completionFlags ?? {}), [flag]);
  quest.status = 'active';
  quest.stageIndex = quest.stages.length;
  const finishLines = advanceQuest(toolGame, quest.id);
  assert.equal(toolGame.player.story.flags[flag], true);
  assert.ok(finishLines.some((line) => /Chronicle preparation gained/i.test(line)));
}

const choiceGame = new GameState(42);
choiceGame.mode = 'playing';
choiceGame.joinGuild('merchants');
choiceGame.player.guilds.merchants.rank = 3;
const crownChoice = Object.values(choiceGame.world.quests).find(
  (q) => q.gossipKey === 'ledger_crown',
)!;
const oathChoice = Object.values(choiceGame.world.quests).find(
  (q) => q.gossipKey === 'ledger_oath',
)!;
assert.ok(crownChoice && oathChoice, 'missing Ledger dual choice');
assert.ok(offerQuest(choiceGame, crownChoice.id).some((line) => /Quest accepted/i.test(line)));
assert.equal(crownChoice.status, 'active');
assert.equal(oathChoice.status, 'failed');
assert.ok(
  offerQuest(choiceGame, oathChoice.id).some((line) => line.includes(crownChoice.title)),
  'closed choice should name the selected alternative',
);

const legacyChoiceGame = new GameState(42);
legacyChoiceGame.mode = 'playing';
const legacyCrown = Object.values(legacyChoiceGame.world.quests).find(
  (q) => q.gossipKey === 'ledger_crown',
)!;
const legacyOath = Object.values(legacyChoiceGame.world.quests).find(
  (q) => q.gossipKey === 'ledger_oath',
)!;
legacyCrown.status = 'active';
legacyCrown.stageIndex = legacyCrown.stages.length;
legacyOath.status = 'active';
advanceQuest(legacyChoiceGame, legacyCrown.id);
assert.equal(legacyOath.status, 'failed');
const routineQuest = Object.values(choiceGame.world.quests).find(
  (q) => !q.choiceGroup && !q.completionFlags,
)!;
assert.ok(routineQuest, 'missing routine quest');
assert.equal(routineQuest.choiceGroup, undefined);
assert.equal(routineQuest.completionFlags, undefined);

function throneGame(seed: number) {
  const throne = new GameState(seed);
  throne.mode = 'playing';
  throne.player.story.started = true;
  throne.player.story.beatIndex = CHRONICLE_BEATS.findIndex((beat) => beat.id === 'c6_king');
  throne.player.story.chapter = 6;
  throne.player.story.flags.has_runeblade = true;
  throne.player.story.flags.dragon_ally = true;
  throne.player.placeId = throne.world.storyAnchors['place:throne']!;
  return throne;
}

const topicGame = throneGame(42);
const topicKingId = topicGame.world.storyAnchors['npc:king']!;
const topicKing = topicGame.world.npcs[topicKingId]!;
assert.equal(topicGame.visibleTopics(topicKing).length, 0);
topicGame.player.story.flags.circle_papers = true;
topicGame.player.story.flags.temple_oath_lore = true;
topicGame.player.story.flags.night_infiltration = true;
topicGame.player.story.flags.charter_route = true;
topicGame.player.story.flags.hearth_shelter = true;
const visibleKingTopics = topicGame.visibleTopics(topicKing).map((topic) => topic.key);
assert.deepEqual(visibleKingTopics, [
  'crown_contract',
  'counter_oath',
  'hidden_chain',
  'warden_route',
  'shelter_network',
]);
assert.deepEqual(
  availableThroneApproaches(topicGame).map((entry) => entry.approach),
  ['lore', 'guile', 'survival'],
);

const blockedThrone = throneGame(52);
blockedThrone.player.story.flags.circle_papers = true;
delete blockedThrone.player.story.flags.has_runeblade;
const blockedKingId = blockedThrone.world.storyAnchors['npc:king']!;
resolveThroneApproach(blockedThrone, blockedKingId, 'lore');
assert.ok(blockedThrone.world.npcs[blockedKingId]);
assert.equal(blockedThrone.player.combat, null);
assert.equal(blockedThrone.player.story.flags.throne_approach, undefined);

const mightGame = throneGame(43);
const mightKingId = mightGame.world.storyAnchors['npc:king']!;
const mightLines = run(mightGame, 'attack king');
assert.ok(mightLines.some((line) => /wings/i.test(line)));
assert.equal(mightGame.player.story.flags.throne_approach, 'might');
assert.equal(mightGame.player.flags.combatNpcId, mightKingId);
assert.equal(mightGame.player.combat?.level, 30);
assert.equal(mightGame.player.combat?.tag, 'boss');
assert.equal(mightGame.player.combat?.hp, 188);
assert.equal(mightGame.player.combat?.damage, 18);

const loreSoft = throneGame(44);
loreSoft.player.story.flags.circle_papers = true;
loreSoft.player.skills.lore = 4;
resolveThroneApproach(loreSoft, loreSoft.world.storyAnchors['npc:king']!, 'lore');
assert.equal(loreSoft.player.story.flags.throne_approach, 'lore');
assert.equal(loreSoft.player.combat?.hp, 103);
assert.equal(loreSoft.player.combat?.damage, 16);

const loreDirect = throneGame(45);
loreDirect.player.story.flags.circle_papers = true;
loreDirect.player.skills.lore = 5;
const loreKingId = loreDirect.world.storyAnchors['npc:king']!;
loreDirect.player.talkingToNpcId = loreKingId;
const loreDirectLines = run(loreDirect, 'say crown_contract');
assert.ok(loreDirectLines.some((line) => /binding unravels/i.test(line)));
assert.ok(loreDirect.removedNpcIds.includes(loreKingId));
assert.equal(loreDirect.player.story.flags.throne_approach, 'lore');
assert.equal(loreDirect.player.story.flags.king_defeated, true);
assert.equal(loreDirect.player.story.flags.chronicle_complete, true);

const loreBoth = throneGame(46);
loreBoth.player.story.flags.circle_papers = true;
loreBoth.player.story.flags.temple_oath_lore = true;
loreBoth.player.skills.lore = 4;
const loreBothKingId = loreBoth.world.storyAnchors['npc:king']!;
resolveThroneApproach(loreBoth, loreBothKingId, 'lore');
assert.ok(loreBoth.removedNpcIds.includes(loreBothKingId));

const guileSoft = throneGame(47);
guileSoft.player.story.flags.night_infiltration = true;
guileSoft.player.skills.guile = 4;
resolveThroneApproach(guileSoft, guileSoft.world.storyAnchors['npc:king']!, 'guile');
assert.equal(guileSoft.player.combat?.hp, 85);
assert.equal(guileSoft.player.combat?.damage, 17);
const guileDirect = throneGame(48);
guileDirect.player.story.flags.night_infiltration = true;
guileDirect.player.skills.guile = 5;
const guileKingId = guileDirect.world.storyAnchors['npc:king']!;
resolveThroneApproach(guileDirect, guileKingId, 'guile');
assert.ok(guileDirect.removedNpcIds.includes(guileKingId));

const survivalSoft = throneGame(49);
survivalSoft.player.story.flags.charter_route = true;
survivalSoft.player.skills.survival = 4;
resolveThroneApproach(
  survivalSoft,
  survivalSoft.world.storyAnchors['npc:king']!,
  'survival',
);
assert.equal(survivalSoft.player.combat?.hp, 132);
assert.equal(survivalSoft.player.combat?.damage, 15);
const survivalDirect = throneGame(50);
survivalDirect.player.story.flags.charter_route = true;
survivalDirect.player.story.flags.hearth_shelter = true;
survivalDirect.player.skills.survival = 4;
const survivalKingId = survivalDirect.world.storyAnchors['npc:king']!;
resolveThroneApproach(survivalDirect, survivalKingId, 'survival');
assert.ok(survivalDirect.removedNpcIds.includes(survivalKingId));

const milestoneSave = throneGame(51);
for (const [, flag] of toolQuestCases) milestoneSave.player.story.flags[flag] = true;
milestoneSave.player.story.flags.throne_approach = 'guile';
milestoneSave.joinGuild('thieves');
milestoneSave.player.guilds.thieves.rank = 3;
const savedChoice = Object.values(milestoneSave.world.quests).find(
  (q) => q.gossipKey === 'night_cut_charter',
)!;
const savedSibling = Object.values(milestoneSave.world.quests).find(
  (q) => q.gossipKey === 'night_warden_maps',
)!;
savedChoice.status = 'completed';
savedSibling.status = 'failed';
run(milestoneSave, 'save');
run(milestoneSave, 'load');
assert.equal(milestoneSave.toSave().version, 10);
for (const [, flag] of toolQuestCases) assert.equal(milestoneSave.player.story.flags[flag], true);
assert.equal(milestoneSave.player.story.flags.throne_approach, 'guile');
assert.equal(milestoneSave.world.quests[savedChoice.id]?.status, 'completed');
assert.equal(milestoneSave.world.quests[savedSibling.id]?.status, 'failed');
assert.equal(milestoneSave.guildProgress('thieves').rank, 3);

console.log('convergence climax ok');

// --- Milestone C: Aftermath and Stakes ---

// Soft death costs gold, a day, and standing; it never strips story progress.
const deathGame = new GameState(42);
deathGame.mode = 'playing';
deathGame.player.gold = 200;
deathGame.player.story.flags.has_runeblade = true;
deathGame.player.story.flags.charter_route = true;
const deathTown = deathGame.settlement!;
const deathDay = deathGame.player.day;
const deathLocal = (deathTown.factionPresence[0] as FactionId | undefined) ?? 'merchants';
const deathLocalRep = deathGame.player.factions[deathLocal] ?? 0;
const deathTempleRep = deathGame.player.factions.temple ?? 0;
deathGame.startEncounter({
  name: 'road bandit',
  description: 'A bandit steps out.',
  hp: 999,
  damage: 999,
  gold: 0,
  fleeChance: 0,
  level: 30,
  xp: 0,
  tag: 'bandit',
});
const deathLines = run(deathGame, 'strike');
assert.ok(deathLines.some((l) => /Darkness takes you/.test(l)));
assert.equal(deathGame.player.gold, 170);
assert.equal(deathGame.player.day, deathDay + 1);
assert.ok((deathGame.player.factions[deathLocal] ?? 0) < deathLocalRep);
assert.ok((deathGame.player.factions.temple ?? 0) < deathTempleRep);
assert.equal(deathGame.player.story.flags.has_runeblade, true);
assert.equal(deathGame.player.story.flags.charter_route, true);
assert.equal(deathGame.player.combat, null);

// Warden Warrant deadline is relative to acceptance and hardens later wardens when missed.
const warrantGame = new GameState(42);
warrantGame.mode = 'playing';
warrantGame.joinGuild('roadwardens');
warrantGame.player.guilds.roadwardens.rank = 3;
warrantGame.player.factions.roadwardens = 20;
warrantGame.player.story.flags.knows_wardens = true;
const warrantQuest = Object.values(warrantGame.world.quests).find(
  (q) => q.gossipKey === 'charter_warden',
)!;
assert.equal(warrantQuest.deadlineDaysFromAccept, 6);
assert.equal(warrantQuest.deadlineDay, undefined);
const acceptLines = offerQuest(warrantGame, warrantQuest.id);
assert.ok(acceptLines.some((l) => /Deadline: day/.test(l)));
assert.equal(warrantQuest.deadlineDay, warrantGame.player.day + 6);
const lateLines = warrantGame.advanceHours(24 * 8);
assert.ok(lateLines.some((l) => /Quest failed \(deadline\)/.test(l)));
assert.ok(lateLines.some((l) => /warrant window closed/i.test(l)));
assert.equal(warrantQuest.status, 'failed');
assert.equal(warrantGame.player.story.flags.warden_warrant_late, true);
assert.equal(warrantGame.player.story.flags.charter_route, undefined);

function wardenEncounter(seed: number, late: boolean, role: string) {
  const g = new GameState(seed);
  g.mode = 'playing';
  if (late) g.player.story.flags.warden_warrant_late = true;
  const warden = Object.values(g.world.npcs).find((n) => n.storyRole === role)!;
  g.player.placeId = warden.placeId;
  run(g, `attack ${warden.name}`);
  return g.player.combat!;
}
for (const role of ['rune_warden_2', 'rune_warden_3']) {
  const baseline = wardenEncounter(42, false, role);
  const hardened = wardenEncounter(42, true, role);
  assert.ok(hardened.hp > baseline.hp, `${role} should be tougher after a late warrant`);
  assert.equal(hardened.damage, baseline.damage + 1);
}
const wardenOneBase = wardenEncounter(42, false, 'rune_warden_1');
const wardenOneLate = wardenEncounter(42, true, 'rune_warden_1');
assert.equal(wardenOneLate.hp, wardenOneBase.hp);

// Empty-throne denouement: seat appears, four choices, one settles the realm.
function aftermathGame(seed: number) {
  const g = new GameState(seed);
  g.mode = 'playing';
  g.player.story.started = true;
  g.player.story.beatIndex = CHRONICLE_BEATS.findIndex((beat) => beat.id === 'c6_king');
  g.player.story.chapter = 6;
  g.player.story.flags.has_runeblade = true;
  g.player.story.flags.dragon_ally = true;
  g.player.story.flags.night_infiltration = true;
  g.player.skills.guile = 5;
  g.player.placeId = g.world.storyAnchors['place:throne']!;
  g.player.talkingToNpcId = g.world.storyAnchors['npc:king']!;
  run(g, 'say hidden_chain');
  return g;
}

const aftermath = aftermathGame(42);
assert.equal(aftermath.player.story.flags.king_defeated, true);
assert.equal(aftermath.player.story.flags.chronicle_complete, true);
const seat = Object.values(aftermath.world.npcs).find((n) => n.storyRole === 'empty_throne')!;
assert.ok(seat, 'empty throne seat should stand up after the king falls');
assert.ok(aftermath.place.npcIds.includes(seat.id));
assert.deepEqual(
  aftermath.visibleTopics(seat).map((t) => t.key),
  ['leave_empty', 'name_steward', 'hearth_council', 'circle_interim'],
);
assert.ok(aftermath.describePlace().some((l) => /seat is cold and unclaimed/i.test(l)));

aftermath.player.talkingToNpcId = seat.id;
const councilLines = run(aftermath, 'say hearth_council');
assert.equal(aftermath.player.story.flags.succession_choice, 'hearth_council');
assert.ok(councilLines.some((l) => /council keeps no throne room hours/i.test(l)));
assert.deepEqual(
  aftermath.visibleTopics(seat).map((t) => t.key),
  ['remember'],
);
const capitalAfter = aftermath.world.settlements[aftermath.world.capitalSettlementId]!;
assert.ok(capitalAfter.gossip.some((g) => /Hearth council sits/i.test(g)));
assert.ok(
  String(aftermath.player.story.flags.chronicle_gossip).includes('Hearth council'),
);
assert.ok(aftermath.describePlace().some((l) => /Hearth council seated/i.test(l)));
assert.ok(run(aftermath, 'say remember').some((l) => /cut from below/i.test(l)));
assert.ok(
  applySuccessionChoice(aftermath, 'empty').some((l) => /already settled/i.test(l)),
);
assert.equal(aftermath.player.story.flags.succession_choice, 'hearth_council');

// Journal surfaces the pending decision, then the settled one.
const journalGame = aftermathGame(43);
assert.ok(
  chronicleStatusLines(journalGame).some((l) => /settle who holds Iliath/i.test(l)),
);
const journalSeat = Object.values(journalGame.world.npcs).find(
  (n) => n.storyRole === 'empty_throne',
)!;
journalGame.player.talkingToNpcId = journalSeat.id;
run(journalGame, 'say leave_empty');
assert.ok(chronicleStatusLines(journalGame).some((l) => /throne left empty/i.test(l)));

// Aftermath atmosphere replaces stage-4 crown hunger.
assert.equal(crisisStage({ has_runeblade: true }), 4);
assert.equal(crisisStage({ has_runeblade: true, king_defeated: true }), 5);
assert.equal(crisisStage({ chronicle_complete: true }), 5);
assert.equal(roadThreatNudge(5), 0);
assert.equal(crisisDangerStage(5), 0);
assert.equal(crisisDangerStage(3), 3);
const aftermathTown = aftermath.world.settlements[aftermath.world.capitalSettlementId]!;
const crownPlaceLine = placeCrisisLine(4, aftermathTown);
const aftermathPlaceLine = placeCrisisLine(5, aftermathTown, 'hearth_council');
assert.ok(aftermathPlaceLine && aftermathPlaceLine !== crownPlaceLine);
assert.ok(/Lodge council/i.test(aftermathPlaceLine!));
assert.ok(/loud again/i.test(placeCrisisLine(5, aftermathTown)!));
assert.ok(/King of Chains is done/i.test(rumorCrisisLine(5)!));
assert.ok(/lodges hold council/i.test(rumorCrisisLine(5, 'hearth_council')!));
const thronePlaceId = aftermath.player.placeId;
aftermath.player.placeId = aftermathTown.squareId;
assert.ok(aftermath.describePlace().some((l) => l.startsWith('Aftermath:')));
assert.ok(!aftermath.describePlace().some((l) => l.startsWith('Crisis:')));
aftermath.player.placeId = thronePlaceId;

// Every guild hub carries an after-throne acknowledgement.
const epilogueHubs = [
  { role: 'marshal', guild: 'roadwardens' },
  { role: 'guild', guild: 'merchants' },
  { role: 'priest', guild: 'temple' },
  { role: 'thief', guild: 'thieves' },
  { role: 'innkeeper', guild: 'hearth' },
] as const;
for (const { role, guild } of epilogueHubs) {
  const epi = new GameState(42);
  epi.mode = 'playing';
  const hub = Object.values(epi.world.npcs).find(
    (n) => n.role === role && n.dialogue.topics.some((t) => t.key === 'after_throne'),
  )!;
  assert.ok(hub, `${guild} hub missing after_throne topic`);
  epi.joinGuild(guild);
  epi.player.placeId = hub.placeId;
  assert.ok(!epi.visibleTopics(hub).some((t) => t.key === 'after_throne'));
  epi.player.story.flags.chronicle_complete = true;
  assert.ok(
    epi.visibleTopics(hub).some((t) => t.key === 'after_throne'),
    `${guild} after_throne hidden after chronicle_complete`,
  );
}

// Save/load v10 keeps aftermath state and rebuilds the seat.
run(aftermath, 'save');
run(aftermath, 'load');
assert.equal(aftermath.toSave().version, 10);
assert.equal(aftermath.player.story.flags.succession_choice, 'hearth_council');
assert.equal(aftermath.player.story.flags.throne_approach, 'guile');
assert.equal(aftermath.player.story.flags.king_defeated, true);
const reloadedSeat = Object.values(aftermath.world.npcs).find(
  (n) => n.storyRole === 'empty_throne',
)!;
assert.ok(reloadedSeat, 'seat should be rebuilt on load');
assert.deepEqual(
  aftermath.visibleTopics(reloadedSeat).map((t) => t.key),
  ['remember'],
);
run(warrantGame, 'save');
run(warrantGame, 'load');
assert.equal(warrantGame.player.story.flags.warden_warrant_late, true);

console.log('aftermath stakes ok');
console.log('SMOKE OK');
