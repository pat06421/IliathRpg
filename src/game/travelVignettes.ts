import type { Rng } from '../gen/rng';
import { pickLootDefId } from '../gen/lootTables';
import { pickWeighted } from '../gen/primitives';
import type { TravelEvent, WeatherId } from '../world/types';
import { monsterById, monsterToEncounter, roadCombatEncounter } from './monsters';

export interface TravelVignette {
  id: string;
  weight: number;
  /** Crisis-gated entries do not enter the pool before this derived stage. */
  crisisStageMin?: number;
  build: (ctx: { rng: Rng; threat: number; weather: WeatherId }) => TravelEvent;
}

function roadLoot(rng: Rng): string {
  return pickLootDefId(rng, 'road_loot');
}

export const TRAVEL_VIGNETTES: TravelVignette[] = [
  {
    id: 'toll',
    weight: 3,
    build({ rng, threat, weather }) {
      const angry = monsterById('angry_toll_keeper')!;
      const keeper = monsterById('toll_keeper')!;
      return {
        id: 'toll',
        description: 'A toll-keeper in a patched cloak blocks the ford with a spear across the path.',
        landmark: 'the ford toll',
        choices: [
          {
            id: 'pay',
            label: 'Pay the toll (8 gold)',
            goldCost: 8,
            freeSuccess: true,
            success: { type: 'gold', amount: -8, message: 'You pay and pass. The spear lifts.' },
            fail: { type: 'pass' },
          },
          {
            id: 'sneak',
            label: 'Sneak around through the reeds',
            skill: 'guile',
            difficulty: weather === 'fog' ? 8 : 11,
            success: { type: 'pass', message: 'You slip past unseen, boots wet with river mud.' },
            fail: {
              type: 'combat',
              encounter: monsterToEncounter(angry, rng, threat),
            },
          },
          {
            id: 'fight',
            label: 'Force your way through',
            freeSuccess: true,
            success: {
              type: 'combat',
              encounter: monsterToEncounter(keeper, rng, threat),
            },
            fail: { type: 'pass' },
          },
        ],
      };
    },
  },
  {
    id: 'pilgrims',
    weight: 3,
    build({ rng }) {
      const loot = roadLoot(rng);
      return {
        id: 'pilgrims',
        description: 'A knot of pilgrims offers water — or a warning — beside a leaning shrine.',
        landmark: 'the leaning shrine',
        choices: [
          {
            id: 'listen',
            label: 'Listen politely (lore)',
            skill: 'lore',
            difficulty: 9,
            success: {
              type: 'loot',
              defId: loot,
              message: 'Grateful, they press a gift into your hands.',
            },
            fail: { type: 'pass', message: 'You nod along, learning little.' },
          },
          {
            id: 'sneak',
            label: 'Slip away without a word',
            skill: 'survival',
            difficulty: 8,
            success: { type: 'pass', message: 'You leave them to their prayers.' },
            fail: {
              type: 'faction',
              faction: 'temple',
              delta: -2,
              message: 'They notice your rudeness.',
            },
          },
          {
            id: 'pay',
            label: 'Leave an offering (5 gold)',
            goldCost: 5,
            freeSuccess: true,
            success: {
              type: 'faction',
              faction: 'temple',
              delta: 3,
              message: 'You leave five coins. The pilgrims bless your road.',
            },
            fail: { type: 'pass' },
          },
        ],
      };
    },
  },
  {
    id: 'brigand_talk',
    weight: 3,
    build({ rng, threat }) {
      return {
        id: 'brigand_talk',
        description:
          'Brigands step into the road, but hold steel — for now. "Toll for safe passage," one says.',
        choices: [
          {
            id: 'pay',
            label: 'Pay them off (15 gold)',
            goldCost: 15,
            freeSuccess: true,
            success: { type: 'gold', amount: -15, message: 'Coin changes hands. The road clears.' },
            fail: { type: 'pass' },
          },
          {
            id: 'sneak',
            label: 'Bluff and walk on (guile)',
            skill: 'guile',
            difficulty: 12,
            success: { type: 'pass', message: '"Guild courier," you lie. They buy it.' },
            fail: { type: 'combat', encounter: roadCombatEncounter(rng, threat) },
          },
          {
            id: 'fight',
            label: 'Draw steel',
            freeSuccess: true,
            success: { type: 'combat', encounter: roadCombatEncounter(rng, threat) },
            fail: { type: 'pass' },
          },
        ],
      };
    },
  },
  {
    id: 'broken_wagon',
    weight: 2,
    build({ rng }) {
      const loot = roadLoot(rng);
      return {
        id: 'broken_wagon',
        description: 'A wagon lists in a ditch. A driver waves a cracked wheel like a white flag.',
        landmark: 'the broken wagon',
        choices: [
          {
            id: 'listen',
            label: 'Help brace the axle (survival)',
            skill: 'survival',
            difficulty: 10,
            success: {
              type: 'loot',
              defId: loot,
              message: 'Grateful, they press a spare into your pack.',
            },
            fail: {
              type: 'damage',
              amount: 3,
              message: 'The wheel slips; timber clips your shoulder.',
            },
          },
          {
            id: 'pay',
            label: 'Leave coin for a new wheel (6 gold)',
            goldCost: 6,
            freeSuccess: true,
            success: {
              type: 'faction',
              faction: 'merchants',
              delta: 2,
              message: 'They bless the guild roads — and you.',
            },
            fail: { type: 'pass' },
          },
          {
            id: 'sneak',
            label: 'Pass by without stopping',
            freeSuccess: true,
            success: { type: 'pass', message: 'You keep your pace. Their thanks fade behind.' },
            fail: { type: 'pass' },
          },
        ],
      };
    },
  },
  {
    id: 'night_market_fence',
    weight: 2,
    build({ rng }) {
      return {
        id: 'night_market_fence',
        description: 'A cloaked fence offers "discount goods" from a roadside thicket.',
        landmark: 'the thicket stall',
        choices: [
          {
            id: 'pay',
            label: 'Buy a charm (12 gold)',
            goldCost: 12,
            freeSuccess: true,
            success: {
              type: 'loot',
              defId: 'bone_charm',
              message: 'A bone charm changes hands under the leaves.',
            },
            fail: { type: 'pass' },
          },
          {
            id: 'sneak',
            label: 'Haggle hard (guile)',
            skill: 'guile',
            difficulty: 11,
            success: {
              type: 'loot',
              defId: roadLoot(rng),
              message: 'You talk the price into a "gift."',
            },
            fail: {
              type: 'faction',
              faction: 'thieves',
              delta: -2,
              message: 'They spit. "Cheap tongue."',
            },
          },
          {
            id: 'listen',
            label: 'Ask who they work for (lore)',
            skill: 'lore',
            difficulty: 10,
            success: {
              type: 'faction',
              faction: 'thieves',
              delta: 2,
              message: 'A name is whispered. Night Market remembers curiosity kindly.',
            },
            fail: { type: 'pass', message: 'They smile and say nothing useful.' },
          },
        ],
      };
    },
  },
  {
    id: 'storm_shelter',
    weight: 2,
    build({ weather }) {
      return {
        id: 'storm_shelter',
        description:
          weather === 'rain' || weather === 'heat'
            ? 'A shepherd points you toward a stone lean-to before the weather worsens.'
            : 'A stone lean-to offers shade and an old chalk mark of the sunburst.',
        landmark: 'the lean-to',
        choices: [
          {
            id: 'listen',
            label: 'Rest a moment',
            freeSuccess: true,
            success: {
              type: 'pass',
              message: 'You catch your breath. The road waits.',
            },
            fail: { type: 'pass' },
          },
          {
            id: 'pay',
            label: 'Leave a copper offering (3 gold)',
            goldCost: 3,
            freeSuccess: true,
            success: {
              type: 'faction',
              faction: 'temple',
              delta: 1,
              message: 'You leave coin under the chalk sunburst.',
            },
            fail: { type: 'pass' },
          },
          {
            id: 'sneak',
            label: 'Search the shelter (guile)',
            skill: 'guile',
            difficulty: 10,
            success: {
              type: 'gold',
              amount: 5,
              message: 'A forgotten purse sits in a crack.',
            },
            fail: {
              type: 'damage',
              amount: 2,
              message: 'A loose stone pinches your fingers.',
            },
          },
        ],
      };
    },
  },
  {
    id: 'wolf_sign',
    weight: 2,
    build({ rng, threat }) {
      const wolf = monsterById('hungry_wolf') ?? monsterById('mire_adder')!;
      return {
        id: 'wolf_sign',
        description: 'Fresh tracks cross the ruts. Something large hunted here at dawn.',
        landmark: 'the bloody ruts',
        choices: [
          {
            id: 'sneak',
            label: 'Circle wide (survival)',
            skill: 'survival',
            difficulty: 9,
            success: { type: 'pass', message: 'You give the trail a wide berth.' },
            fail: {
              type: 'combat',
              encounter: monsterToEncounter(wolf, rng, threat),
            },
          },
          {
            id: 'fight',
            label: 'Follow the tracks',
            freeSuccess: true,
            success: {
              type: 'combat',
              encounter: monsterToEncounter(wolf, rng, threat),
            },
            fail: { type: 'pass' },
          },
          {
            id: 'listen',
            label: 'Read the sign (lore)',
            skill: 'lore',
            difficulty: 10,
            success: {
              type: 'pass',
              message: 'Old hunt-marks. The pack has already moved on.',
            },
            fail: {
              type: 'damage',
              amount: 2,
              message: 'You lean too close; a thornbush takes its tithe.',
            },
          },
        ],
      };
    },
  },
  {
    id: 'guild_courier',
    weight: 2,
    build({ rng }) {
      return {
        id: 'guild_courier',
        description: 'A winded guild courier waves you down, seal-bag clutched to their chest.',
        landmark: 'the courier stone',
        choices: [
          {
            id: 'listen',
            label: 'Offer water and an ear',
            freeSuccess: true,
            success: {
              type: 'faction',
              faction: 'merchants',
              delta: 2,
              message: 'They thank you and mention a safer ford ahead.',
            },
            fail: { type: 'pass' },
          },
          {
            id: 'pay',
            label: 'Buy a tip for the road (4 gold)',
            goldCost: 4,
            freeSuccess: true,
            success: {
              type: 'loot',
              defId: roadLoot(rng),
              message: 'They sell you a spare pouch "for emergencies."',
            },
            fail: { type: 'pass' },
          },
          {
            id: 'sneak',
            label: 'Eye the seal-bag (guile)',
            skill: 'guile',
            difficulty: 13,
            success: {
              type: 'gold',
              amount: 8,
              message: 'A loose purse slips free. You pretend not to notice how.',
            },
            fail: {
              type: 'faction',
              faction: 'merchants',
              delta: -3,
              message: 'They catch your glance. The guild will hear.',
            },
          },
        ],
      };
    },
  },
  {
    id: 'ash_procession',
    weight: 2,
    build({ rng, threat }) {
      const cultist = monsterById('ash_pilgrim') ?? monsterById('lost_cultist')!;
      return {
        id: 'ash_procession',
        description: 'Ash-smeared walkers chant as they cross the road, brands smoking.',
        landmark: 'the ash procession',
        choices: [
          {
            id: 'listen',
            label: 'Stand aside and listen (lore)',
            skill: 'lore',
            difficulty: 11,
            success: {
              type: 'loot',
              defId: 'ash_incense',
              message: 'One presses a stick of ash incense into your hand without looking.',
            },
            fail: { type: 'pass', message: 'The chant means nothing you can use.' },
          },
          {
            id: 'sneak',
            label: 'Cut through the ditch (survival)',
            skill: 'survival',
            difficulty: 10,
            success: { type: 'pass', message: 'You skirt them. Smoke stays on the road.' },
            fail: {
              type: 'combat',
              encounter: monsterToEncounter(cultist, rng, threat),
            },
          },
          {
            id: 'fight',
            label: 'Challenge their rite',
            freeSuccess: true,
            success: {
              type: 'combat',
              encounter: monsterToEncounter(cultist, rng, threat),
            },
            fail: { type: 'pass' },
          },
        ],
      };
    },
  },
  {
    id: 'flooded_ford',
    weight: 2,
    build({ weather }) {
      return {
        id: 'flooded_ford',
        description:
          weather === 'rain'
            ? 'The ford is high and brown. A rope stretches to the far bank.'
            : 'A low ford glitters. The far bank looks farther than it should.',
        landmark: 'the high ford',
        choices: [
          {
            id: 'sneak',
            label: 'Cross carefully (survival)',
            skill: 'survival',
            difficulty: weather === 'rain' ? 12 : 9,
            success: { type: 'pass', message: 'You make the far bank soaked but whole.' },
            fail: {
              type: 'damage',
              amount: 4,
              message: 'The current takes a bite; you crawl out coughing.',
            },
          },
          {
            id: 'pay',
            label: 'Hire a guide across (7 gold)',
            goldCost: 7,
            freeSuccess: true,
            success: {
              type: 'gold',
              amount: -7,
              message: 'A local walks you across for coin and a grin.',
            },
            fail: { type: 'pass' },
          },
          {
            id: 'listen',
            label: 'Wait for the water to fall',
            freeSuccess: true,
            success: {
              type: 'pass',
              message: 'An hour thins the current. You cross dry-shod enough.',
            },
            fail: { type: 'pass' },
          },
        ],
      };
    },
  },
  {
    id: 'quiet_sick_cart',
    weight: 3,
    crisisStageMin: 1,
    build() {
      return {
        id: 'quiet_sick_cart',
        description:
          'A family has pulled a covered cart beside the road. Beneath grey linen, someone coughs once and then lies terribly still.',
        landmark: 'the abandoned sick-cart',
        choices: [
          {
            id: 'help',
            label: 'Share clean water and cloth (survival)',
            skill: 'survival',
            difficulty: 9,
            success: {
              type: 'faction',
              faction: 'hearth',
              delta: 2,
              message: 'You show them how to keep the fevered traveler breathing. The lodge will hear of it.',
            },
            fail: {
              type: 'damage',
              amount: 2,
              message: 'You help, but the fever-cold air leaves you shaking.',
            },
          },
          {
            id: 'listen',
            label: 'Ask where the sickness began (lore)',
            skill: 'lore',
            difficulty: 10,
            success: {
              type: 'pass',
              message: 'Every name they give you lies on a road touched by the royal digs.',
            },
            fail: { type: 'pass', message: 'Fear has made their account a tangle.' },
          },
          {
            id: 'leave',
            label: 'Keep your distance',
            freeSuccess: true,
            success: { type: 'pass', message: 'You leave the cart and its muffled cough behind.' },
            fail: { type: 'pass' },
          },
        ],
      };
    },
  },
  {
    id: 'empty_warrant_post',
    weight: 3,
    crisisStageMin: 2,
    build() {
      return {
        id: 'empty_warrant_post',
        description:
          'A crown warrant covers the milepost. Travelers queue before it despite there being no guard, each waiting to be told they may pass.',
        landmark: 'the empty warrant post',
        choices: [
          {
            id: 'refuse',
            label: 'Tear down the warrant (might)',
            skill: 'might',
            difficulty: 10,
            success: {
              type: 'faction',
              faction: 'roadwardens',
              delta: 1,
              message: 'The paper tears. The waiting travelers remember they were free to move.',
            },
            fail: { type: 'pass', message: 'Your hand stops short. For a moment, obedience feels natural.' },
          },
          {
            id: 'read',
            label: 'Read the hidden command (lore)',
            skill: 'lore',
            difficulty: 11,
            success: {
              type: 'pass',
              message: 'Beneath the ink, a warden-rune orders every reader to yield the road.',
            },
            fail: { type: 'pass', message: 'The legal hand loops back on itself until you look away.' },
          },
          {
            id: 'slip',
            label: 'Walk past without acknowledging it (guile)',
            skill: 'guile',
            difficulty: 9,
            success: { type: 'pass', message: 'You refuse the ritual and the road opens.' },
            fail: { type: 'pass', message: 'You lose an hour waiting for permission nobody can give.' },
          },
        ],
      };
    },
  },
  {
    id: 'one_voice_procession',
    weight: 2,
    crisisStageMin: 3,
    build() {
      return {
        id: 'one_voice_procession',
        description:
          'Workers, pilgrims, and merchants approach in a single-file procession. Different mouths repeat the same oath on the same breath.',
        landmark: 'the one-voice procession',
        choices: [
          {
            id: 'name',
            label: 'Call people by their own names (lore)',
            skill: 'lore',
            difficulty: 12,
            success: {
              type: 'faction',
              faction: 'hearth',
              delta: 2,
              message: 'One worker remembers her name. The shared cadence breaks around her.',
            },
            fail: {
              type: 'damage',
              amount: 3,
              message: 'The oath catches in your thoughts before you wrench free.',
            },
          },
          {
            id: 'scatter',
            label: 'Break their marching rhythm (survival)',
            skill: 'survival',
            difficulty: 11,
            success: { type: 'pass', message: 'A thrown stone, a startled mule — disorder gives them back their voices.' },
            fail: { type: 'pass', message: 'They flow around you without missing a word.' },
          },
          {
            id: 'hide',
            label: 'Hide until they pass (guile)',
            skill: 'guile',
            difficulty: 10,
            success: { type: 'pass', message: 'You let the borrowed oath recede down the road.' },
            fail: { type: 'pass', message: 'Every face turns toward your hiding place, then turns away as one.' },
          },
        ],
      };
    },
  },
  {
    id: 'broken_freight_wagon',
    weight: 3,
    build({ rng }) {
      return {
        id: 'broken_freight_wagon',
        description: 'A freight wagon lists in the ditch while its driver fights a split axle.',
        landmark: 'the broken freight wagon',
        choices: [
          {
            id: 'lift',
            label: 'Lift the wagon clear (might)',
            skill: 'might',
            difficulty: 10,
            success: { type: 'loot', defId: roadLoot(rng), message: 'The grateful driver shares a crate.' },
            fail: { type: 'damage', amount: 2, message: 'The axle slips and clips your shoulder.' },
          },
          {
            id: 'brace',
            label: 'Cut a new brace (survival)',
            skill: 'survival',
            difficulty: 9,
            success: { type: 'faction', faction: 'hearth', delta: 1, message: 'The repair holds. Word of the help travels.' },
            fail: { type: 'pass', message: 'The green wood splits. You leave them waiting for another cart.' },
          },
          {
            id: 'leave',
            label: 'Leave them to it',
            freeSuccess: true,
            success: { type: 'pass', message: 'The hammering fades behind you.' },
            fail: { type: 'pass' },
          },
        ],
      };
    },
  },
  {
    id: 'masked_peddler',
    weight: 2,
    build({ rng }) {
      return {
        id: 'masked_peddler',
        description: 'A masked peddler unfolds a tiny stall beneath a dead elm.',
        landmark: 'the dead-elm stall',
        choices: [
          {
            id: 'pay',
            label: 'Buy the wrapped parcel (6 gold)',
            goldCost: 6,
            freeSuccess: true,
            success: { type: 'loot', defId: roadLoot(rng), message: 'The parcel is more useful than it looked.' },
            fail: { type: 'pass' },
          },
          {
            id: 'listen',
            label: 'Ask why they hide their face (lore)',
            skill: 'lore',
            difficulty: 10,
            success: { type: 'pass', message: 'They name three roads where the crown has begun asking the same question.' },
            fail: { type: 'pass', message: 'The mask smiles even though the mouth beneath does not.' },
          },
          {
            id: 'sneak',
            label: 'Circle the suspicious stall (guile)',
            skill: 'guile',
            difficulty: 9,
            success: { type: 'pass', message: 'You leave without entering reach of the hidden accomplice.' },
            fail: { type: 'gold', amount: -4, message: 'Later, you discover four coins missing.' },
          },
        ],
      };
    },
  },
  {
    id: 'fever_shrine',
    weight: 3,
    crisisStageMin: 1,
    build() {
      return {
        id: 'fever_shrine',
        description: 'Grey ribbons cover a roadside shrine, each bearing the name of someone taken sick.',
        landmark: 'the fever-ribbon shrine',
        choices: [
          {
            id: 'listen',
            label: 'Read the pattern of names (lore)',
            skill: 'lore',
            difficulty: 10,
            success: { type: 'pass', message: 'The names follow the royal survey road in exact order.' },
            fail: { type: 'pass', message: 'Wind tangles the ribbons before the pattern resolves.' },
          },
          {
            id: 'help',
            label: 'Leave clean bandages (survival)',
            skill: 'survival',
            difficulty: 9,
            success: { type: 'faction', faction: 'temple', delta: 1, message: 'The next pilgrim will find something useful here.' },
            fail: { type: 'pass', message: 'You have little fit to leave.' },
          },
          {
            id: 'leave',
            label: 'Do not touch the ribbons',
            freeSuccess: true,
            success: { type: 'pass', message: 'The named dead whisper in the wind behind you.' },
            fail: { type: 'pass' },
          },
        ],
      };
    },
  },
  {
    id: 'chained_milepost',
    weight: 3,
    crisisStageMin: 2,
    build() {
      return {
        id: 'chained_milepost',
        description: 'Iron chain has been wound around a milepost until its carved distances split.',
        landmark: 'the chained milepost',
        choices: [
          {
            id: 'fight',
            label: 'Break the chain (might)',
            skill: 'might',
            difficulty: 11,
            success: { type: 'faction', faction: 'roadwardens', delta: 1, message: 'The road names breathe free beneath the broken links.' },
            fail: { type: 'damage', amount: 2, message: 'A snapping link lashes your hand.' },
          },
          {
            id: 'read',
            label: 'Study the binding marks (lore)',
            skill: 'lore',
            difficulty: 11,
            success: { type: 'pass', message: 'The chain is a command made physical: all roads lead inward.' },
            fail: { type: 'pass', message: 'The distances seem to change whenever you blink.' },
          },
          {
            id: 'sneak',
            label: 'Take an unmarked path (survival)',
            skill: 'survival',
            difficulty: 10,
            success: { type: 'pass', message: 'A deer track carries you around the bound road.' },
            fail: { type: 'pass', message: 'The path bends back to the chained stone.' },
          },
        ],
      };
    },
  },
  {
    id: 'silent_crown_patrol',
    weight: 2,
    crisisStageMin: 2,
    build({ rng, threat }) {
      return {
        id: 'silent_crown_patrol',
        description: 'A crown patrol stands across the road, motionless and speaking only in gestures.',
        landmark: 'the silent checkpoint',
        choices: [
          {
            id: 'sneak',
            label: 'Show false travel papers (guile)',
            skill: 'guile',
            difficulty: 11,
            success: { type: 'pass', message: 'A silent hand waves you through.' },
            fail: { type: 'combat', encounter: roadCombatEncounter(rng, threat) },
          },
          {
            id: 'listen',
            label: 'Watch for independent thought (lore)',
            skill: 'lore',
            difficulty: 12,
            success: { type: 'pass', message: 'One guard fights the command long enough to point out a side path.' },
            fail: { type: 'pass', message: 'Every helm turns in perfect unison.' },
          },
          {
            id: 'fight',
            label: 'Refuse inspection',
            freeSuccess: true,
            success: { type: 'combat', encounter: roadCombatEncounter(rng, threat) },
            fail: { type: 'pass' },
          },
        ],
      };
    },
  },
  {
    id: 'speaking_crows',
    weight: 2,
    crisisStageMin: 3,
    build() {
      return {
        id: 'speaking_crows',
        description: 'Crows line the fence posts. Each repeats the last word you thought.',
        landmark: 'the black-fence roost',
        choices: [
          {
            id: 'listen',
            label: 'Think of an old prayer (lore)',
            skill: 'lore',
            difficulty: 12,
            success: { type: 'faction', faction: 'temple', delta: 1, message: 'The birds choke on a prayer older than the binding.' },
            fail: { type: 'damage', amount: 2, message: 'Your own fear returns from a hundred beaks.' },
          },
          {
            id: 'scatter',
            label: 'Scatter the flock (might)',
            skill: 'might',
            difficulty: 10,
            success: { type: 'pass', message: 'Black wings burst upward and the road falls quiet.' },
            fail: { type: 'pass', message: 'They hop aside and repeat your curse.' },
          },
          {
            id: 'hide',
            label: 'Empty your mind and pass (guile)',
            skill: 'guile',
            difficulty: 11,
            success: { type: 'pass', message: 'The crows find no word to steal.' },
            fail: { type: 'pass', message: 'One bird whispers your name all the way down the fence.' },
          },
        ],
      };
    },
  },
  {
    id: 'folded_road',
    weight: 3,
    crisisStageMin: 4,
    build() {
      return {
        id: 'folded_road',
        description: 'The road ahead folds back over itself like a strip of parchment, both horizons pointing toward the capital.',
        landmark: 'the folded road',
        choices: [
          {
            id: 'read',
            label: 'Name the true direction (lore)',
            skill: 'lore',
            difficulty: 13,
            success: { type: 'pass', message: 'You speak the older road-name and one horizon unfolds.' },
            fail: { type: 'damage', amount: 3, message: 'For an hour you walk toward yourself.' },
          },
          {
            id: 'cut',
            label: 'Cut across country (survival)',
            skill: 'survival',
            difficulty: 12,
            success: { type: 'pass', message: 'You trust slope and wind instead of the commanded road.' },
            fail: { type: 'pass', message: 'Every hedgerow returns you to the same mile.' },
          },
          {
            id: 'refuse',
            label: 'Walk backward until it breaks (guile)',
            skill: 'guile',
            difficulty: 12,
            success: { type: 'pass', message: 'The binding cannot decide where you mean to go and releases you.' },
            fail: { type: 'pass', message: 'The capital remains ahead no matter which way you face.' },
          },
        ],
      };
    },
  },
];

export function pickTravelVignette(rng: Rng, crisisStage = 0): TravelVignette {
  const eligible = TRAVEL_VIGNETTES.filter((v) => (v.crisisStageMin ?? 0) <= crisisStage);
  return pickWeighted(rng, eligible);
}
