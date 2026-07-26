import { generateWorld } from '../gen/worldGen';
import { createRng } from '../gen/rng';
import { newStoryState } from '../story/chronicle';
import {
  SUCCESSION_CHOICES,
  ensureEmptyThroneSeat,
  kingIsGone,
  successionChoice,
} from '../story/succession';
import { RACES } from '../world/races';
import { defaultMorale, intentPrompt, rollIntent } from './combatKit';
import { crisisStage, placeCrisisLine } from './crisisAtmosphere';
import {
  FACTION_IDS,
  GUILD_DEFS,
  canPromote,
  defaultFactionStanding,
  defaultGuildProgress,
  emptyGuildProgress,
  rankName,
} from './guilds';
import { LEVEL_CAP, SKILL_CAP, levelUpGains, xpToNext } from './progression';
import type {
  Encounter,
  Exit,
  FactionId,
  ItemInstance,
  Npc,
  Player,
  PlaceSaveSlice,
  Quest,
  RaceId,
  SaveData,
  Settlement,
  SkillId,
  TravelEvent,
  WeatherId,
  World,
} from '../world/types';

export const CLASS_NAMES = ['Wanderer', 'Sellsword', 'Scholar', 'Scout', 'Mendicant'] as const;
export type ClassName = (typeof CLASS_NAMES)[number];

export interface ChargenState {
  step: 'name' | 'race' | 'class';
  seed?: number;
  name?: string;
  race?: RaceId;
}

const CLASS_SKILLS: Record<(typeof CLASS_NAMES)[number], Record<SkillId, number>> = {
  Wanderer: { might: 3, guile: 3, lore: 3, survival: 4 },
  Sellsword: { might: 5, guile: 2, lore: 1, survival: 3 },
  Scholar: { might: 1, guile: 2, lore: 5, survival: 2 },
  Scout: { might: 2, guile: 4, lore: 2, survival: 5 },
  Mendicant: { might: 2, guile: 3, lore: 4, survival: 3 },
};

export type CommandResult = {
  lines: string[];
  clearScreen?: boolean;
};

export class GameState {
  world: World;
  player: Player;
  mode: 'title' | 'playing' = 'title';
  removedNpcIds: string[] = [];
  chargen: ChargenState | null = null;

  constructor(seed?: number) {
    const s = seed ?? (Math.floor(Math.random() * 0xffffffff) >>> 0);
    this.world = generateWorld(s);
    this.player = this.createPlayer(this.world);
  }

  static fromSave(data: SaveData): GameState {
    const g = new GameState(data.seed);
    g.player = data.player;
    if (!g.player.skills) {
      g.player.skills = { might: 3, guile: 3, lore: 3, survival: 3 };
    }
    if (!g.player.weather) g.player.weather = 'clear';
    if (!('travelEvent' in g.player) || g.player.travelEvent === undefined) {
      g.player.travelEvent = null;
    }
    if (!Array.isArray(g.player.visitedPlaceIds)) {
      g.player.visitedPlaceIds = g.player.placeId ? [g.player.placeId] : [];
    }
    if (!g.player.race) g.player.race = 'ashborn';
    if (!g.player.story) g.player.story = newStoryState();
    if (!g.player.level) g.player.level = 1;
    if (g.player.xp == null) g.player.xp = 0;
    if (g.player.equippedWeaponUid === undefined) g.player.equippedWeaponUid = null;
    if (g.player.equippedArmorUid === undefined) g.player.equippedArmorUid = null;
    g.normalizeGuildState();
    // Combat is ephemeral; never resume mid-fight from a save.
    g.player.combat = null;
    delete g.player.flags.combatNpcId;
    g.world.quests = data.quests;
    g.world.items = data.items;
    g.sanitizeEquipment();
    g.removedNpcIds = [...(data.removedNpcIds ?? [])];

    for (const [placeId, slice] of Object.entries(data.places ?? {})) {
      const place = g.world.places[placeId];
      if (!place) continue;
      place.itemUids = slice.itemUids;
      place.hiddenItemUids = slice.hiddenItemUids ?? [];
      place.searched = slice.searched;
      place.exits = slice.exits;
      place.containers = slice.containers ?? [];
      place.trap = slice.trap;
    }

    for (const [npcId, stock] of Object.entries(data.shopStock ?? {})) {
      const npc = g.world.npcs[npcId];
      if (npc) npc.shop = stock;
    }

    for (const id of data.dungeonsCleared) {
      if (g.world.dungeons[id]) g.world.dungeons[id]!.cleared = true;
    }
    for (const npcId of g.removedNpcIds) {
      const npc = g.world.npcs[npcId];
      if (npc) {
        const place = g.world.places[npc.placeId];
        if (place) place.npcIds = place.npcIds.filter((id) => id !== npcId);
        delete g.world.npcs[npcId];
      }
    }
    ensureEmptyThroneSeat(g);
    g.mode = 'playing';
    return g;
  }

