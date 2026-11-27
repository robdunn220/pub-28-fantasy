import { computed, inject, Injectable, signal } from '@angular/core';
import { LeagueSettings } from '../../domain';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';

export interface League {
  id: string;
  name: string;
  season: number;
  settings: LeagueSettings;
  current_week: number;
}

export interface Team {
  id: string;
  league_id: string;
  owner_id: string | null;
  name: string;
  abbrev: string;
  logo_url: string | null;
  draft_slot: number | null;
  waiver_priority: number | null;
  locked: boolean;
}

export interface Profile {
  id: string;
  email: string;
  display_name: string | null;
  is_commissioner: boolean;
}

/** League-wide data most pages need: the league, its teams and member profiles. */
@Injectable({ providedIn: 'root' })
export class LeagueStore {
  private api = inject(ApiService);
  private auth = inject(AuthService);

  readonly league = signal<League | null>(null);
  readonly teams = signal<Team[]>([]);
  readonly profiles = signal<Profile[]>([]);
  readonly loaded = signal(false);

  readonly teamById = computed(() => new Map(this.teams().map((t) => [t.id, t])));
  readonly myTeam = computed(() => this.teams().find((t) => t.id === this.auth.me()?.teamId) ?? null);

  async load(): Promise<void> {
    const sb = this.api.supabase;
    const [league, teams, profiles] = await Promise.all([
      sb.from('league').select('*').limit(1).maybeSingle(),
      sb.from('team').select('*').order('draft_slot', { nullsFirst: false }),
      sb.from('profile').select('id, email, display_name, is_commissioner'),
    ]);
    this.league.set((league.data as League) ?? null);
    this.teams.set((teams.data as Team[]) ?? []);
    this.profiles.set((profiles.data as Profile[]) ?? []);
    this.loaded.set(true);
  }

  ownerName(team: Team | null | undefined): string {
    const p = this.profiles().find((p) => p.id === team?.owner_id);
    return p?.display_name ?? p?.email ?? 'Unclaimed';
  }
}
