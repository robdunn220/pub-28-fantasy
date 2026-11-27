export interface MatchupResult {
  week: number;
  homeTeamId: string;
  awayTeamId: string | null;
  homePoints: number;
  awayPoints: number;
}

export interface StandingRow {
  teamId: string;
  wins: number;
  losses: number;
  ties: number;
  pointsFor: number;
  pointsAgainst: number;
  /** e.g. "W3" or "L1"; empty before any games. */
  streak: string;
  rank: number;
}

export function winPct(r: Pick<StandingRow, 'wins' | 'losses' | 'ties'>): number {
  const games = r.wins + r.losses + r.ties;
  return games === 0 ? 0 : (r.wins + r.ties / 2) / games;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Standings from completed regular-season matchups.
 * Order: win %, then points for, then head-to-head win % among tied teams.
 */
export function computeStandings(teamIds: string[], results: MatchupResult[]): StandingRow[] {
  const rows = new Map<string, StandingRow>(
    teamIds.map((id) => [id, { teamId: id, wins: 0, losses: 0, ties: 0, pointsFor: 0, pointsAgainst: 0, streak: '', rank: 0 }]),
  );
  const outcomes = new Map<string, ('W' | 'L' | 'T')[]>(teamIds.map((id) => [id, []]));
  const h2h = new Map<string, number>(); // "a|b" -> net wins of a over b

  for (const m of [...results].sort((a, b) => a.week - b.week)) {
    if (!m.awayTeamId) continue;
    const home = rows.get(m.homeTeamId);
    const away = rows.get(m.awayTeamId);
    if (!home || !away) continue;
    home.pointsFor += m.homePoints;
    home.pointsAgainst += m.awayPoints;
    away.pointsFor += m.awayPoints;
    away.pointsAgainst += m.homePoints;
    const diff = m.homePoints - m.awayPoints;
    const [h, a] = diff > 0 ? (['W', 'L'] as const) : diff < 0 ? (['L', 'W'] as const) : (['T', 'T'] as const);
    for (const [row, o] of [[home, h], [away, a]] as const) {
      if (o === 'W') row.wins++;
      else if (o === 'L') row.losses++;
      else row.ties++;
    }
    outcomes.get(home.teamId)!.push(h);
    outcomes.get(away.teamId)!.push(a);
    const sign = Math.sign(diff);
    h2h.set(`${home.teamId}|${away.teamId}`, (h2h.get(`${home.teamId}|${away.teamId}`) ?? 0) + sign);
    h2h.set(`${away.teamId}|${home.teamId}`, (h2h.get(`${away.teamId}|${home.teamId}`) ?? 0) - sign);
  }

  for (const row of rows.values()) {
    row.pointsFor = round2(row.pointsFor);
    row.pointsAgainst = round2(row.pointsAgainst);
    const list = outcomes.get(row.teamId)!;
    if (list.length) {
      const last = list[list.length - 1];
      let n = 0;
      for (let i = list.length - 1; i >= 0 && list[i] === last; i--) n++;
      row.streak = `${last}${n}`;
    }
  }

  const sorted = [...rows.values()].sort(
    (a, b) =>
      winPct(b) - winPct(a) ||
      b.pointsFor - a.pointsFor ||
      (h2h.get(`${b.teamId}|${a.teamId}`) ?? 0) - (h2h.get(`${a.teamId}|${b.teamId}`) ?? 0),
  );
  sorted.forEach((r, i) => (r.rank = i + 1));
  return sorted;
}
