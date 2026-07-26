import type { GameState } from './GameState';
import { createRng } from '../gen/rng';
import type { Encounter, TravelEvent, WeatherId } from '../world/types';
import { roadCombatEncounter } from './monsters';
import { pickTravelVignette } from './travelVignettes';
import {
  crisisDangerStage,
  crisisLandmarks,
  crisisStage,
  roadThreatNudge,
  travelCrisisLine,
} from './crisisAtmosphere';

export { dungeonFoeEncounter } from './monsters';

const LANDMARKS = [
  'a ruined milegate half-sunk in moss',
  'a roadside shrine with melted candles',
  'a burned cart still smelling of pitch',
  'standing stones carved with worn spirals',
  'a dry well ringed by crow feathers',
  'a milestone carved with three notches',
  "a scarecrow wearing a merchant's hat",
];

export function weatherLine(weather: WeatherId): string {
  switch (weather) {
    case 'rain':
      return 'Rain needles the road and softens every footprint.';
    case 'fog':
      return 'Fog hangs low; distances lie about themselves.';
    case 'heat':
      return 'Heat shimmers above the ruts. Your mouth tastes of dust.';
    default:
      return 'The sky is clear enough to count distant chimneys.';
  }
}

export function travelFlavor(game: GameState, fromName: string, toName: string): string[] {
  const weather = game.rollWeather();
  game.player.weather = weather;
  const rng = createRng((game.world.seed + game.player.day * 31 + game.player.hour) >>> 0);
  const stage = crisisStage(game.player.story.flags);
  const landmark = rng.pick([...LANDMARKS, ...crisisLandmarks(stage)]);
  const lines = [
    `You leave ${fromName} and take the road toward ${toName}.`,
    weatherLine(weather),
    `You pass ${landmark}.`,
  ];
  const crisis = travelCrisisLine(stage, rng);
  if (crisis) lines.push(crisis);
  return lines;
}

function roadThreat(game: GameState): number {
  const pending = game.player.flags.pendingTravelSettlementId;
  if (typeof pending === 'string') {
    const target = game.world.settlements[pending];
    if (target) return target.threat;
  }
  return game.settlement?.threat ?? 1;
}

export function makeRoadEvent(game: GameState): TravelEvent | Encounter | null {
  const survival = game.skill('survival');
  const weather = game.player.weather;
  const stage = crisisStage(game.player.story.flags);
  const dangerStage = crisisDangerStage(stage);
  const threat = roadThreat(game) + roadThreatNudge(stage);
  let chance = 0.45 - survival * 0.03;
  chance += dangerStage * 0.025;
  if (weather === 'fog') chance += 0.08;
  if (weather === 'rain') chance += 0.05;
  if (weather === 'clear') chance -= 0.05;

  const rng = createRng((game.world.seed + game.player.day * 97 + game.player.hour * 13) >>> 0);
  if (!rng.chance(Math.max(0.12, Math.min(0.7, chance)))) return null;

  // ~40% pure combat, ~60% choice vignette
  if (rng.chance(0.4)) return roadCombatEncounter(rng, threat);

  const vignette = pickTravelVignette(rng, dangerStage);
  return vignette.build({ rng, threat, weather });
}

/** @deprecated — combat-only helper kept for callers */
export function makeRoadEncounter(game: GameState): Encounter | null {
  const ev = makeRoadEvent(game);
  if (!ev) return null;
  if ('hp' in ev) return ev;
  return null;
}