  toSave(): SaveData {
    const places: Record<string, PlaceSaveSlice> = {};
    for (const [id, p] of Object.entries(this.world.places)) {
      places[id] = {
        itemUids: [...p.itemUids],
        hiddenItemUids: [...p.hiddenItemUids],
        searched: p.searched,
        exits: structuredClone(p.exits),
        containers: structuredClone(p.containers),
        trap: p.trap ? structuredClone(p.trap) : undefined,
      };
    }
    const shopStock: SaveData['shopStock'] = {};
    for (const [id, npc] of Object.entries(this.world.npcs)) {
      if (npc.shop) shopStock[id] = structuredClone(npc.shop);
    }
    return {
      version: 10,
      seed: this.world.seed,
      player: structuredClone(this.player),
      quests: structuredClone(this.world.quests),
      places,
      items: structuredClone(this.world.items),
      dungeonsCleared: Object.values(this.world.dungeons)
        .filter((d) => d.cleared)
        .map((d) => d.id),
      removedNpcIds: [...this.removedNpcIds],
      shopStock,
    };
  }

  private createPlayer(world: World): Player {
    const rng = createRng(world.seed ^ 0xabc123);
    const className = rng.pick([...CLASS_NAMES]);
    const race = rng.pick(Object.keys(RACES) as RaceId[]);
    return {
      name: rng.pick(RACES[race].firstNames),
      className,
      race,
      level: 1,
      xp: 0,
      hp: 30,
      maxHp: 30,
      gold: 50,
      inventory: (() => {
        const sword: ItemInstance = { uid: `start_sword_${world.seed}`, defId: 'rusty_sword' };
        const rations: ItemInstance = { uid: `start_rations_${world.seed}`, defId: 'travel_rations' };
        world.items[sword.uid] = sword;
        world.items[rations.uid] = rations;
        return [sword, rations];
      })(),
      equippedWeaponUid: `start_sword_${world.seed}`,
      equippedArmorUid: null,
      placeId: world.startingPlaceId,
      hour: 8,
      day: 1,
      weather: 'clear',
      skills: { ...CLASS_SKILLS[className] },
      factions: defaultFactionStanding(),
      guilds: defaultGuildProgress(),
      flags: {},
      talkingToNpcId: null,
      combat: null,
      travelEvent: null,
      travelFrom: null,
      visitedPlaceIds: [world.startingPlaceId],
      story: newStoryState(),
    };
  }

  applySkillLean(): void {
    const lean = RACES[this.player.race]?.skillLean ?? {};
    for (const [k, v] of Object.entries(lean)) {
      const skill = k as SkillId;
      this.player.skills[skill] = (this.player.skills[skill] ?? 0) + (v ?? 0);
    }
  }

  configureCharacter(name: string, race: RaceId, className: string): void {
    this.player.name = name || this.player.name;
    this.player.race = race;
    if ((CLASS_NAMES as readonly string[]).includes(className)) {
      this.player.className = className;
      this.player.skills = { ...CLASS_SKILLS[className as ClassName] };
    }
    this.applySkillLean();
  }

  markVisited(placeId?: string): void {
    const id = placeId ?? this.player.placeId;
    if (!id) return;
    if (!this.player.visitedPlaceIds) this.player.visitedPlaceIds = [];
    if (!this.player.visitedPlaceIds.includes(id)) {
      this.player.visitedPlaceIds.push(id);
    }
  }

  get place() {
    return this.world.places[this.player.placeId]!;
  }

  get settlement() {
    const sid = this.place.settlementId;
    return sid ? this.world.settlements[sid]! : null;
  }

  skill(id: SkillId): number {
    return this.player.skills[id] ?? 0;
  }

  skillCheck(id: SkillId, difficulty: number): boolean {
    const roll = Math.floor(Math.random() * 10) + 1 + this.skill(id);
    return roll >= difficulty;
  }

  /** Rank 4 + standing >= 15 soft economy perk for a guild. */
  guildEconomyPerk(guildId: FactionId): boolean {
    const progress = this.guildProgress(guildId);
    return progress.joined && progress.rank >= 4 && this.guildStanding(guildId) >= 15;
  }

  buyPrice(base: number, defId?: string): number {
    let guile = this.skill('guile');
    if (defId) {
      const def = this.itemDef(defId);
      if (def?.kind === 'consumable' && this.guildEconomyPerk('roadwardens')) {
        guile += 1;
      }
    }
    if (this.guildEconomyPerk('merchants')) guile += 1;
    const mod = 1 - guile * 0.02;
    return Math.max(1, Math.round(base * mod));
  }

  sellPrice(base: number): number {
    let guile = this.skill('guile');
    if (this.guildEconomyPerk('merchants')) guile += 1;
    if (this.guildEconomyPerk('thieves')) guile += 2;
    const mod = 0.4 + guile * 0.03;
    return Math.max(1, Math.round(base * Math.min(0.85, mod)));
  }

  /** Circle Elder papers shave road tolls. */
  tollCost(base: number): number {
    if (!this.guildEconomyPerk('merchants')) return base;
    return Math.max(1, base - 3);
  }

  /** Sunwarden sanctuary: flat heal discount while Temple standing stays warm. */
  healCost(base: number): number {
    if (!this.guildEconomyPerk('temple')) return base;
    return Math.max(1, base - 8);
  }

  /** Hearthward hospitality: flat rest discount while Hearth standing stays warm. */
  restCost(base: number): number {
    if (!this.guildEconomyPerk('hearth')) return base;
    return Math.max(1, base - 4);
  }

