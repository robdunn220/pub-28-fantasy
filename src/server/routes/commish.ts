import { Router } from 'express';
import { defaultLeagueSettings, defaultPlayoffs, generateSchedule, LeagueSettings, shuffle } from '../../domain';
import { handle } from '../http';
import { requireCommissioner } from '../auth';
import { env } from '../env';
import { ApiError, db, must } from '../supabase';
import { getLeague, logActivity } from '../league';

export function commishRouter(): Router {
  const r = Router();
  r.use(requireCommissioner);

  /** One-time league creation with placeholder teams and a scheduled draft. */
  r.post(
    '/setup',
    handle(async (req, res) => {
      const existing = must(await db().from('league').select('id').limit(1));
      if (existing.length) throw new ApiError(409, 'League already exists');
      const teamCount = Number(req.body?.teamCount ?? 12);
      assertTeamCount(teamCount);
      const name = String(req.body?.name ?? 'Pub 28 Fantasy').slice(0, 60);
      const season = Number(req.body?.season ?? new Date().getFullYear());
      const settings = defaultLeagueSettings(teamCount);

      const league = must(await db().from('league').insert({ name, season, settings }).select().single());
      const teams = Array.from({ length: teamCount }, (_, i) => ({
        league_id: league.id,
        name: `Team ${i + 1}`,
        abbrev: `T${i + 1}`,
        draft_slot: i + 1,
        waiver_priority: teamCount - i,
        owner_id: i === 0 ? req.caller!.id : null,
      }));
      must(await db().from('team').insert(teams));
      must(
        await db()
          .from('draft')
          .insert({ league_id: league.id, rounds: settings.draft.rounds, pick_seconds: settings.draft.pickSeconds }),
      );
      await logActivity(league.id, 'system', `${name} was created with ${teamCount} teams`);
      res.json(league);
    }),
  );

  /** Merge a partial settings object into the league settings. */
  r.patch(
    '/settings',
    handle(async (req, res) => {
      const league = await getLeague();
      const patch = (req.body ?? {}) as Partial<LeagueSettings> & { name?: string };
      const settings: LeagueSettings = { ...league.settings, ...patch };
      delete (settings as Partial<LeagueSettings> & { name?: string }).name;
      if (patch.teamCount !== undefined && patch.teamCount !== league.settings.teamCount) {
        assertTeamCount(patch.teamCount);
        await resizeTeams(league.id, league.settings.teamCount, patch.teamCount);
        if (!patch.playoffs) settings.playoffs = defaultPlayoffs(patch.teamCount, settings.regularSeasonWeeks);
      }
      validateSettings(settings);
      const update: Record<string, unknown> = { settings };
      if (patch.name) update['name'] = String(patch.name).slice(0, 60);
      const saved = must(await db().from('league').update(update).eq('id', league.id).select().single());
      await logActivity(league.id, 'commish', 'The commissioner updated league settings');
      res.json(saved);
    }),
  );

  /** Edit a team: name, abbreviation, logo, owner, lock, waiver priority, draft slot. */
  r.patch(
    '/teams/:id',
    handle(async (req, res) => {
      const allowed = ['name', 'abbrev', 'logo_url', 'owner_id', 'locked', 'waiver_priority', 'draft_slot'];
      const update = Object.fromEntries(Object.entries(req.body ?? {}).filter(([k]) => allowed.includes(k)));
      if (!Object.keys(update).length) throw new ApiError(400, 'Nothing to update');
      const team = must(await db().from('team').update(update).eq('id', req.params['id']).select().single());
      res.json(team);
    }),
  );

  /** Invite a member by email and optionally assign them to a team. */
  r.post(
    '/invite',
    handle(async (req, res) => {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new ApiError(400, 'Enter a valid email');
      let profile = must(await db().from('profile').select('id').eq('email', email).maybeSingle());
      if (!profile) {
        const { data, error } = await db().auth.admin.inviteUserByEmail(email, { redirectTo: `${env.siteUrl}/login` });
        if (error) throw new ApiError(400, error.message);
        profile = { id: data.user.id };
      }
      if (req.body?.teamId) {
        must(await db().from('team').update({ owner_id: profile.id }).eq('id', req.body.teamId));
      }
      res.json({ ok: true, profileId: profile.id });
    }),
  );

  /** Randomize draft order (slots 1..N). */
  r.post(
    '/draft/randomize',
    handle(async (_req, res) => {
      const league = await getLeague();
      const teams = must(await db().from('team').select('id').eq('league_id', league.id));
      const order = shuffle(teams.map((t) => t.id));
      // Clear first to avoid the unique (league_id, draft_slot) constraint mid-update.
      must(await db().from('team').update({ draft_slot: null }).eq('league_id', league.id));
      for (const [i, id] of order.entries()) {
        must(await db().from('team').update({ draft_slot: i + 1 }).eq('id', id));
      }
      res.json({ order });
    }),
  );

  /** (Re)generate the regular-season schedule. Refuses once week 1 has scores. */
  r.post(
    '/schedule/generate',
    handle(async (_req, res) => {
      const league = await getLeague();
      const started = must(
        await db().from('matchup').select('id').eq('league_id', league.id).eq('is_final', true).limit(1),
      );
      if (started.length) throw new ApiError(409, 'Season has started; edit individual matchups instead');
      const teams = must(await db().from('team').select('id').eq('league_id', league.id).order('draft_slot'));
      const games = generateSchedule(
        shuffle(teams.map((t) => t.id)),
        league.settings.regularSeasonWeeks,
      );
      must(await db().from('matchup').delete().eq('league_id', league.id).is('playoff_round', null));
      must(
        await db()
          .from('matchup')
          .insert(games.map((g) => ({ league_id: league.id, week: g.week, home_team_id: g.home, away_team_id: g.away }))),
      );
      await logActivity(league.id, 'commish', 'The regular-season schedule was generated');
      res.json({ games: games.length });
    }),
  );

  return r;
}

