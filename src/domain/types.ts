export const POSITIONS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'] as const;
export type Position = (typeof POSITIONS)[number];

export const STARTER_SLOTS = ['QB', 'RB', 'WR', 'TE', 'FLEX', 'K', 'DEF'] as const;
export type StarterSlot = (typeof STARTER_SLOTS)[number];
export type Slot = StarterSlot | 'BN' | 'IR';

/** Which positions may fill each starter slot. */
export const SLOT_ELIGIBILITY: Record<StarterSlot, readonly Position[]> = {
  QB: ['QB'],
  RB: ['RB'],
  WR: ['WR'],
  TE: ['TE'],
  FLEX: ['RB', 'WR', 'TE'],
  K: ['K'],
  DEF: ['DEF'],
};

export interface RosterSettings {
  starters: Record<StarterSlot, number>;
  bench: number;
  ir: number;
}

/** Points per unit of each raw Sleeper stat key (e.g. `pass_yd`, `rec`, `fgm_40_49`). */
export type ScoringRules = Record<string, number>;

/** Raw stat line keyed by Sleeper stat key. */
export type StatLine = Record<string, number | undefined>;

export type DraftType = 'snake' | 'linear';

export interface PlayoffSettings {
  /** Number of playoff teams: 4, 6 or 8. */
  teams: 4 | 6 | 8;
  /** First playoff week (regular season is weeks 1..startWeek-1). */
  startWeek: number;
  /** Re-seed after each round so the top seed plays the lowest remaining seed. */
  reseed: boolean;
  thirdPlaceGame: boolean;
}

export type WaiverType = 'reverse_standings';
export type TradeReview = 'commissioner' | 'league_vote' | 'none';

export interface LeagueSettings {
  teamCount: number;
  roster: RosterSettings;
  scoring: ScoringRules;
  draft: { type: DraftType; rounds: number; pickSeconds: number };
  regularSeasonWeeks: number;
  playoffs: PlayoffSettings;
  waivers: { type: WaiverType; clearDays: number; processDay: number; processHourEt: number };
  trades: { review: TradeReview; reviewHours: number; vetoVotesNeeded: number; deadlineWeek: number };
}
