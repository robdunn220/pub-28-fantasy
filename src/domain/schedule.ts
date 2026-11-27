export interface ScheduledGame {
  week: number;
  /** Team ids; `away` is null when `home` has a bye (odd team counts). */
  home: string;
  away: string | null;
}

/**
 * Round-robin rounds via the circle method: team 0 stays fixed and the rest rotate.
 * Odd team counts get a bye placeholder (null).
 */
export function roundRobinRounds(teamIds: string[]): [string | null, string | null][][] {
  const teams: (string | null)[] = [...teamIds];
  if (teams.length % 2 === 1) teams.push(null);
  const n = teams.length;
  const rounds: [string | null, string | null][][] = [];
  let rotation = teams.slice(1);
  for (let r = 0; r < n - 1; r++) {
    const lineup = [teams[0], ...rotation];
    const pairs: [string | null, string | null][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = lineup[i];
      const b = lineup[n - 1 - i];
      // Alternate home/away by round so the fixed team doesn't always host.
      pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    rounds.push(pairs);
    rotation = [rotation[rotation.length - 1], ...rotation.slice(0, -1)];
  }
  return rounds;
}

/**
 * Regular-season schedule. With N teams there are N-1 unique rounds (N for odd N);
 * fewer than `weeks` rounds repeat the cycle with home/away flipped, more are truncated.
 */
export function generateSchedule(teamIds: string[], weeks = 14): ScheduledGame[] {
  if (teamIds.length < 2) throw new Error('Need at least 2 teams');
  const rounds = roundRobinRounds(teamIds);
  const games: ScheduledGame[] = [];
  for (let w = 0; w < weeks; w++) {
    const cycle = Math.floor(w / rounds.length);
    for (const [a, b] of rounds[w % rounds.length]) {
      let [home, away] = cycle % 2 === 0 ? [a, b] : [b, a];
      if (home === null) [home, away] = [away, null];
      if (home === null) continue;
      games.push({ week: w + 1, home, away });
    }
  }
  return games;
}