function assertTeamCount(n: number) {
  if (!Number.isInteger(n) || n < 8 || n > 16) throw new ApiError(400, 'Leagues have 8 to 16 teams');
}

function validateSettings(s: LeagueSettings) {
  if (s.draft.rounds < 1 || s.draft.rounds > 30) throw new ApiError(400, 'Draft rounds must be 1-30');
  if (![4, 6, 8].includes(s.playoffs.teams)) throw new ApiError(400, 'Playoff teams must be 4, 6 or 8');
  if (s.playoffs.teams > s.teamCount) throw new ApiError(400, 'More playoff teams than league teams');
  for (const [k, v] of Object.entries(s.scoring)) {
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new ApiError(400, `Invalid scoring value for ${k}`);
  }
}

/** Add placeholder teams or remove the highest-slot unowned teams. */
async function resizeTeams(leagueId: string, from: number, to: number) {
  const draft = must(await db().from('draft').select('status').eq('league_id', leagueId).single());
  if (draft.status !== 'scheduled') throw new ApiError(409, 'Team count is locked once the draft starts');
  if (to > from) {
    const teams = must(await db().from('team').select('draft_slot').eq('league_id', leagueId));
    const used = new Set(teams.map((t) => t.draft_slot));
    const free = Array.from({ length: 16 }, (_, i) => i + 1).filter((s) => !used.has(s));
    must(
      await db()
        .from('team')
        .insert(
          Array.from({ length: to - from }, (_, i) => ({
            league_id: leagueId,
            name: `Team ${from + i + 1}`,
            abbrev: `T${from + i + 1}`,
            draft_slot: free[i],
          })),
        ),
    );
  } else {
    const removable = must(
      await db()
        .from('team')
        .select('id')
        .eq('league_id', leagueId)
        .is('owner_id', null)
        .order('draft_slot', { ascending: false })
        .limit(from - to),
    );
    if (removable.length < from - to) throw new ApiError(409, 'Unassign owners before removing their teams');
    must(await db().from('team').delete().in('id', removable.map((t) => t.id)));
  }
}