  itemDef(defId: string) {
    return this.world.itemDefs[defId];
  }

  resolveItem(inst: ItemInstance) {
    return this.itemDef(inst.defId);
  }

  equippedWeapon(): ItemInstance | null {
    const uid = this.player.equippedWeaponUid;
    if (!uid) return null;
    return this.player.inventory.find((i) => i.uid === uid) ?? null;
  }

  equippedArmor(): ItemInstance | null {
    const uid = this.player.equippedArmorUid;
    if (!uid) return null;
    return this.player.inventory.find((i) => i.uid === uid) ?? null;
  }

  /** Clear equipment slots that no longer point at carried items. */
  sanitizeEquipment(): void {
    if (
      this.player.equippedWeaponUid &&
      !this.player.inventory.some((i) => i.uid === this.player.equippedWeaponUid)
    ) {
      this.player.equippedWeaponUid = null;
    }
    if (
      this.player.equippedArmorUid &&
      !this.player.inventory.some((i) => i.uid === this.player.equippedArmorUid)
    ) {
      this.player.equippedArmorUid = null;
    }
  }

  clearEquipmentUid(uid: string): void {
    if (this.player.equippedWeaponUid === uid) this.player.equippedWeaponUid = null;
    if (this.player.equippedArmorUid === uid) this.player.equippedArmorUid = null;
  }

  equipItem(uid: string): { ok: true; slot: 'weapon' | 'armor'; previousUid: string | null } | { ok: false; reason: string } {
    const inst = this.player.inventory.find((i) => i.uid === uid);
    if (!inst) return { ok: false, reason: 'You are not carrying that.' };
    const def = this.resolveItem(inst);
    if (!def || (def.kind !== 'weapon' && def.kind !== 'armor')) {
      return { ok: false, reason: 'You can only equip weapons or armor.' };
    }
    if (def.kind === 'weapon') {
      const previousUid = this.player.equippedWeaponUid;
      this.player.equippedWeaponUid = uid;
      return { ok: true, slot: 'weapon', previousUid };
    }
    const previousUid = this.player.equippedArmorUid;
    this.player.equippedArmorUid = uid;
    return { ok: true, slot: 'armor', previousUid };
  }

  unequipSlot(slot: 'weapon' | 'armor'): ItemInstance | null {
    if (slot === 'weapon') {
      const inst = this.equippedWeapon();
      this.player.equippedWeaponUid = null;
      return inst;
    }
    const inst = this.equippedArmor();
    this.player.equippedArmorUid = null;
    return inst;
  }

  weaponDamage(): number {
    const equipped = this.equippedWeapon();
    const base = equipped ? this.resolveItem(equipped)?.damage ?? 2 : 2;
    return base + Math.floor(this.skill('might') / 2);
  }

  armorValue(): number {
    const equipped = this.equippedArmor();
    return equipped ? this.resolveItem(equipped)?.armor ?? 0 : 0;
  }

  advanceHours(h: number): string[] {
    const lines: string[] = [];
    this.player.hour += h;
    while (this.player.hour >= 24) {
      this.player.hour -= 24;
      this.player.day += 1;
      lines.push(`A new day dawns. (Day ${this.player.day})`);
      lines.push(...this.checkQuestDeadlines());
    }
    return lines;
  }

  checkQuestDeadlines(): string[] {
    const lines: string[] = [];
    for (const q of Object.values(this.world.quests)) {
      if (q.status === 'active' && q.deadlineDay != null && this.player.day > q.deadlineDay) {
        q.status = 'failed';
        lines.push(`Quest failed (deadline): ${q.title}.`);
        if (q.deadlineFailFlags) {
          for (const [flag, value] of Object.entries(q.deadlineFailFlags)) {
            this.player.story.flags[flag] = value;
          }
          if (q.deadlineFailFlags.warden_warrant_late) {
            lines.push('The warrant window closed; the roads harden behind it.');
          }
        }
        this.refreshSettlementGossip(q.settlementId);
      }
    }
    return lines;
  }

  refreshSettlementGossip(settlementId: string): void {
    const s = this.world.settlements[settlementId];
    if (!s) return;
    const lines: string[] = [];
    for (const q of Object.values(this.world.quests)) {
      if (q.settlementId !== settlementId || !q.gossipLines) continue;
      if (q.status === 'active') {
        const idx = Math.min(q.stageIndex, q.gossipLines.length - 1);
        if (idx >= 0 && q.gossipLines[idx]) lines.push(q.gossipLines[idx]!);
      } else if (q.status === 'failed' && q.gossipKey) {
        lines.push(`Word is the matter of "${q.title}" came to nothing.`);
      } else if (q.status === 'completed' && q.gossipKey) {
        lines.push(`Folk still thank whoever settled "${q.title}."`);
      }
    }
    const storyGossip = this.player.story?.flags?.['chronicle_gossip'];
    if (
      typeof storyGossip === 'string' &&
      storyGossip &&
      s.id === this.world.capitalSettlementId
    ) {
      lines.unshift(storyGossip);
    }
    for (const base of s.baseGossip ?? []) {
      if (!lines.includes(base)) lines.push(base);
    }
    s.gossip = lines;
  }

