-- Pub 28 Fantasy schema.
-- Security model: league members READ directly (RLS select policies below);
-- every WRITE goes through the Express API using the service-role key, which
-- bypasses RLS after the API has validated the caller.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- People & league
-- ---------------------------------------------------------------------------
create table profile (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  display_name text,
  is_commissioner boolean not null default false,
  created_at timestamptz not null default now()
);

-- Create a profile row whenever an auth user is created (invite or admin create).
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profile (id, email, display_name)
  values (new.id, new.email, split_part(new.email, '@', 1))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

create table league (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  season int not null,
  settings jsonb not null,
  -- Weeks 1..regularSeasonWeeks are regular season; playoffs follow.
  current_week int not null default 1,
  created_at timestamptz not null default now()
);

create table team (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references league (id) on delete cascade,
  owner_id uuid references profile (id) on delete set null,
  name text not null,
  abbrev text not null,
  logo_url text,
  draft_slot int,
  waiver_priority int,
  locked boolean not null default false,
  created_at timestamptz not null default now(),
  unique (league_id, draft_slot)
);
create index on team (owner_id);

-- ---------------------------------------------------------------------------
-- NFL data (synced from Sleeper)
-- ---------------------------------------------------------------------------
create table player (
  id text primary key,               -- Sleeper player_id ("DAL" for defenses)
  full_name text not null,
  first_name text,
  last_name text,
  position text not null check (position in ('QB','RB','WR','TE','K','DEF')),
  nfl_team text,
  bye_week int,
  injury_status text,
  status text,
  active boolean not null default true,
  age int,
  years_exp int,
  search_rank int,
  fantasypros_id text,
  updated_at timestamptz not null default now()
);
create index on player (position);
create index on player (nfl_team);
create index on player (fantasypros_id);

create table player_ranking (
  source text not null,              -- 'fantasypros_ecr' | 'custom' | 'sleeper_adp'
  season int not null,
  player_id text not null references player (id) on delete cascade,
  overall_rank numeric not null,
  pos_rank int,
  tier int,
  updated_at timestamptz not null default now(),
  primary key (source, season, player_id)
);

-- week 0 = full-season totals (used for draft projections)
create table projection (
  player_id text not null references player (id) on delete cascade,
  season int not null,
  week int not null,
  stats jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (player_id, season, week)
);

create table stat_line (
  player_id text not null references player (id) on delete cascade,
  season int not null,
  week int not null,
  stats jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (player_id, season, week)
);

create table nfl_game (
  id text primary key,
  season int not null,
  week int not null,
  home_team text not null,
  away_team text not null,
  kickoff timestamptz,
  status text not null default 'pre_game'  -- pre_game | in_game | complete
);
create index on nfl_game (season, week);

-- ---------------------------------------------------------------------------
-- Draft
-- ---------------------------------------------------------------------------
create table draft (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references league (id) on delete cascade,
  status text not null default 'scheduled' check (status in ('scheduled','live','paused','complete')),
  type text not null default 'snake',
  rounds int not null default 15,
  pick_seconds int not null default 90,
  start_at timestamptz,
  ranking_source text not null default 'fantasypros_ecr',
  current_pick int not null default 1,     -- 1-based overall pick on the clock
  pick_deadline timestamptz,
  created_at timestamptz not null default now()
);

create table draft_pick (
  draft_id uuid not null references draft (id) on delete cascade,
  overall int not null,
  round int not null,
  pick_in_round int not null,
  team_id uuid not null references team (id) on delete cascade,
  player_id text references player (id),
  autopicked boolean not null default false,
  picked_by uuid references profile (id),
  picked_at timestamptz,
  primary key (draft_id, overall),
  unique (draft_id, player_id)
);

create table draft_queue (
  team_id uuid not null references team (id) on delete cascade,
  player_id text not null references player (id) on delete cascade,
  position int not null,
  primary key (team_id, player_id)
);

-- ---------------------------------------------------------------------------
-- Rosters, lineups, matchups
-- ---------------------------------------------------------------------------
create table roster_slot (
  league_id uuid not null references league (id) on delete cascade,
  team_id uuid not null references team (id) on delete cascade,
  player_id text not null references player (id),
  slot text not null check (slot in ('QB','RB','WR','TE','FLEX','K','DEF','BN','IR')),
  acquired_at timestamptz not null default now(),
  primary key (league_id, player_id)
);
create index on roster_slot (team_id);

