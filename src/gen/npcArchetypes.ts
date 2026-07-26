import type { FactionId } from '../world/types';

export interface NpcTopicPool {
  key: string;
  label: string;
  responses: string[];
  minLore?: number;
}

export interface NpcArchetype {
  id: string;
  role: string;
  /** Default faction when none passed to makeNpc. */
  defaultFaction?: FactionId;
  flavor: string[];
  greetings: string[];
  topicPools: NpcTopicPool[];
  shopTable?: string;
}

const BASE_NPC_ARCHETYPES: NpcArchetype[] = [
  {
    id: 'innkeeper',
    role: 'innkeeper',
    defaultFaction: 'hearth',
    flavor: [
      'wiping a mug for a free guest',
      'checking the mutual-aid basket',
      'humming an old lodge tune',
      'setting an extra place at the feast table',
    ],
    greetings: [
      `"Well met, traveler. Room, rumor, or lodge work?"`,
      `"Haven't seen your face before. Sit if you like — the Hearth keeps a chair free."`,
      `"The fire's lit. Speak if you've business, or if you need a bed."`,
      `"Roads grow strange of late — so do the guests. Ordinary folk still eat here."`,
    ],
    topicPools: [
      {
        key: 'rumors',
        label: 'Ask about rumors',
        responses: [
          `"A worker went missing from the lane. The League is asking quietly."`,
          `"Feast tables fill when mutual aid works — and empty when coin gets greedy."`,
          `"Ordinary folk cough after the dig roads. Quiet Sickness, they whisper — not loud enough for warrants."`,
          `"Someone's tools walked off before payday. Lodge kin notice that."`,
        ],
      },
      {
        key: 'history',
        label: 'Ask about local history',
        responses: [
          `"The Hearth League is older than half the halls that ignore it."`,
          `"This inn stood when the crown still rode its own roads — and neighbors still fed each other."`,
        ],
        minLore: 3,
      },
    ],
  },
  {
    id: 'priest',
    role: 'priest',
    defaultFaction: 'temple',
    flavor: [
      'lighting candles beneath a sunburst',
      'murmuring a mercy prayer',
      'sorting votive offerings',
      'tracing a cracked oath tablet',
    ],
    greetings: [
      `"Peace on your road. The Sunburst Temple sees you."`,
      `"Speak gently. Oaths outlive crowns."`,
      `"Come in from the dust. Faith keeps a chair free."`,
      `"If you bring trouble, leave the blade at the threshold — the light still heals."`,
    ],
    topicPools: [
      {
        key: 'rumors',
        label: 'Ask about rumors',
        responses: [
          `"Quiet sickness follows dig crews who skip the old mercy rites."`,
          `"Pilgrims speak of ash on roadside shrines — corruption, not soot."`,
          `"The hierarchy seals more archive doors than it opens."`,
        ],
      },
      {
        key: 'history',
        label: 'Ask about local history',
        responses: [
          `"Before the crown, these stones kept a quieter oath. The Sunburst remembers both."`,
        ],
        minLore: 3,
      },
    ],
  },
  {
    id: 'merchant',
    role: 'merchant',
    defaultFaction: 'merchants',
    shopTable: 'shop_merchant',
    flavor: ['arranging wares', 'tallying coins', 'eyeing passersby', 'folding cloth'],
    greetings: [
      `"Coin first, questions second."`,
      `"Looking to buy, or just to browse my patience?"`,
      `"If it's rare, I have it. If it isn't, I can still sell it."`,
      `"Speak — markets hate empty mouths."`,
    ],
    topicPools: [
      {
        key: 'rumors',
        label: 'Ask about rumors',
        responses: [
          `"Ledgers go missing when Night Market smiles."`,
          `"Guild rates climbed after the last ambush."`,
          `"Far towns pay more for iron than for bread."`,
        ],
      },
      {
        key: 'history',
        label: 'Ask about local history',
        responses: [`"Trade roads built this place more than kings did."`],
        minLore: 3,
      },
    ],
  },
  {
    id: 'blacksmith',
    role: 'blacksmith',
    defaultFaction: 'merchants',
    shopTable: 'shop_smith',
    flavor: ['hammering steel', 'quenching a blade', 'wiping soot from their brow', 'testing an edge'],
    greetings: [
      `"Mind the sparks."`,
      `"Need steel, or just heat?"`,
      `"Speak up — the anvil's louder than you."`,
      `"If it breaks, bring the pieces. I hate unfinished stories."`,
    ],
    topicPools: [
      {
        key: 'rumors',
        label: 'Ask about rumors',
        responses: [
          `"Ore carts have been light. Someone's skimming the mines."`,
          `"A blade like Stormedge would shame half my rack."`,
          `"Guards want thicker rings. Fear buys armor."`,
        ],
      },
      {
        key: 'history',
        label: 'Ask about local history',
        responses: [`"This forge has outlived three banners over the gate."`],
        minLore: 3,
      },
    ],
  },
  {
    id: 'shopkeeper',
    role: 'shopkeeper',
    defaultFaction: 'merchants',
    shopTable: 'shop_general',
    flavor: ['dusting shelves', 'counting jars', 'straightening rope coils', 'polishing a scale'],
    greetings: [
      `"Everything has a price, even advice."`,
      `"In from the road? You'll want rations."`,
      `"Browse. Break it, you bought it."`,
      `"I sell nearly everything and apologize for nothing."`,
    ],
    topicPools: [
      {
        key: 'rumors',
        label: 'Ask about rumors',
        responses: [
          `"Bandages and keys move faster than bread lately."`,
          `"Someone's buying tinder by the crate — bad sign."`,
        ],
      },
      {
        key: 'history',
        label: 'Ask about local history',
        responses: [`"This shop has sold rope to three generations of fools."`],
        minLore: 3,
      },
    ],
  },
  {
    id: 'guard',
    role: 'guard',
    flavor: ['leaning on a spear', 'scanning the crowd', 'polishing a helm', 'checking a buckle'],
    greetings: [
      `"Keep your hands where I can see them."`,
      `"Move along — unless you've a report."`,
      `"The square is watched. Act like it."`,
      `"State your business, traveler."`,
    ],
    topicPools: [
      {
        key: 'rumors',
        label: 'Ask about rumors',
        responses: [
          `"Road reports mention wolves closer than they should be."`,
          `"Night Market blades have been quiet. That worries me more."`,
          `"Outskirts paths need more patrols than we have."`,
        ],
      },
      {
        key: 'history',
        label: 'Ask about local history',
        responses: [`"These walls held once. We pretend they still do."`],
        minLore: 3,
      },
    ],
  },
  {
    id: 'guild',
    role: 'guild',
    defaultFaction: 'merchants',
    flavor: [
      'sorting contracts',
      'sealing a caravan manifest',
      'weighing coin against a stamped list',
      'ink-staining a cuff',
    ],
    greetings: [
      `"Contracts before courtesy."`,
      `"Ledger Circle. If you want work, prove you can finish it."`,
      `"The Circle does not chat. It deals."`,
      `"Speak your errand. Ink dries fast."`,
    ],
    topicPools: [
      {
        key: 'rumors',
        label: 'Ask about rumors',
        responses: [
          `"Neighbor towns are late on dispatches, and the Circle notices lateness."`,
          `"Caravan recovery pays — if you like long roads and short answers."`,
          `"Someone forged a Circle seal. Heads will roll, then be invoiced."`,
        ],
      },
      {
        key: 'history',
        label: 'Ask about local history',
        responses: [
          `"The balance-scale above that door outranks most crowns. Debts outlive kings."`,
        ],
        minLore: 3,
      },
    ],
  },
  {
    id: 'marshal',
    role: 'marshal',
    defaultFaction: 'roadwardens',
    flavor: [
      'pinning a warrant to the board',
      'tracing a road on a wall map',
      'checking a delver badge',
      'sorting fang jars by size',
    ],
    greetings: [
      `"Charter hall. Speak your business."`,
      `"Roads don't keep themselves. What do you need?"`,
      `"If you're here for a warrant, say so."`,
      `"Marshal's desk. Keep it brief."`,
    ],
    topicPools: [
      {
        key: 'rumors',
        label: 'Ask about rumors',
        responses: [
          `"Ruins along the outer roads are quieter than they should be — and that worries me more than noise."`,
          `"Quiet sickness follows dig crews who skip the warrants."`,
          `"Mileposts don't lie. Something's moving between settlements that shouldn't."`,
        ],
      },
      {
        key: 'history',
        label: 'Ask about local history',
        responses: [
          `"The Roadwardens' Charter is older than most town charters. Warrants first, glory never."`,
        ],
        minLore: 3,
      },
    ],
  },
  {
    id: 'thief',
    role: 'thief',
    defaultFaction: 'thieves',
    shopTable: 'shop_thief',
    flavor: [
      'sorting sealed crates',
      'thumbing an unsigned ledger',
      'watching the dig road',
      'weighing fenced silver',
    ],
    greetings: [
      `"Easy, friend. Or don't."`,
      `"Looking for something that isn't sold in daylight?"`,
      `"I didn't see you. You didn't see me."`,
      `"Speak soft. Walls have clerks."`,
    ],
    topicPools: [
      {
        key: 'rumors',
        label: 'Ask about rumors',
        responses: [
          `"Silver walks if you know which stall sleeps."`,
          `"Crates come in sealed and leave without a name on them."`,
          `"A quiet errand pays quieter coin."`,
          `"Someone's paying for whatever the digs cough up. No ledger, no questions."`,
        ],
      },
      {
        key: 'history',
        label: 'Ask about local history',
        responses: [`"Night Market is older than the guild admits — and it never signed anyone's charter."`],
        minLore: 3,
      },
    ],
  },
  {
    id: 'castellan',
    role: 'castellan',
    flavor: ['checking a ledger', 'glaring at the gate', 'polishing a crest', 'counting spears'],
    greetings: [
      `"State your purpose before the gate."`,
      `"The castle is not a market stall."`,
      `"If you waste my time, the yard will notice."`,
      `"Crown business only — or a very good story."`,
    ],
    topicPools: [
      {
        key: 'rumors',
        label: 'Ask about rumors',
        responses: [
          `"The throne wants quiet roads and quieter tongues."`,
          `"Dig sites attract the wrong kind of curiosity."`,
        ],
      },
      {
        key: 'history',
        label: 'Ask about local history',
        responses: [`"These walls have heard more oaths than sermons."`],
        minLore: 3,
      },
    ],
  },
  {
    id: 'resident',
    role: 'resident',
    defaultFaction: 'hearth',
    flavor: [
      'sweeping a stoop marked for lodge kin',
      'mending a shutter for a neighbor',
      'watching the lane for missing hands',
      'portioning stew into borrowed bowls',
    ],
    greetings: [
      `"Oh — a traveler. Mind the mud. The League keeps this stoop open."`,
      `"We don't get many strangers. Or maybe too many — sit if you're hungry."`,
      `"If you're lost, the square's that way. If you're lodge, come in."`,
      `"Keep your boots off the clean step — unless you've come for Hearth work."`,
    ],
    topicPools: [
      {
        key: 'rumors',
        label: 'Ask about rumors',
        responses: [
          `"Someone's trinket went missing from a house down the lane."`,
          `"The inn's full of talk and thin stew — mutual aid fills the rest."`,
          `"Quiet Sickness walks the dig roads. Ordinary beds feel it first."`,
        ],
      },
      {
        key: 'history',
        label: 'Ask about local history',
        responses: [`"My grandmother swore kings once slept in ordinary beds — and the League fed them without asking for a crest."`],
        minLore: 3,
      },
    ],
  },
];

