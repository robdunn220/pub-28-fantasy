import { ScoringRules, StatLine } from './types';

/** Standard (non-PPR) scoring, keyed by Sleeper stat keys. */
export const STANDARD_SCORING: ScoringRules = {
  // Passing
  pass_yd: 0.04,
  pass_td: 4,
  pass_int: -2,
  pass_2pt: 2,
  // Rushing
  rush_yd: 0.1,
  rush_td: 6,
  rush_2pt: 2,
  // Receiving
  rec: 0,
  rec_yd: 0.1,
  rec_td: 6,
  rec_2pt: 2,
  // Misc offense
  fum_lost: -2,
  fum_rec_td: 6,
  st_td: 6,
  // Kicking
  fgm_0_19: 3,
  fgm_20_29: 3,
  fgm_30_39: 3,
  fgm_40_49: 4,
  fgm_50p: 5,
  xpm: 1,
  fgmiss: -1,
  xpmiss: -1,
  // Team defense
  sack: 1,
  int: 2,
  fum_rec: 2,
  safe: 2,
  blk_kick: 2,
  def_td: 6,
  def_st_td: 6,
  pts_allow_0: 10,
  pts_allow_1_6: 7,
  pts_allow_7_13: 4,
  pts_allow_14_20: 1,
  pts_allow_21_27: 0,
  pts_allow_28_34: -1,
  pts_allow_35p: -4,
};

/** Human labels and grouping for the commissioner scoring editor. */
export const SCORING_CATEGORIES: { group: string; keys: [string, string][] }[] = [
  { group: 'Passing', keys: [['pass_yd', 'Passing yard'], ['pass_td', 'Passing TD'], ['pass_int', 'Interception thrown'], ['pass_2pt', 'Passing 2-pt']] },
  { group: 'Rushing', keys: [['rush_yd', 'Rushing yard'], ['rush_td', 'Rushing TD'], ['rush_2pt', 'Rushing 2-pt']] },
  { group: 'Receiving', keys: [['rec', 'Reception'], ['rec_yd', 'Receiving yard'], ['rec_td', 'Receiving TD'], ['rec_2pt', 'Receiving 2-pt']] },
  { group: 'Misc', keys: [['fum_lost', 'Fumble lost'], ['fum_rec_td', 'Fumble recovery TD'], ['st_td', 'Special teams TD']] },
  {
    group: 'Kicking',
    keys: [['fgm_0_19', 'FG 0-19'], ['fgm_20_29', 'FG 20-29'], ['fgm_30_39', 'FG 30-39'], ['fgm_40_49', 'FG 40-49'], ['fgm_50p', 'FG 50+'], ['xpm', 'PAT made'], ['fgmiss', 'FG missed'], ['xpmiss', 'PAT missed']],
  },
  {
    group: 'Defense',
    keys: [
      ['sack', 'Sack'], ['int', 'Interception'], ['fum_rec', 'Fumble recovery'], ['safe', 'Safety'], ['blk_kick', 'Blocked kick'],
      ['def_td', 'Defensive TD'], ['def_st_td', 'Return TD'],
      ['pts_allow_0', 'Points allowed 0'], ['pts_allow_1_6', 'Points allowed 1-6'], ['pts_allow_7_13', 'Points allowed 7-13'],
      ['pts_allow_14_20', 'Points allowed 14-20'], ['pts_allow_21_27', 'Points allowed 21-27'], ['pts_allow_28_34', 'Points allowed 28-34'],
      ['pts_allow_35p', 'Points allowed 35+'],
    ],
  },
];

const PTS_ALLOW_BUCKETS: [number, string][] = [
  [0, 'pts_allow_0'],
  [6, 'pts_allow_1_6'],
  [13, 'pts_allow_7_13'],
  [20, 'pts_allow_14_20'],
  [27, 'pts_allow_21_27'],
  [34, 'pts_allow_28_34'],
  [Infinity, 'pts_allow_35p'],
];

/**
 * Sleeper sets a `pts_allow_*` bucket flag on actual stats, but projections only
 * carry a fractional `pts_allow`. Derive the bucket when no flag is present.
 */
function withPointsAllowedBucket(stats: StatLine): StatLine {
  if (stats['pts_allow'] === undefined) return stats;
  if (PTS_ALLOW_BUCKETS.some(([, key]) => stats[key] !== undefined)) return stats;
  const allowed = Math.round(stats['pts_allow']!);
  const bucket = PTS_ALLOW_BUCKETS.find(([max]) => allowed <= max)![1];
  return { ...stats, [bucket]: 1 };
}

/** Fantasy points for one stat line under the given rules, rounded to 2 decimals. */
export function scoreStatLine(stats: StatLine, rules: ScoringRules): number {
  const line = withPointsAllowedBucket(stats);
  let total = 0;
  for (const [key, points] of Object.entries(rules)) {
    const value = line[key];
    if (value) total += value * points;
  }
  return Math.round(total * 100) / 100;
}
