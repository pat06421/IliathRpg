export type PlaceTag =
  | 'town_square'
  | 'inn'
  | 'shop'
  | 'market'
  | 'guild'
  | 'temple'
  | 'outskirts'
  | 'wilderness'
  | 'dungeon_entrance'
  | 'dungeon_room'
  | 'road'
  | 'road_access'
  | 'residential'
  | 'castle'
  | 'graveyard'
  | 'charter';

export type SettlementTier = 'hamlet' | 'town' | 'city';

export type SettlementFeature =
  | 'inn'
  | 'temple'
  | 'outskirts'
  | 'market'
  | 'smith'
  | 'general'
  | 'guild'
  | 'residential'
  | 'castle'
  | 'graveyard'
  | 'dungeon'
  | 'charter';

/** Internal ids kept for merchants/temple/thieves; display names live in guild defs. */
export type FactionId = 'merchants' | 'temple' | 'thieves' | 'roadwardens' | 'hearth';

export interface GuildProgress {
  joined: boolean;
  /** 0 outsider, 1 initiate, 2 member, 3 trusted, 4 officer */
  rank: number;
  completedJobs: number;
}

export type SkillId = 'might' | 'guile' | 'lore' | 'survival';

export type RaceId = 'ashborn' | 'stonekin' | 'veilfolk' | 'hearthsmall';

export type ItemKind = 'misc' | 'weapon' | 'armor' | 'quest' | 'consumable' | 'key';

export type WeatherId = 'clear' | 'rain' | 'fog' | 'heat';

export interface ItemDef {
  id: string;
  name: string;
  description: string;
  kind: ItemKind;
  value: number;
  damage?: number;
  armor?: number;
  heal?: number;
  /** Permanent maximum-HP increase when this consumable is used. */
  maxHpBoost?: number;
  questId?: string;
}

export interface ItemInstance {
  uid: string;
  defId: string;
}

export interface Exit {
  placeId: string;
  locked?: boolean;
  keyDefId?: string;
  /** Override for guile lockpicking; default handled in unlock command. */
  pickDifficulty?: number;
}

export interface Container {
  id: string;
  name: string;
  locked?: boolean;
  keyDefId?: string;
  /** Override for guile lockpicking; default handled in unlock command. */
  pickDifficulty?: number;
  itemUids: string[];
  opened?: boolean;
}

export interface TrapDef {
  name: string;
  damage: number;
  skill: SkillId;
  difficulty: number;
  sprung?: boolean;
}

export interface ShopStock {
  defId: string;
  price: number;
  qty: number;
}

export interface NpcDialogue {
  greeting: string;
  topics: {
    key: string;
    label: string;
    response: string;
    /** Ambient alternatives rotated each time this topic is selected. */
    responses?: string[];
    action?: DialogueAction;
    minLore?: number;
    minFaction?: number;
    minGuildRank?: number;
    /** Faction used for minFaction / minGuildRank checks; defaults to NPC faction. */
    gateFaction?: FactionId;
    /** Player story flag that must be truthy to see this topic. */
    requireStoryFlag?: string;
  }[];
}

export type SuccessionChoice = 'empty' | 'steward' | 'hearth_council' | 'circle_interim';

export type DialogueAction =
  | { type: 'offer_quest'; questId: string }
  | { type: 'complete_quest'; questId: string }
  | { type: 'advance_quest'; questId: string }
  | { type: 'advance_chronicle'; role: string }
  | { type: 'heal'; cost: number }
  | { type: 'rest'; cost: number }
  | { type: 'faction'; faction: FactionId; delta: number }
  | { type: 'join_guild'; guildId: FactionId }
  | { type: 'promote_guild'; guildId: FactionId }
  | { type: 'charter_intel' }
  | { type: 'ledger_intel' }
  | { type: 'temple_intel' }
  | { type: 'market_intel' }
  | { type: 'hearth_intel' }
  | { type: 'throne_approach'; approach: 'lore' | 'guile' | 'survival' }
  | { type: 'succession_choice'; choice: SuccessionChoice };