  timeOfDay(): string {
    const h = this.player.hour;
    if (h < 5) return 'deep night';
    if (h < 8) return 'dawn';
    if (h < 12) return 'morning';
    if (h < 17) return 'afternoon';
    if (h < 20) return 'evening';
    return 'night';
  }

  describePlace(): string[] {
    const p = this.place;
    const lines: string[] = [];
    lines.push(`— ${p.name} —`);
    lines.push(`It is ${this.timeOfDay()} on day ${this.player.day}. Weather: ${this.player.weather}.`);
    lines.push(p.description);
    if (p.storyTag === 'throne' && kingIsGone(this)) {
      const chosen = successionChoice(this.player.story.flags);
      lines.push(
        chosen
          ? `The seat stays cold. Iliath has settled on ${SUCCESSION_CHOICES[chosen].summary}.`
          : 'The seat is cold and unclaimed, and the hall is waiting to be told what it is now.',
      );
    }
    if (p.floor) lines.push(`(Dungeon floor ${p.floor})`);

    const exitLabels = Object.entries(p.exits).map(([label, ex]) =>
      ex.locked ? `${label} (locked)` : label,
    );
    if (exitLabels.length) {
      lines.push(`You can go: ${exitLabels.join(', ')}.`);
    }

    const people = p.npcIds.map((id) => this.world.npcs[id]).filter(Boolean);
    if (people.length) {
      lines.push(`Here: ${people.map((n) => `${n!.name} (${n!.role})`).join('; ')}.`);
    }

    const ground = p.itemUids
      .map((uid) => this.world.items[uid])
      .filter(Boolean)
      .map((i) => this.resolveItem(i!)?.name ?? i!.defId);
    if (ground.length) {
      lines.push(`You notice: ${ground.join(', ')}.`);
    }

    if (p.containers.length) {
      lines.push(
        `Containers: ${p.containers.map((c) => (c.locked && !c.opened ? `${c.name} (locked)` : c.name)).join(', ')}.`,
      );
    }

    if (p.trap && !p.trap.sprung) {
      if (this.skill('lore') >= 3 || this.skill('guile') >= 4) {
        lines.push(`Something about the floor looks wrong — a trap, perhaps.`);
      }
    }

    // Rotate through the pool by day so deeper gossip lines actually surface.
    let shownGossip: string | undefined;
    if (this.settlement?.gossip.length) {
      const pool = this.settlement.gossip;
      shownGossip = pool[Math.abs(this.player.day) % pool.length];
      lines.push(`Gossip: ${shownGossip}`);
    }

    if (this.settlement?.id === this.world.capitalSettlementId) {
      const cg = this.player.story?.flags?.['chronicle_gossip'];
      if (typeof cg === 'string' && cg && cg !== shownGossip) {
        lines.push(`Word in the capital: ${cg}`);
      }
    }

    if (this.settlement) {
      const stage = crisisStage(this.player.story.flags);
      const crisis = placeCrisisLine(
        stage,
        this.settlement,
        successionChoice(this.player.story.flags),
      );
      if (crisis) lines.push(`${stage === 5 ? 'Aftermath' : 'Crisis'}: ${crisis}`);
    }

    if (this.settlement) {
      const roadHere =
        p.tags.includes('outskirts') ||
        p.tags.includes('road_access') ||
        (this.settlement.tier === 'hamlet' && p.id === this.settlement.squareId);
      if (roadHere) {
        const roads = this.settlement.connectedSettlementIds
          .map((id) => this.world.settlements[id]?.name)
          .filter(Boolean);
        if (roads.length) {
          lines.push(`Roads lead toward: ${roads.join(', ')}. (travel <town>)`);
        }
      }
    }

    if (!p.searched && (p.hiddenItemUids.length || p.containers.some((c) => !c.opened))) {
      lines.push(`(You could search this place.)`);
    }

    return lines;
  }

  findExitEntry(query: string): { label: string; exit: Exit } | null {
    const q = query.toLowerCase().trim();
    const exits = this.place.exits;
    if (exits[q]) return { label: q, exit: exits[q]! };
    const keys = Object.keys(exits);
    const partial = keys.find((k) => k.includes(q) || q.includes(k));
    if (partial) return { label: partial, exit: exits[partial]! };
    for (const [label, exit] of Object.entries(exits)) {
      const dest = this.world.places[exit.placeId];
      if (dest && dest.name.toLowerCase().includes(q)) return { label, exit };
      if (label.replace(/\s+/g, '') === q.replace(/\s+/g, '')) return { label, exit };
    }
    return null;
  }

  /** @deprecated use findExitEntry — returns placeId if unlocked path found */
  findExit(query: string): string | null {
    const found = this.findExitEntry(query);
    if (!found) return null;
    if (found.exit.locked) return null;
    return found.exit.placeId;
  }

  findNpc(query: string): Npc | null {
    const q = query.toLowerCase().trim();
    const here = this.place.npcIds.map((id) => this.world.npcs[id]).filter(Boolean) as Npc[];
    return (
      here.find((n) => n.name.toLowerCase() === q) ||
      here.find((n) => n.name.toLowerCase().includes(q) || n.role.toLowerCase().includes(q)) ||
      null
    );
  }

