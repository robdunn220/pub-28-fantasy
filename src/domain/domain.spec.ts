import { describe, expect, it } from 'vitest';
import {
  autoSlot,
  byeCount,
  chooseAutopick,
  computeStandings,
  DEFAULT_ROSTER,
  defaultPlayoffs,
  draftOrder,
  firstRound,
  generateSchedule,
  nextRound,
  RosterEntry,
  scoreStatLine,
  STANDARD_SCORING,
  starterSlotList,
  validateRoster,
} from './index';

const teams = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`);

describe('scoring', () => {
  it('scores a QB line under standard rules', () => {
    // 300 yd (12) + 2 TD (8) + 1 INT (-2) + 30 rush yd (3) = 21
    expect(scoreStatLine({ pass_yd: 300, pass_td: 2, pass_int: 1, rush_yd: 30 }, STANDARD_SCORING)).toBe(21);
  });

  it('gives no reception points in standard', () => {
    expect(scoreStatLine({ rec: 8, rec_yd: 95, rec_td: 1 }, STANDARD_SCORING)).toBe(15.5);
  });

  it('uses the points-allowed bucket flag on defenses', () => {
    // 2 sacks (2) + 1 INT (2) + 1-6 pts allowed (7) = 11
    expect(scoreStatLine({ sack: 2, int: 1, pts_allow: 3, pts_allow_1_6: 1 }, STANDARD_SCORING)).toBe(11);
  });

  it('derives the bucket from fractional projected points allowed', () => {
    expect(scoreStatLine({ pts_allow: 19.6 }, STANDARD_SCORING)).toBe(1); // rounds to 20 -> 14-20 bucket
  });

  it('applies custom rules', () => {
    expect(scoreStatLine({ rec: 5 }, { ...STANDARD_SCORING, rec: 1 })).toBe(5);
  });
});

describe('roster', () => {
  it('has 9 starters in the default layout', () => {
    expect(starterSlotList(DEFAULT_ROSTER)).toEqual(['QB', 'RB', 'RB', 'WR', 'WR', 'TE', 'FLEX', 'K', 'DEF']);
  });

  it('fills starters, then FLEX, then bench', () => {
    const r: RosterEntry[] = [
      { playerId: 'a', position: 'RB', slot: 'RB' },
      { playerId: 'b', position: 'RB', slot: 'RB' },
    ];
    expect(autoSlot(r, 'RB', DEFAULT_ROSTER)).toBe('FLEX');
    r.push({ playerId: 'c', position: 'RB', slot: 'FLEX' });
    expect(autoSlot(r, 'RB', DEFAULT_ROSTER)).toBe('BN');
    expect(autoSlot(r, 'QB', DEFAULT_ROSTER)).toBe('QB');
  });

  it('rejects ineligible slots and healthy IR players', () => {
    const errors = validateRoster(
      [
        { playerId: 'k', position: 'K', slot: 'FLEX' },
        { playerId: 'h', position: 'WR', slot: 'IR', injuryStatus: null },
      ],
      DEFAULT_ROSTER,
    );
    expect(errors).toHaveLength(2);
    expect(validateRoster([{ playerId: 'i', position: 'WR', slot: 'IR', injuryStatus: 'IR' }], DEFAULT_ROSTER)).toEqual([]);
  });

  it('returns null when the active roster is full', () => {
    const full: RosterEntry[] = Array.from({ length: 15 }, (_, i) => ({ playerId: `p${i}`, position: 'WR', slot: 'BN' }));
    expect(autoSlot(full, 'WR', DEFAULT_ROSTER)).toBeNull();
  });
});

describe('schedule', () => {
  for (const n of [8, 9, 10, 11, 12, 14, 16]) {
    it(`builds a valid 14-week schedule for ${n} teams`, () => {
      const ids = teams(n);
      const games = generateSchedule(ids, 14);
      const opponents = new Map(ids.map((id) => [id, new Map<string, number>()]));
      for (let w = 1; w <= 14; w++) {
        const week = games.filter((g) => g.week === w);
        const seen = week.flatMap((g) => [g.home, g.away].filter(Boolean));
        expect(new Set(seen).size).toBe(seen.length); // no team twice in a week
        expect(seen.length).toBe(n); // odd counts include the bye team
        expect(week.filter((g) => g.away === null)).toHaveLength(n % 2);
        for (const g of week) {
          expect(g.home).not.toBe(g.away);
          if (!g.away) continue;
          const h = opponents.get(g.home)!;
          h.set(g.away, (h.get(g.away) ?? 0) + 1);
          const a = opponents.get(g.away)!;
          a.set(g.home, (a.get(g.home) ?? 0) + 1);
        }
      }
      // Opponents are spread evenly: nobody plays anyone more than twice,
      // and with 14+ teams nobody repeats an opponent.
      for (const m of opponents.values()) {
        const counts = [...m.values()];
        expect(Math.max(...counts)).toBeLessThanOrEqual(n >= 15 ? 1 : 2);
        if (n >= 15) expect(counts.length).toBe(14);
      }
    });
  }

  it('flips home and away on the second cycle', () => {
    const games = generateSchedule(teams(8), 14);
    const w1 = games.filter((g) => g.week === 1);
    const w8 = games.filter((g) => g.week === 8);
    expect(w8.map((g) => [g.away, g.home])).toEqual(w1.map((g) => [g.home, g.away]));
  });

  it('balances home games', () => {
    const games = generateSchedule(teams(12), 14);
    for (const id of teams(12)) {
      const home = games.filter((g) => g.home === id).length;
      expect(home).toBeGreaterThanOrEqual(5);
      expect(home).toBeLessThanOrEqual(9);
    }
  });
});

describe('draft', () => {
  it('reverses even rounds in a snake draft', () => {
    const order = draftOrder(['a', 'b', 'c'], 3);
    expect(order.map((s) => s.teamId).join('')).toBe('abccbaabc');
    expect(order[3]).toMatchObject({ overall: 4, round: 2, pickInRound: 1, teamId: 'c' });
  });

  it('builds 15 rounds x 12 teams = 180 picks', () => {
    expect(draftOrder(teams(12), 15)).toHaveLength(180);
  });

  it('autopicks from the queue first, then best ranked at a needed position', () => {
    const avail = [
      { playerId: 'qb', position: 'QB', rank: 1 },
      { playerId: 'rb', position: 'RB', rank: 2 },
      { playerId: 'k', position: 'K', rank: 150 },
    ];
    expect(chooseAutopick(avail, ['gone', 'k'], new Set(['RB']))?.playerId).toBe('k');
    expect(chooseAutopick(avail, [], new Set(['RB']))?.playerId).toBe('rb');
    expect(chooseAutopick(avail, [], new Set())?.playerId).toBe('qb');
  });
});

describe('standings', () => {
  it('ranks by record, then points for, then head-to-head', () => {
    const rows = computeStandings(
      ['a', 'b', 'c'],
      [
        { week: 1, homeTeamId: 'a', awayTeamId: 'b', homePoints: 100, awayPoints: 90 },
        { week: 2, homeTeamId: 'b', awayTeamId: 'c', homePoints: 120, awayPoints: 80 },
        { week: 3, homeTeamId: 'c', awayTeamId: 'a', homePoints: 110, awayPoints: 100 },
      ],
    );
    // Everyone 1-1; PF: a=200, b=210, c=190
    expect(rows.map((r) => r.teamId)).toEqual(['b', 'a', 'c']);
    expect(rows[0]).toMatchObject({ wins: 1, losses: 1, pointsFor: 210, pointsAgainst: 180, streak: 'W1', rank: 1 });
    expect(rows[1].streak).toBe('L1');
  });

  it('breaks exact PF ties by head-to-head', () => {
    const rows = computeStandings(
      ['a', 'b'],
      [
        { week: 1, homeTeamId: 'a', awayTeamId: 'b', homePoints: 90, awayPoints: 100 },
        { week: 2, homeTeamId: 'a', awayTeamId: 'b', homePoints: 110, awayPoints: 100 },
        { week: 3, homeTeamId: 'b', awayTeamId: 'a', homePoints: 100, awayPoints: 100 },
      ],
    );
    expect(rows.map((r) => r.teamId)).toEqual(['a', 'b']); // tied 1-1-1, PF 300 each, h2h net 0 -> stable
  });
});

describe('playoffs', () => {
  it('uses 6 teams with 2 byes for a 12-team league', () => {
    const s = defaultPlayoffs(12);
    expect(s).toMatchObject({ teams: 6, startWeek: 15 });
    expect(byeCount(6)).toBe(2);
    expect(firstRound(s).map((g) => [g.highSeed, g.lowSeed])).toEqual([
      [3, 6],
      [4, 5],
    ]);
  });

  it('reseeds so the top seed plays the lowest remaining seed', () => {
    const s = defaultPlayoffs(12);
    // 6 upsets 3, 4 beats 5 -> alive: 1, 2, 4, 6
    const semis = nextRound(s, 2, [1, 2, 6, 4]);
    expect(semis.map((g) => [g.highSeed, g.lowSeed, g.week])).toEqual([
      [1, 6, 16],
      [2, 4, 16],
    ]);
  });

  it('keeps bracket position without reseeding', () => {
    const s = { ...defaultPlayoffs(12), reseed: false };
    const [g36, g45] = firstRound(s);
    const semis = nextRound(s, 2, [1, 2, 3, 4], [
      { game: g36, winnerSeed: 3 },
      { game: g45, winnerSeed: 4 },
    ]);
    expect(semis.map((g) => [g.highSeed, g.lowSeed])).toEqual([
      [1, 4],
      [2, 3],
    ]);
  });

  it('uses 4 teams for 8-9 team leagues', () => {
    expect(defaultPlayoffs(8).teams).toBe(4);
    expect(byeCount(4)).toBe(0);
    expect(firstRound(defaultPlayoffs(8)).map((g) => [g.highSeed, g.lowSeed])).toEqual([
      [1, 4],
      [2, 3],
    ]);
  });
});
