import type { FactionId, GuildProgress } from '../world/types';

export const FACTION_IDS: FactionId[] = [
  'roadwardens',
  'merchants',
  'temple',
  'thieves',
  'hearth',
];

export interface GuildDef {
  id: FactionId;
  name: string;
  description: string;
  /** Display names for ranks 0–4. */
  rankNames: string[];
  /**
   * Jobs completed required to be eligible for each rank (index = rank).
   * Rank 0/1 use 0; joining grants rank 1.
   */
  promotionJobs: number[];
  /** Minimum standing required for each rank (index = rank). */
  promotionStanding: number[];
}

export const GUILD_DEFS: Record<FactionId, GuildDef> = {
  roadwardens: {
    id: 'roadwardens',
    name: "Roadwardens' Charter",
    description: 'Licensed delvers, escorts, and ruin-clearers who keep the roads honest.',
    rankNames: ['Outsider', 'Initiate', 'Warrant', 'Marshal', 'Charter Officer'],
    promotionJobs: [0, 0, 2, 5, 9],
    promotionStanding: [0, 0, 5, 15, 30],
  },
  merchants: {
    id: 'merchants',
    name: 'Ledger Circle',
    description: 'Coin, caravan contracts, and the quiet politics of bread.',
    rankNames: ['Outsider', 'Clerk', 'Factor', 'Partner', 'Circle Elder'],
    promotionJobs: [0, 0, 2, 5, 9],
    promotionStanding: [0, 0, 5, 15, 30],
  },
  temple: {
    id: 'temple',
    name: 'Sunburst Temple',
    description: 'Healers, archivists, and keepers of oaths — for good or ill.',
    rankNames: ['Outsider', 'Novice', 'Acolyte', 'Vowkeeper', 'Sunwarden'],
    promotionJobs: [0, 0, 2, 5, 9],
    promotionStanding: [0, 0, 5, 15, 30],
  },
  thieves: {
    id: 'thieves',
    name: 'Night Market',
    description: 'Off-books trade, locked doors, and people who never signed.',
    rankNames: ['Outsider', 'Runner', 'Fence', 'Shadow', 'Market Voice'],
    promotionJobs: [0, 0, 2, 5, 9],
    promotionStanding: [0, 0, 5, 15, 30],
  },
  hearth: {
    id: 'hearth',
    name: 'Hearth League',
    description: 'Workers, inn circles, and mutual aid for ordinary Iliath.',
    rankNames: ['Outsider', 'Guest', 'Lodge Kin', 'Steward', 'Hearthward'],
    promotionJobs: [0, 0, 2, 5, 9],
    promotionStanding: [0, 0, 3, 12, 25],
  },
};

export function emptyGuildProgress(): GuildProgress {
  return { joined: false, rank: 0, completedJobs: 0 };
}

export function defaultFactionStanding(): Record<FactionId, number> {
  return {
    merchants: 0,
    temple: 0,
    thieves: 0,
    roadwardens: 0,
    hearth: 0,
  };
}

export function defaultGuildProgress(): Record<FactionId, GuildProgress> {
  return {
    merchants: emptyGuildProgress(),
    temple: emptyGuildProgress(),
    thieves: emptyGuildProgress(),
    roadwardens: emptyGuildProgress(),
    hearth: emptyGuildProgress(),
  };
}

export function worldFactionTable(): Record<
  FactionId,
  { id: FactionId; name: string; description: string }
> {
  const out = {} as Record<FactionId, { id: FactionId; name: string; description: string }>;
  for (const id of FACTION_IDS) {
    const def = GUILD_DEFS[id];
    out[id] = { id, name: def.name, description: def.description };
  }
  return out;
}

export function rankName(guildId: FactionId, rank: number): string {
  const names = GUILD_DEFS[guildId].rankNames;
  return names[Math.max(0, Math.min(names.length - 1, rank))] ?? 'Outsider';
}

export function canPromote(
  guildId: FactionId,
  progress: GuildProgress,
  standing: number,
): { ok: true; nextRank: number } | { ok: false; reason: string } {
  const def = GUILD_DEFS[guildId];
  if (!progress.joined) return { ok: false, reason: 'You have not joined this guild.' };
  if (progress.rank >= 4) return { ok: false, reason: 'You already hold the highest rank.' };
  const next = progress.rank + 1;
  const jobsNeed = def.promotionJobs[next] ?? 0;
  const standNeed = def.promotionStanding[next] ?? 0;
  if (progress.completedJobs < jobsNeed) {
    return {
      ok: false,
      reason: `Need ${jobsNeed} completed jobs (have ${progress.completedJobs}).`,
    };
  }
  if (standing < standNeed) {
    return {
      ok: false,
      reason: `Need standing ${standNeed} with ${def.name} (have ${standing}).`,
    };
  }
  return { ok: true, nextRank: next };
}
