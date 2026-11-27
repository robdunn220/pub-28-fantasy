import { LeagueSettings } from '../domain';
import { ApiError, db, must } from './supabase';

export interface LeagueRow {
  id: string;
  name: string;
  season: number;
  settings: LeagueSettings;
  current_week: number;
}

/** The single league this deployment hosts. */
export async function getLeague(): Promise<LeagueRow> {
  const league = must(await db().from('league').select('*').limit(1).maybeSingle());
  if (!league) throw new ApiError(404, 'League has not been set up yet');
  return league as LeagueRow;
}

export async function logActivity(leagueId: string, kind: string, message: string, data?: unknown) {
  must(await db().from('activity').insert({ league_id: leagueId, kind, message, data }));
}
