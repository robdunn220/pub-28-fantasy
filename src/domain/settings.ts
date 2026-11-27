import { defaultPlayoffs } from './playoffs';
import { DEFAULT_ROSTER } from './roster';
import { STANDARD_SCORING } from './scoring';
import { LeagueSettings } from './types';

export function defaultLeagueSettings(teamCount = 12): LeagueSettings {
  return {
    teamCount,
    roster: structuredClone(DEFAULT_ROSTER),
    scoring: { ...STANDARD_SCORING },
    draft: { type: 'snake', rounds: 15, pickSeconds: 90 },
    regularSeasonWeeks: 14,
    playoffs: defaultPlayoffs(teamCount, 14),
    // Waivers run Wednesday (3) at 3am ET; dropped players clear after 2 days.
    waivers: { type: 'reverse_standings', clearDays: 2, processDay: 3, processHourEt: 3 },
    trades: { review: 'commissioner', reviewHours: 24, vetoVotesNeeded: 4, deadlineWeek: 11 },
  };
}
