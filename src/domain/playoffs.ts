import { PlayoffSettings } from './types';

/** Default playoff format for a league size. */
export function defaultPlayoffs(teamCount: number, regularSeasonWeeks = 14): PlayoffSettings {
  const teams = teamCount <= 9 ? 4 : 6;
  return { teams, startWeek: regularSeasonWeeks + 1, reseed: true, thirdPlaceGame: true };
}

/** Number of top seeds that get a first-round bye (6 teams -> 2; 4 or 8 -> 0). */
export function byeCount(playoffTeams: number): number {
  let size = 1;
  while (size < playoffTeams) size *= 2;
  return size - playoffTeams;
}

export function playoffRounds(playoffTeams: number): number {
  return Math.ceil(Math.log2(playoffTeams));
}

export interface PlayoffGame {
  week: number;
  round: number;
  /** 'winners' = championship path; 'third' = 3rd-place game. */
  bracket: 'winners' | 'third';
  highSeed: number;
  lowSeed: number;
}

/** First-round games, e.g. 6 teams -> [3v6, 4v5]; seeds 1-2 sit out. */
export function firstRound(settings: PlayoffSettings): PlayoffGame[] {
  const byes = byeCount(settings.teams);
  const seeds = Array.from({ length: settings.teams - byes }, (_, i) => byes + i + 1);
  const games: PlayoffGame[] = [];
  while (seeds.length) {
    games.push({ week: settings.startWeek, round: 1, bracket: 'winners', highSeed: seeds.shift()!, lowSeed: seeds.pop()! });
  }
  return games;
}

/**
 * Next round from the seeds still alive (bye teams + previous winners).
 * With reseeding the best seed plays the worst; without, bracket position is kept.
 */
export function nextRound(
  settings: PlayoffSettings,
  round: number,
  aliveSeeds: number[],
  previousGames: { game: PlayoffGame; winnerSeed: number }[] = [],
): PlayoffGame[] {
  const week = settings.startWeek + round - 1;
  const games: PlayoffGame[] = [];
  if (settings.reseed || previousGames.length === 0) {
    const seeds = [...aliveSeeds].sort((a, b) => a - b);
    while (seeds.length > 1) {
      games.push({ week, round, bracket: 'winners', highSeed: seeds.shift()!, lowSeed: seeds.pop()! });
    }
  } else {
    // Fixed bracket: pair winners in the order their games were listed, byes first.
    const byes = byeCount(settings.teams);
    const pool = [...Array.from({ length: round === 2 ? byes : 0 }, (_, i) => i + 1), ...previousGames.map((g) => g.winnerSeed)];
    const half = pool.length / 2;
    for (let i = 0; i < half; i++) {
      const [a, b] = [pool[i], pool[pool.length - 1 - i]];
      games.push({ week, round, bracket: 'winners', highSeed: Math.min(a, b), lowSeed: Math.max(a, b) });
    }
  }
  return games;
}

/** 3rd-place game between the two semifinal losers. */
export function thirdPlaceGame(settings: PlayoffSettings, semifinalLoserSeeds: [number, number]): PlayoffGame {
  const [a, b] = semifinalLoserSeeds;
  return {
    week: settings.startWeek + playoffRounds(settings.teams) - 1,
    round: playoffRounds(settings.teams),
    bracket: 'third',
    highSeed: Math.min(a, b),
    lowSeed: Math.max(a, b),
  };
}
