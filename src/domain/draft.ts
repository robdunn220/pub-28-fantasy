import { DraftType } from './types';

export interface DraftSlot {
  /** 1-based overall pick number. */
  overall: number;
  round: number;
  /** 1-based pick within the round. */
  pickInRound: number;
  teamId: string;
}

/** Full pick order. Snake reverses every even round. */
export function draftOrder(teamOrder: string[], rounds: number, type: DraftType = 'snake'): DraftSlot[] {
  const slots: DraftSlot[] = [];
  const n = teamOrder.length;
  for (let r = 1; r <= rounds; r++) {
    const order = type === 'snake' && r % 2 === 0 ? [...teamOrder].reverse() : teamOrder;
    order.forEach((teamId, i) => slots.push({ overall: (r - 1) * n + i + 1, round: r, pickInRound: i + 1, teamId }));
  }
  return slots;
}

/** Fisher–Yates shuffle for randomizing draft order. */
export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface AutopickCandidate {
  playerId: string;
  position: string;
  rank: number | null;
}

/**
 * Autopick: first queued player still available, else the best-ranked available
 * player at a position the team still needs (falls back to best overall).
 */
export function chooseAutopick(
  available: AutopickCandidate[],
  queue: string[],
  neededPositions: Set<string>,
): AutopickCandidate | null {
  const byId = new Map(available.map((p) => [p.playerId, p]));
  for (const id of queue) {
    const p = byId.get(id);
    if (p) return p;
  }
  const ranked = [...available].sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity));
  return ranked.find((p) => neededPositions.has(p.position)) ?? ranked[0] ?? null;
}