  findShopkeeper(): Npc | null {
    const here = this.place.npcIds.map((id) => this.world.npcs[id]).filter(Boolean) as Npc[];
    return here.find((n) => n.shop && n.shop.length > 0) ?? null;
  }

  findGroundItem(query: string): ItemInstance | null {
    const q = query.toLowerCase().trim();
    for (const uid of this.place.itemUids) {
      const inst = this.world.items[uid];
      if (!inst) continue;
      const def = this.resolveItem(inst);
      if (def && (def.name.toLowerCase() === q || def.name.toLowerCase().includes(q) || def.id.includes(q))) {
        return inst;
      }
    }
    return null;
  }

  findInventoryItem(query: string): ItemInstance | null {
    const q = query.toLowerCase().trim();
    for (const inst of this.player.inventory) {
      const def = this.resolveItem(inst);
      if (def && (def.name.toLowerCase() === q || def.name.toLowerCase().includes(q) || def.id.includes(q))) {
        return inst;
      }
    }
    return null;
  }

  hasItemDef(defId: string): boolean {
    return this.player.inventory.some((i) => i.defId === defId);
  }

  removeItemDef(defId: string): boolean {
    const idx = this.player.inventory.findIndex((i) => i.defId === defId);
    if (idx < 0) return false;
    const [removed] = this.player.inventory.splice(idx, 1);
    if (removed) {
      this.clearEquipmentUid(removed.uid);
      delete this.world.items[removed.uid];
    }
    return true;
  }

  normalizeGuildState(): void {
    const standing = defaultFactionStanding();
    for (const id of FACTION_IDS) {
      standing[id] = this.player.factions?.[id] ?? 0;
    }
    this.player.factions = standing;

    const guilds = defaultGuildProgress();
    for (const id of FACTION_IDS) {
      const prev = this.player.guilds?.[id];
      guilds[id] = prev
        ? {
            joined: !!prev.joined,
            rank: Math.max(0, Math.min(4, prev.rank ?? 0)),
            completedJobs: Math.max(0, prev.completedJobs ?? 0),
          }
        : emptyGuildProgress();
    }
    this.player.guilds = guilds;
  }

  guildProgress(guildId: FactionId) {
    this.normalizeGuildState();
    return this.player.guilds[guildId];
  }

  guildStanding(guildId: FactionId): number {
    return this.player.factions[guildId] ?? 0;
  }

  joinGuild(guildId: FactionId): string[] {
    this.normalizeGuildState();
    const def = GUILD_DEFS[guildId];
    const progress = this.player.guilds[guildId];
    if (progress.joined) {
      return [`You are already of the ${def.name} (${rankName(guildId, progress.rank)}).`];
    }
    progress.joined = true;
    if (progress.rank < 1) progress.rank = 1;
    return [
      `You join the ${def.name}.`,
      `Rank: ${rankName(guildId, progress.rank)}.`,
    ];
  }

  recordGuildJob(guildId: FactionId): string[] {
    this.normalizeGuildState();
    const progress = this.player.guilds[guildId];
    if (!progress.joined) return [];
    progress.completedJobs += 1;
    const def = GUILD_DEFS[guildId];
    return [
      `${def.name} job recorded (${progress.completedJobs} completed).`,
    ];
  }