export interface Npc {
  id: string;
  name: string;
  role: string;
  description: string;
  placeId: string;
  faction?: FactionId;
  race?: RaceId;
  dialogue: NpcDialogue;
  shop?: ShopStock[];
  storyRole?: string;
  level?: number;
}

export interface Place {
  id: string;
  name: string;
  description: string;
  settlementId: string | null;
  tags: PlaceTag[];
  exits: Record<string, Exit>;
  npcIds: string[];
  itemUids: string[];
  hiddenItemUids: string[];
  containers: Container[];
  trap?: TrapDef;
  searched?: boolean;
  dungeonId?: string;
  floor?: number;
  storyTag?: string;
}

export interface Settlement {
  id: string;
  name: string;
  description: string;
  placeIds: string[];
  squareId: string;
  connectedSettlementIds: string[];
  dungeonEntranceIds: string[];
  factionPresence: FactionId[];
  gossip: string[];
  /** Blueprint flavor gossip, kept so quest churn cannot erase it. */
  baseGossip: string[];
  majorityRace: RaceId;
  minorityRaces: RaceId[];
  isCapital?: boolean;
  distanceFromCapital: number;
  threat: number;
  tier: SettlementTier;
  features: SettlementFeature[];
  /** Normalized world-map position (0..1), derived from seed for the overworld map. */
  mapX: number;
  mapY: number;
  /** Hamlets only: the town/city they orbit. */
  parentSettlementId?: string;
  /** Which inn blueprint was rolled (debug / tests). */
  innScenarioId?: string;
  templeBlueprintId?: string;
}

export interface Region {
  id: string;
  name: string;
  settlementIds: string[];
}

export interface Dungeon {
  id: string;
  name: string;
  settlementId: string;
  entrancePlaceId: string;
  roomIds: string[];
  bossNpcId?: string;
  cleared: boolean;
  themeId?: string;
  layoutId?: string;
}

export type QuestStatus = 'available' | 'active' | 'completed' | 'failed';

export type QuestKind = 'fetch' | 'deliver' | 'kill' | 'explore';

export type QuestRequire = 'item' | 'talk' | 'place' | 'kill' | 'flag' | 'none';

export interface StoryBeat {
  id: string;
  chapter: number;
  chapterTitle: string;
  hint: string;
  require: QuestRequire;
  itemDefId?: string;
  requireItems?: string[];
  talkStoryRole?: string;
  placeStoryTag?: string;
  killStoryRole?: string;
  flag?: string;
  grantItemDefId?: string;
  removeItem?: boolean;
  setFlags?: Record<string, boolean | number | string>;
  gossip?: string;
  narrative?: string[];
  xp?: number;
}

export interface StoryState {
  chapter: number;
  beatIndex: number;
  flags: Record<string, boolean | number | string>;
  completedBeats: string[];
  started: boolean;
}

export interface QuestStage {
  id: string;
  hint: string;
  require: QuestRequire;
  itemDefId?: string;
  talkNpcId?: string;
  placeId?: string;
  killNpcId?: string;
  grantItemDefId?: string;
  removeItem?: boolean;
}

export interface Quest {
  id: string;
  title: string;
  description: string;
  kind: QuestKind;
  status: QuestStatus;
  giverNpcId: string;
  settlementId: string;
  faction?: FactionId;
  /** Guild that counts this quest toward membership jobs / rank gates. */
  guildId?: FactionId;
  stageIndex: number;
  stages: QuestStage[];
  targetItemDefId?: string;
  targetNpcId?: string;
  targetPlaceId?: string;
  deliverNpcId?: string;
  rewardGold: number;
  rewardRep: number;
  rewardSkills?: Partial<Record<SkillId, number>>;
  rewardXp?: number;
  minFaction?: number;
  minGuildRank?: number;
  /** Extra standing changes beyond rewardRep (high-rank tradeoffs). */
  reputationEffects?: { faction: FactionId; delta: number }[];
  /** Story flags granted when this quest completes. */
  completionFlags?: Record<string, boolean | number | string>;
  /** Accepting one quest in a choice group permanently closes its siblings. */
  choiceGroup?: string;
  deadlineDay?: number;
  /** Deadline resolved to an absolute day when the quest is accepted. */
  deadlineDaysFromAccept?: number;
  /** Story flags set when this quest fails its deadline. */
  deadlineFailFlags?: Record<string, boolean | number | string>;
  gossipKey?: string;
  gossipLines?: string[];
}