const AMBIENT_EXPANSIONS: Record<
  string,
  { flavor: string[]; greetings: string[]; rumors: string[]; history: string[] }
> = {
  innkeeper: {
    flavor: ['turning a roasting joint', 'chalk-marking a lodge account', 'banking the common-room fire', 'pouring small beer into clay cups'],
    greetings: [
      `"Rain or dust, the door opens the same."`,
      `"If you're carrying news, set it down with your pack."`,
      `"Supper is nearly ready. Trouble can wait until after."`,
      `"A warm bench costs less than a cold mistake."`,
    ],
    rumors: [
      `"A cart came through empty, though its axles groaned like it was loaded."`,
      `"Three strangers asked for the same room and none admitted knowing the others."`,
    ],
    history: [`"Every old road in Iliath ends at an inn ledger sooner or later."`],
  },
  priest: {
    flavor: ['washing soot from an altar cloth', 'copying names into a mercy book', 'replacing guttered votives', 'listening beside a sealed confessional'],
    greetings: [
      `"The light asks no pedigree. Come closer."`,
      `"You look road-worn. Sit before you speak."`,
      `"Bring truth if you have it; silence if you do not."`,
      `"The shrine is open, though some doors behind it are not."`,
    ],
    rumors: [
      `"A village bell rang at noon with no hand on the rope."`,
      `"Someone leaves crown coins face-down on every roadside altar."`,
      `"The oldest prayers have begun appearing in fresh handwriting."`,
    ],
    history: [
      `"The first Sunburst shrines faced east, before the court ordered them turned toward the capital."`,
      `"Mercy books preserve names that royal chronicles preferred to lose."`,
    ],
  },
  merchant: {
    flavor: ['testing a clipped coin', 'rewrapping rain-stained bolts', 'arguing with a freight tally', 'scraping an old seal from a crate'],
    greetings: [
      `"You have the look of someone who needs what I have."`,
      `"Road dust is free. Everything beneath it costs."`,
      `"Make an offer worth interrupting my count."`,
      `"I buy certainty and sell nearly everything else."`,
    ],
    rumors: [
      `"Salt doubled in price where the eastern road meets the marsh."`,
      `"A caravan arrived with every seal intact and every crate empty."`,
      `"Temple silver is turning up in market scales."`,
    ],
    history: [
      `"The market charter was signed after merchants refused to feed a royal siege for free."`,
      `"Old counting stones still lie beneath the stalls, worn smooth by better bargains."`,
    ],
  },
  blacksmith: {
    flavor: ['sorting bent horseshoes', 'drawing wire through a plate', 'feeding charcoal to the forge', 'measuring a cracked axe eye'],
    greetings: [
      `"Stand clear of the quench trough."`,
      `"Steel tells me more than customers do."`,
      `"If you've coin, wait. If you've ore, speak."`,
      `"The forge is busy and so am I."`,
    ],
    rumors: [
      `"Someone ordered shackles sized for wrists no human has."`,
      `"The last iron shipment rang when nobody struck it."`,
      `"Roadwardens are buying nails as if mileposts could bleed."`,
    ],
    history: [
      `"The oldest forge mark here predates the town name."`,
      `"Crown smiths once quenched blades in oath-water. Most cracked."`,
    ],
  },
  shopkeeper: {
    flavor: ['stacking lamp oil behind the counter', 'retagging a chipped crock', 'checking flour for weevils', 'measuring cord against a scarred yardstick'],
    greetings: [
      `"Needful things to the left, foolish things everywhere else."`,
      `"If I don't stock it, you probably shouldn't need it."`,
      `"Wipe your boots and name your shortage."`,
      `"Prices are marked. Complaints are not."`,
    ],
    rumors: [
      `"Blue wax is scarce. Someone bought every stick in town."`,
      `"Children trade strange black buttons found beside the road."`,
      `"A peddler offered mirrors that showed an empty throne."`,
      `"Nobody admits buying all the rope, but all the rope is gone."`,
    ],
    history: [
      `"The first shop here was a cart chained to the well."`,
      `"Old weights bear five different kings, each filed down to the same measure."`,
    ],
  },
  guard: {
    flavor: ['tightening a shield strap', 'reading a rain-blurred notice', 'counting gate tokens', 'watching rooftops instead of faces'],
    greetings: [
      `"Keep the peace and we will have no business."`,
      `"Road name, destination, and no clever answers."`,
      `"I've had a long watch. Make this simple."`,
      `"The gate is open. My patience is narrower."`,
    ],
    rumors: [
      `"Tracks circle the walls each dawn and never approach the gate."`,
      `"A patrol returned with one extra horse and no extra rider."`,
      `"Someone keeps moving the warning stones after dark."`,
    ],
    history: [
      `"The north wall is older than the town and less honest about its cracks."`,
      `"This watch once answered to elected wardens, before crowns preferred captains."`,
    ],
  },
  guild: {
    flavor: ['sand-drying a fresh signature', 'comparing rival seal impressions', 'bundling protested invoices', 'locking a brass cashbox'],
    greetings: [
      `"Name, business, collateral."`,
      `"A verbal promise is merely an unpaid document."`,
      `"The Circle has a form for your problem."`,
      `"Sit only if the negotiation will be long."`,
    ],
    rumors: [
      `"A whole district has stopped honoring crown paper."`,
      `"Someone is buying cancelled debts by the sack."`,
      `"The same signature appears in ledgers fifty years apart."`,
    ],
    history: [
      `"The Circle began as seven caravan masters sharing one armed wagon."`,
      `"Its oldest rule forbids a debt that cannot, in principle, be ended."`,
    ],
  },
  marshal: {
    flavor: ['restringing a road bow', 'scraping mud from a milepost marker', 'sorting witness statements', 'pinning colored thread across a route map'],
    greetings: [
      `"Report, request, or warrant?"`,
      `"If a road failed, give me the mile."`,
      `"Charter business gets heard. Boasting does not."`,
      `"Close the door. Maps dislike drafts."`,
    ],
    rumors: [
      `"Two mileposts traded places overnight."`,
      `"A patrol heard marching beneath an empty road."`,
      `"The far warrants come back signed in the wrong ink."`,
    ],
    history: [
      `"The Charter's first warrant was against a bridge, not a person."`,
      `"Wardens once carried white staffs so travelers knew they came to mend, not conquer."`,
    ],
  },
  thief: {
    flavor: ['palming a bent lockpick', 'counting footsteps beyond the wall', 'unsewing a merchant mark', 'testing the weight of a false coin'],
    greetings: [
      `"You found me. Decide whether that was wise."`,
      `"Names cost extra around here."`,
      `"Keep your voice below the price of betrayal."`,
      `"Daylight customer? That's unfortunate."`,
    ],
    rumors: [
      `"A crown courier paid to have their own dispatch stolen."`,
      `"There is a door in the castle that only opens for debtors."`,
    ],
    history: [
      `"The first Night Market met under a bridge the crown forgot to tax."`,
      `"Old fences marked safe houses with a nail driven head-down."`,
    ],
  },
  castellan: {
    flavor: ['checking names against the gate roll', 'examining a chipped battlement stone', 'recounting keys on an iron ring', 'dictating a terse refusal'],
    greetings: [
      `"The inner gate remains closed until I say otherwise."`,
      `"Credentials, invitation, or departure."`,
      `"The crown receives petitions on appointed days. This is not one."`,
      `"Do not mistake stone walls for hospitality."`,
    ],
    rumors: [
      `"The king's supper returns untouched, but the plates come back warm."`,
      `"Servants hear answers before petitions are spoken."`,
      `"One tower casts its shadow toward the sun."`,
      `"The throne-room locks were changed from the inside."`,
    ],
    history: [
      `"The keep swallowed an older hall; its foundations still have doors."`,
      `"Every dynasty added a gate and removed a window."`,
    ],
  },
  resident: {
    flavor: ['patching a neighbor’s rain barrel', 'braiding onions for a common pantry', 'chalk-marking a safe doorstep', 'carrying kindling to an elder'],
    greetings: [
      `"If you're staying, there is always work."`,
      `"Stranger or neighbor depends on what you do next."`,
      `"The kettle is small, but it stretches."`,
      `"Mind the chalk mark. It means someone here needs checking on."`,
    ],
    rumors: [
      `"The baker leaves six loaves out and seven disappear."`,
      `"A missing laborer came home speaking like a court clerk."`,
      `"Every dog in the lane growled toward the capital at once."`,
    ],
    history: [
      `"This lane rebuilt itself after the crown called the fire too small to matter."`,
      `"League marks hide beneath newer paint on half these doors."`,
    ],
  },
};

export const NPC_ARCHETYPES: NpcArchetype[] = BASE_NPC_ARCHETYPES.map((archetype) => {
  const extra = AMBIENT_EXPANSIONS[archetype.id];
  if (!extra) return archetype;
  return {
    ...archetype,
    flavor: [...archetype.flavor, ...extra.flavor],
    greetings: [...archetype.greetings, ...extra.greetings],
    topicPools: archetype.topicPools.map((pool) => ({
      ...pool,
      responses: [
        ...pool.responses,
        ...(pool.key === 'rumors' ? extra.rumors : pool.key === 'history' ? extra.history : []),
      ],
    })),
  };
});

export function archetypeForRole(role: string): NpcArchetype | undefined {
  return NPC_ARCHETYPES.find((a) => a.role === role || a.id === role);
}
