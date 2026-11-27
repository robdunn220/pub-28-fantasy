import { Position, RosterSettings, SLOT_ELIGIBILITY, Slot, STARTER_SLOTS, StarterSlot } from './types';

export const DEFAULT_ROSTER: RosterSettings = {
  starters: { QB: 1, RB: 2, WR: 2, TE: 1, FLEX: 1, K: 1, DEF: 1 },
  bench: 6,
  ir: 1,
};

/** Injury designations that allow a player onto IR. */
export const IR_ELIGIBLE_STATUSES = ['IR', 'Out', 'PUP', 'Sus', 'NFI', 'COV', 'DNR'];

export interface RosterEntry {
  playerId: string;
  position: Position;
  slot: Slot;
  injuryStatus?: string | null;
}

export function starterCount(settings: RosterSettings): number {
  return STARTER_SLOTS.reduce((n, s) => n + settings.starters[s], 0);
}

/** Roster size excluding IR (IR does not count against the limit). */
export function activeRosterSize(settings: RosterSettings): number {
  return starterCount(settings) + settings.bench;
}

/** Ordered list of starter slots, e.g. [QB, RB, RB, WR, WR, TE, FLEX, K, DEF]. */
export function starterSlotList(settings: RosterSettings): StarterSlot[] {
  return STARTER_SLOTS.flatMap((s) => Array<StarterSlot>(settings.starters[s]).fill(s));
}

export function canPlaySlot(position: Position, slot: Slot, injuryStatus?: string | null): boolean {
  if (slot === 'BN') return true;
  if (slot === 'IR') return !!injuryStatus && IR_ELIGIBLE_STATUSES.includes(injuryStatus);
  return SLOT_ELIGIBILITY[slot].includes(position);
}

/** Returns human-readable problems with a roster; empty means valid. */
export function validateRoster(entries: RosterEntry[], settings: RosterSettings): string[] {
  const errors: string[] = [];
  const counts = new Map<Slot, number>();
  for (const e of entries) {
    counts.set(e.slot, (counts.get(e.slot) ?? 0) + 1);
    if (!canPlaySlot(e.position, e.slot, e.injuryStatus)) {
      errors.push(`${e.playerId} (${e.position}) cannot play ${e.slot}`);
    }
  }
  for (const slot of STARTER_SLOTS) {
    if ((counts.get(slot) ?? 0) > settings.starters[slot]) errors.push(`Too many players at ${slot}`);
  }
  if ((counts.get('IR') ?? 0) > settings.ir) errors.push('Too many players on IR');
  const active = entries.filter((e) => e.slot !== 'IR').length;
  if (active > activeRosterSize(settings)) errors.push(`Roster has ${active} players; limit is ${activeRosterSize(settings)}`);
  return errors;
}

/**
 * Place a newly acquired player: the first open eligible starter slot, else bench.
 * Returns null if the roster is full.
 */
export function autoSlot(entries: RosterEntry[], position: Position, settings: RosterSettings): Slot | null {
  const active = entries.filter((e) => e.slot !== 'IR').length;
  if (active >= activeRosterSize(settings)) return null;
  const used = new Map<Slot, number>();
  for (const e of entries) used.set(e.slot, (used.get(e.slot) ?? 0) + 1);
  for (const slot of STARTER_SLOTS) {
    if (slot === 'FLEX') continue;
    if (SLOT_ELIGIBILITY[slot].includes(position) && (used.get(slot) ?? 0) < settings.starters[slot]) return slot;
  }
  if (SLOT_ELIGIBILITY.FLEX.includes(position) && (used.get('FLEX') ?? 0) < settings.starters.FLEX) return 'FLEX';
  return 'BN';
}