-- Lineup as it stood for a given week (frozen per player at kickoff, final on week close).
create table weekly_lineup (
  team_id uuid not null references team (id) on delete cascade,
  week int not null,
  player_id text not null references player (id),
  slot text not null,
  points numeric not null default 0,
  primary key (team_id, week, player_id)
);

create table matchup (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references league (id) on delete cascade,
  week int not null,
  home_team_id uuid references team (id) on delete cascade,
  away_team_id uuid references team (id) on delete cascade,  -- null = bye
  home_points numeric not null default 0,
  away_points numeric not null default 0,
  home_projected numeric not null default 0,
  away_projected numeric not null default 0,
  playoff_round int,            -- null for regular season
  bracket text,                 -- 'winners' | 'third'
  home_seed int,
  away_seed int,
  is_final boolean not null default false,
  manual_adjustment jsonb       -- {home: n, away: n, reason: text, by: uuid}
);
create index on matchup (league_id, week);

-- ---------------------------------------------------------------------------
-- Transactions
-- ---------------------------------------------------------------------------
create table transaction (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references league (id) on delete cascade,
  type text not null check (type in ('add','drop','add_drop','waiver','trade','commish')),
  team_id uuid references team (id) on delete set null,
  adds text[] not null default '{}',
  drops text[] not null default '{}',
  details jsonb,
  created_by uuid references profile (id),
  created_at timestamptz not null default now()
);

create table player_waiver (
  league_id uuid not null references league (id) on delete cascade,
  player_id text not null references player (id) on delete cascade,
  clears_at timestamptz not null,
  primary key (league_id, player_id)
);

create table waiver_claim (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references league (id) on delete cascade,
  team_id uuid not null references team (id) on delete cascade,
  add_player_id text not null references player (id),
  drop_player_id text references player (id),
  status text not null default 'pending' check (status in ('pending','won','lost','cancelled','invalid')),
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

create table trade (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references league (id) on delete cascade,
  proposer_team_id uuid not null references team (id) on delete cascade,
  recipient_team_id uuid not null references team (id) on delete cascade,
  status text not null default 'proposed'
    check (status in ('proposed','in_review','completed','rejected','cancelled','vetoed','expired')),
  note text,
  review_ends_at timestamptz,
  decided_by uuid references profile (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table trade_item (
  trade_id uuid not null references trade (id) on delete cascade,
  player_id text not null references player (id),
  from_team_id uuid not null references team (id),
  to_team_id uuid not null references team (id),
  primary key (trade_id, player_id)
);

create table trade_vote (
  trade_id uuid not null references trade (id) on delete cascade,
  team_id uuid not null references team (id) on delete cascade,
  veto boolean not null,
  primary key (trade_id, team_id)
);

create table activity (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references league (id) on delete cascade,
  kind text not null,          -- draft_pick | add | drop | waiver | trade | commish | system
  message text not null,
  data jsonb,
  created_at timestamptz not null default now()
);
create index on activity (league_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Row Level Security: any signed-in league member (has a profile) can read.
-- No insert/update/delete policies: writes go through the API (service role).
-- ---------------------------------------------------------------------------
create function is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profile where id = auth.uid());
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'profile','league','team','player','player_ranking','projection','stat_line','nfl_game',
    'draft','draft_pick','draft_queue','roster_slot','weekly_lineup','matchup','transaction',
    'player_waiver','waiver_claim','trade','trade_item','trade_vote','activity'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "members read" on %I for select to authenticated using (is_member())', t);
  end loop;
end $$;

-- Draft queues are private to the team owner.
drop policy "members read" on draft_queue;
create policy "owner reads own queue" on draft_queue for select to authenticated
  using (exists (select 1 from team where team.id = draft_queue.team_id and team.owner_id = auth.uid()));

-- Live updates for the draft room, scoreboard and activity feed.
alter publication supabase_realtime add table draft, draft_pick, matchup, activity, roster_slot, trade;