  promoteGuild(guildId: FactionId): string[] {
    this.normalizeGuildState();
    const def = GUILD_DEFS[guildId];
    const progress = this.player.guilds[guildId];
    const check = canPromote(guildId, progress, this.guildStanding(guildId));
    if (!check.ok) return [`${def.name}: ${check.reason}`];
    progress.rank = check.nextRank;
    const lines = [
      `You are raised in the ${def.name}.`,
      `New rank: ${rankName(guildId, progress.rank)}.`,
    ];
    if (guildId === 'roadwardens' && check.nextRank === 2) {
      const hasBandage = this.player.inventory.some((i) => i.defId === 'field_bandage');
      if (!hasBandage) {
        const inst = this.giveItemToPlayer('field_bandage');
        const name = this.itemDef(inst.defId)?.name ?? 'field bandage';
        lines.push(`The marshal presses a ${name} into your hand. "For the roads."`);
      }
    }
    if (guildId === 'roadwardens' && check.nextRank === 4) {
      lines.push(
        'Charter Officer privilege: inns and general stores treat your haggling a shade kinder on consumables while Charter standing stays warm.',
      );
    }
    if (guildId === 'merchants' && check.nextRank === 2) {
      const hasRations = this.player.inventory.some((i) => i.defId === 'travel_rations');
      if (!hasRations) {
        const inst = this.giveItemToPlayer('travel_rations');
        const name = this.itemDef(inst.defId)?.name ?? 'travel rations';
        lines.push(`The factor slides you ${name} off the books. "Factors travel. Eat."`);
      }
    }
    if (guildId === 'merchants' && check.nextRank === 4) {
      lines.push(
        'Circle Elder privilege: Circle paper improves every price you name — buying, selling, and tolls — while Circle standing stays warm.',
      );
    }
    if (guildId === 'temple' && check.nextRank === 2) {
      const hasDraught = this.player.inventory.some((i) => i.defId === 'healing_draught');
      if (!hasDraught) {
        const inst = this.giveItemToPlayer('healing_draught');
        const name = this.itemDef(inst.defId)?.name ?? 'healing draught';
        lines.push(`The priest presses a ${name} into your palm. "Acolytes carry light for the road."`);
      }
    }
    if (guildId === 'temple' && check.nextRank === 4) {
      lines.push(
        'Sunwarden privilege: sanctuary offerings for healing ease while Temple standing stays warm. Healing remains open to all — you simply pay less.',
      );
    }
    if (guildId === 'thieves' && check.nextRank === 2) {
      const hasKnife = this.player.inventory.some((i) => i.defId === 'hooked_knife');
      if (!hasKnife) {
        const inst = this.giveItemToPlayer('hooked_knife');
        const name = this.itemDef(inst.defId)?.name ?? 'hooked knife';
        lines.push(`The fence slips you a ${name}, handle-first. "A Fence keeps an edge. Quietly."`);
      }
    }
    if (guildId === 'thieves' && check.nextRank === 4) {
      lines.push(
        'Market Voice privilege: fences read your goods generously — you sell for more while Night Market standing stays warm.',
      );
    }
    if (guildId === 'hearth' && check.nextRank === 2) {
      const hasWine = this.player.inventory.some((i) => i.defId === 'spiced_wine');
      if (!hasWine) {
        const inst = this.giveItemToPlayer('spiced_wine');
        const name = this.itemDef(inst.defId)?.name ?? 'spiced wine';
        lines.push(`The lodge presses a skin of ${name} into your hands. "Lodge Kin share the table."`);
      }
    }
    if (guildId === 'hearth' && check.nextRank === 4) {
      lines.push(
        'Hearthward privilege: beds and stew cost the League less while Hearth standing stays warm. Rest remains open to all — you simply pay less.',
      );
    }
    return lines;
  }

  applyReputationEffects(
    effects: { faction: FactionId; delta: number }[],
  ): string[] {
    return effects.map((e) => this.addRep(e.faction, e.delta));
  }

  addRep(faction: FactionId, delta: number): string {
    this.normalizeGuildState();
    this.player.factions[faction] = (this.player.factions[faction] ?? 0) + delta;
    const name = this.world.factions[faction]?.name ?? GUILD_DEFS[faction].name;
    const sign = delta >= 0 ? '+' : '';
    return `Reputation with ${name}: ${sign}${delta} (now ${this.player.factions[faction]}).`;
  }

  addSkill(skill: SkillId, delta: number): string {
    const before = this.player.skills[skill] ?? 0;
    this.player.skills[skill] = Math.min(SKILL_CAP, before + delta);
    const gained = this.player.skills[skill] - before;
    return gained > 0
      ? `${skill} +${gained} (now ${this.player.skills[skill]}).`
      : `${skill} is already at its maximum (${SKILL_CAP}).`;
  }