export type CombatIntent = 'strike' | 'heavy' | 'feint' | 'chant' | 'spring';

export type CombatTag = 'beast' | 'bandit' | 'cult' | 'undead' | 'boss';

export interface Encounter {
  name: string;
  description: string;
  hp: number;
  /** Snapshot of starting HP for morale-break thresholds. */
  maxHp?: number;
  damage: number;
  gold: number;
  lootDefId?: string;
  fleeChance: number;
  level: number;
  xp: number;
  tag?: CombatTag;
  intent?: CombatIntent;
  intentText?: string;
  playerGuard?: boolean;
  playerOffBalance?: boolean;
  /** Default 100; bosses use a very high value so they never break. */
  morale?: number;
}

export type TravelOutcome =
  | { type: 'pass'; message?: string }
  | { type: 'combat'; encounter: Encounter }
  | { type: 'gold'; amount: number; message?: string }
  | { type: 'loot'; defId: string; message?: string }
  | { type: 'damage'; amount: number; message?: string }
  | { type: 'faction'; faction: FactionId; delta: number; message?: string };

export interface TravelChoice {
  id: string;
  label: string;
  skill?: SkillId;
  difficulty?: number;
  freeSuccess?: boolean;
  goldCost?: number;
  success: TravelOutcome;
  fail: TravelOutcome;
}

export interface TravelEvent {
  id: string;
  description: string;
  landmark?: string;
  choices: TravelChoice[];
}

export interface Player {
  name: string;
  className: string;
  race: RaceId;
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  gold: number;
  inventory: ItemInstance[];
  /** Equipped weapon instance uid (still in inventory), or null for fists. */
  equippedWeaponUid: string | null;
  /** Equipped armor instance uid (still in inventory), or null. */
  equippedArmorUid: string | null;
  placeId: string;
  hour: number;
  day: number;
  weather: WeatherId;
  skills: Record<SkillId, number>;
  factions: Record<FactionId, number>;
  guilds: Record<FactionId, GuildProgress>;
  flags: Record<string, boolean | string | number>;
  talkingToNpcId: string | null;
  combat: Encounter | null;
  travelEvent: TravelEvent | null;
  travelFrom: string | null;
  visitedPlaceIds: string[];
  story: StoryState;
}

export interface World {
  seed: number;
  region: Region;
  settlements: Record<string, Settlement>;
  places: Record<string, Place>;
  npcs: Record<string, Npc>;
  items: Record<string, ItemInstance>;
  itemDefs: Record<string, ItemDef>;
  dungeons: Record<string, Dungeon>;
  quests: Record<string, Quest>;
  factions: Record<FactionId, { id: FactionId; name: string; description: string }>;
  startingPlaceId: string;
  capitalSettlementId: string;
  storyAnchors: Record<string, string>;
}

export interface PlaceSaveSlice {
  itemUids: string[];
  hiddenItemUids: string[];
  searched?: boolean;
  exits: Record<string, Exit>;
  containers: Container[];
  trap?: TrapDef;
}

export interface SaveData {
  version: 10;
  seed: number;
  player: Player;
  quests: Record<string, Quest>;
  places: Record<string, PlaceSaveSlice>;
  items: Record<string, ItemInstance>;
  dungeonsCleared: string[];
  removedNpcIds: string[];
  shopStock: Record<string, ShopStock[]>;
}
