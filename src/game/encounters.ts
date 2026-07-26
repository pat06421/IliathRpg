import type { Encounter } from '../world/types';
import type { GameState } from './GameState';
import { createRng } from '../gen/rng';
import { scaleEncounter } from './progression';

export { travelFlavor, makeRoadEvent, dungeonFoeEncounter, makeRoadEncounter } from './travelEvents';

/** Legacy combat-only road roll (thin wrapper). */
export function legacyRoadCombat(game: GameState): Encounter | null {
  const rng = createRng((game.world.seed + game.player.day * 97 + game.player.hour * 13) >>> 0);
  if (!rng.chance(0.35)) return null;
  return scaleEncounter({
    name: 'highway brigand',
    description: 'A masked figure steps from the brush, blade drawn.',
    tag: 'bandit',
    hp: 12,
    damage: 4,
    gold: rng.int(8, 20),
    fleeChance: 0.55,
  }, game.settlement?.threat ?? 1);
}