  addXp(amount: number): string[] {
    if (amount <= 0 || this.player.level >= LEVEL_CAP) return [];
    const lines = [`You gain ${amount} XP.`];
    this.player.xp += amount;
    while (this.player.level < LEVEL_CAP) {
      const needed = xpToNext(this.player.level);
      if (this.player.xp < needed) break;
      this.player.xp -= needed;
      this.player.level += 1;
      const className = (CLASS_NAMES as readonly string[]).includes(this.player.className)
        ? (this.player.className as ClassName)
        : 'Wanderer';
      const gains = levelUpGains(this.player.level, className);
      this.player.maxHp += gains.maxHp;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + gains.maxHp);
      const before = this.player.skills[gains.skill] ?? 0;
      this.player.skills[gains.skill] = Math.min(SKILL_CAP, before + 1);
      const skillText =
        this.player.skills[gains.skill] > before
          ? ` ${gains.skill} ${this.player.skills[gains.skill]}.`
          : '';
      lines.push(
        `Level ${this.player.level}! +${gains.maxHp} max HP.${skillText}`,
      );
    }
    if (this.player.level >= LEVEL_CAP) this.player.xp = 0;
    return lines;
  }

  activeQuests(): Quest[] {
    return Object.values(this.world.quests).filter((q) => q.status === 'active');
  }

  giveItemToPlayer(defId: string): ItemInstance {
    const inst: ItemInstance = {
      uid: `loot_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
      defId,
    };
    this.world.items[inst.uid] = inst;
    this.player.inventory.push(inst);
    return inst;
  }

  startEncounter(enc: Encounter): void {
    const rng = createRng(
      (this.world.seed + this.player.day * 17 + this.player.hour * 3 + enc.hp) >>> 0,
    );
    enc.maxHp = enc.maxHp ?? enc.hp;
    enc.morale = enc.morale ?? defaultMorale(enc.tag);
    enc.playerGuard = false;
    enc.playerOffBalance = false;
    const intent = rollIntent(enc.tag, rng);
    enc.intent = intent;
    enc.intentText = intentPrompt(enc.name, intent);
    this.player.combat = enc;
    this.player.talkingToNpcId = null;
    this.player.travelEvent = null;
  }

  clearCombat(): void {
    this.player.combat = null;
  }

  startTravelEvent(ev: TravelEvent): void {
    this.player.travelEvent = ev;
    this.player.talkingToNpcId = null;
  }

  clearTravelEvent(): void {
    this.player.travelEvent = null;
  }

  removeNpc(npcId: string): void {
    const npc = this.world.npcs[npcId];
    if (!npc) return;
    const place = this.world.places[npc.placeId];
    if (place) place.npcIds = place.npcIds.filter((id) => id !== npcId);
    delete this.world.npcs[npcId];
    if (!this.removedNpcIds.includes(npcId)) this.removedNpcIds.push(npcId);
  }

  rollWeather(): WeatherId {
    const rng = createRng((this.world.seed + this.player.day * 17 + this.player.hour) >>> 0);
    return rng.pick(['clear', 'rain', 'fog', 'heat'] as WeatherId[]);
  }

  visibleTopics(npc: Npc) {
    this.normalizeGuildState();
    return npc.dialogue.topics.filter((t) => {
      if (t.minLore != null && this.skill('lore') < t.minLore) return false;
      if (t.requireStoryFlag && !this.player.story.flags[t.requireStoryFlag]) return false;
      if (t.action?.type === 'join_guild') {
        if (this.player.guilds[t.action.guildId]?.joined) return false;
      }
      if (t.action?.type === 'promote_guild') {
        if (!this.player.guilds[t.action.guildId]?.joined) return false;
      }
      const gate = t.gateFaction ?? npc.faction;
      if (t.minFaction != null) {
        if (!gate) return false;
        if ((this.player.factions[gate] ?? 0) < t.minFaction) return false;
      }
      if (t.minGuildRank != null) {
        if (!gate) return false;
        const progress = this.player.guilds[gate];
        if (!progress?.joined || progress.rank < t.minGuildRank) return false;
      }
      return true;
    });
  }

  charterRoadIntel(): string {
    const settlement = this.settlement;
    if (!settlement) return `"No settlement map for this patch of dirt."`;
    const entranceId = settlement.dungeonEntranceIds[0];
    const dungeon = Object.values(this.world.dungeons).find(
      (d) => d.settlementId === settlement.id || d.entrancePlaceId === entranceId,
    );
    if (!dungeon) {
      return `"Nearest charted ruin for ${settlement.name}: none on the board. Keep the roads watched anyway."`;
    }
    const theme = dungeon.themeId ?? 'ruin';
    const threat = settlement.threat;
    const warden = this.localWardenIntel(settlement.id, 'charter');
    return [
      `"Nearest charted site: ${dungeon.name}. Theme mark: ${theme}. Threat band around ${threat}. Warrant first — don't dig sealed rooms alone."`,
      warden,
    ].filter(Boolean).join('\n');
  }

  ledgerCaravanIntel(): string {
    const settlement = this.settlement;
    if (!settlement) return `"No trade route runs through nowhere."`;
    const neighbors = settlement.connectedSettlementIds
      .map((id) => this.world.settlements[id])
      .filter((s): s is Settlement => !!s);
    if (!neighbors.length) {
      return `"${settlement.name} sits at the end of the line. No caravan reports worth ink."`;
    }
    const lines = neighbors.map((n) => {
      const marks: string[] = [];
      if (n.features.includes('market')) marks.push('open market');
      if (n.features.includes('guild')) marks.push('Circle hall');
      if (n.features.includes('dungeon')) marks.push('ruin traffic');
      const detail = marks.length ? marks.join(', ') : 'thin trade';
      return `  - ${n.name} (${n.tier}, threat ${n.threat}): ${detail}`;
    });
    const warden = this.localWardenIntel(settlement.id, 'ledger');
    return [`"Caravan reports out of ${settlement.name}:"`, ...lines, warden].filter(Boolean).join('\n');
  }

  templeShrineIntel(): string {
    const settlement = this.settlement;
    if (!settlement) return `"No shrine stands on empty ground."`;
    const entranceId = settlement.dungeonEntranceIds[0];
    const dungeon = Object.values(this.world.dungeons).find(
      (d) => d.settlementId === settlement.id || d.entrancePlaceId === entranceId,
    );
    if (dungeon) {
      const theme = dungeon.themeId ?? 'ruin';
      const warden = this.localWardenIntel(settlement.id, 'temple');
      return [
        `"Near ${settlement.name}: ${dungeon.name} (theme ${theme}, threat ${settlement.threat}). Watch for quiet sickness if diggers have been through. Mercy first — sealed rooms last."`,
        warden,
      ].filter(Boolean).join('\n');
    }
    const places = settlement.placeIds.map((id) => this.world.places[id]!).filter(Boolean);
    if (places.some((p) => p.tags.includes('graveyard'))) {
      return `"${settlement.name} keeps a graveyard shrine. Ash and old vows gather there — walk gently, and do not dig without warrant."`;
    }
    if (places.some((p) => p.tags.includes('outskirts'))) {
      return `"${settlement.name}'s outskirts hold roadside sunbursts. No charted ruin on the board — still, quiet sickness travels roads as easily as pilgrims."`;
    }
    return `"${settlement.name} is a quiet shrine only. No ruin, no yard — just the light and whoever needs it."`;
  }

  nightMarketIntel(): string {
    const settlement = this.settlement;
    if (!settlement) return `"Can't move goods through a place that isn't on any map."`;
    const neighbors = settlement.connectedSettlementIds
      .map((id) => this.world.settlements[id])
      .filter((s): s is Settlement => !!s);
    const lines: string[] = [];
    if (!neighbors.length) {
      lines.push(`"${settlement.name} sits at the end of the road. Few ears out here, fewer buyers."`);
    } else {
      lines.push(`"What the Market hears around ${settlement.name}:"`);
      for (const n of neighbors) {
        const marks: string[] = [];
        if (n.features.includes('market')) marks.push('open stalls to work');
        if (n.features.includes('charter')) marks.push('Charter warrants — walk soft');
        if (n.features.includes('dungeon')) marks.push('dig traffic');
        const detail = marks.length ? marks.join(', ') : 'quiet, little worth lifting';
        lines.push(`  - ${n.name} (${n.tier}): ${detail}`);
      }
    }
    if (settlement.features.includes('dungeon')) {
      lines.push(`"And close to home — someone's paying sealed coin for whatever the digs here cough up. No ledger, no names."`);
    }
    const warden = this.localWardenIntel(settlement.id, 'market');
    if (warden) lines.push(warden);
    return lines.join('\n');
  }

  hearthLodgeIntel(): string {
    const settlement = this.settlement;
    if (!settlement) return `"No lodge keeps a fire on empty ground."`;
    const neighbors = settlement.connectedSettlementIds
      .map((id) => this.world.settlements[id])
      .filter((s): s is Settlement => !!s);
    const lines: string[] = [];
    if (!neighbors.length) {
      lines.push(`"${settlement.name} sits alone. The League still feeds whoever walks in."`);
    } else {
      lines.push(`"What the lodge hears around ${settlement.name}:"`);
      for (const n of neighbors) {
        const marks: string[] = [];
        if (n.features.includes('market')) marks.push('market stalls');
        if (n.features.includes('residential')) marks.push('lane lodges');
        if (n.features.includes('dungeon')) marks.push('dig traffic nearby');
        const detail = marks.length ? marks.join(', ') : 'quiet hearths only';
        lines.push(`  - ${n.name} (${n.tier}): ${detail}`);
      }
    }
    if (settlement.features.includes('dungeon') || this.player.story.flags.heard_dig) {
      lines.push(
        `"Quiet Sickness walks ordinary beds when dig roads get busy. Not loud enough for warrants — loud enough for the League."`,
      );
    }
    const warden = this.localWardenIntel(settlement.id, 'hearth');
    if (warden) lines.push(warden);
    return lines.join('\n');
  }

  private localWardenIntel(
    settlementId: string,
    voice: 'charter' | 'ledger' | 'temple' | 'market' | 'hearth',
  ): string | null {
    const dungeon = Object.values(this.world.dungeons).find((d) => d.settlementId === settlementId);
    if (!dungeon?.bossNpcId) return null;
    const role = this.world.npcs[dungeon.bossNpcId]?.storyRole;
    if (!role?.startsWith('rune_warden_')) return null;

    const index = Number(role.slice('rune_warden_'.length));
    if (index === 1) {
      const lines = {
        charter: `"First Warden mark: sealed sickness. Carry clean cloth and do not break grey seals merely because the road asks."`,
        ledger: `"First Warden account: workers vanish into sick beds faster than any payroll can replace them."`,
        temple: `"The First Warden keeps Still Breath. Mercy wards and an uncovered mouth matter more there than a loud blade."`,
        market: `"First Warden sits on a sealed sickness. Grey linen and fever-cold iron — don't buy anything that came out breathing wrong."`,
        hearth: `"The First Warden guards Still Breath. The lodge says bring clean cloth, leave cots open, and never send the coughing home alone."`,
      };
      return lines[voice];
    }
    if (index === 2) {
      const lines = {
        charter: `"Second Warden mark: a crown warrant given iron legs. Read its roads before it orders yours."`,
        ledger: `"Second Warden account: every road near it becomes a tariff paid in obedience."`,
        temple: `"The Second Warden binds roads by command. Refusal is a prayer there — keep yours ready."`,
        market: `"Second Warden is a walking warrant. Its roads point one way; Market maps remember the turns it erased."`,
        hearth: `"The Second Warden takes choice from road crews first. Keep people talking, even when agreement feels easier."`,
      };
      return lines[voice];
    }
    if (index === 3) {
      const lines = {
        charter: `"Last Warden mark: oath-binding. A spoken promise may be sharper than its iron."`,
        ledger: `"The Last Warden keeps an oath-ledger in its walls. Read the obligation before the numbers learn your name."`,
        temple: `"The Last Warden is the Voice of the Oath. Break its chant with truth, not merely noise."`,
        market: `"Last Warden trades in promises nobody remembers making. Keep your name and your word out of its ledger."`,
        hearth: `"The Last Warden makes many voices one. Answer it with names, arguments, and every ordinary promise freely kept."`,
      };
      return lines[voice];
    }
    return null;
  }
}
