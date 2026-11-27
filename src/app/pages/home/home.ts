import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { LeagueStore } from '../../core/league.store';

interface Activity {
  id: string;
  kind: string;
  message: string;
  created_at: string;
}

@Component({
  selector: 'app-home',
  imports: [RouterLink, DatePipe],
  template: `
    @if (!store.league()) {
      <div class="card mx-auto max-w-lg p-8 text-center">
        <h1 class="text-xl font-extrabold">No league yet</h1>
        @if (auth.isCommissioner()) {
          <p class="mt-2 text-muted">Create the league to get started.</p>
          <a routerLink="/commish" class="btn-primary mt-6">Set up the league</a>
        } @else {
          <p class="mt-2 text-muted">Your commissioner hasn't created the league yet.</p>
        }
      </div>
    } @else {
      <div class="grid gap-6 lg:grid-cols-3">
        <section class="lg:col-span-2">
          <h1 class="text-2xl font-extrabold">{{ store.myTeam()?.name ?? 'Welcome' }}</h1>
          <p class="text-sm text-muted">{{ store.league()!.season }} season · Week {{ store.league()!.current_week }}</p>
          @if (!store.myTeam()) {
            <div class="card mt-4 p-4 text-sm text-muted">You aren't assigned to a team yet. Ask the commissioner.</div>
          }
        </section>
        <section>
          <h2 class="mb-3 text-sm font-bold tracking-wide text-muted uppercase">League activity</h2>
          <div class="card divide-y divide-line">
            @for (a of activity(); track a.id) {
              <div class="p-3 text-sm">
                <p>{{ a.message }}</p>
                <p class="mt-0.5 text-xs text-muted">{{ a.created_at | date: 'MMM d, h:mm a' }}</p>
              </div>
            } @empty {
              <p class="p-4 text-sm text-muted">Nothing yet.</p>
            }
          </div>
        </section>
      </div>
    }
  `,
})
export class HomePage implements OnInit {
  protected auth = inject(AuthService);
  protected store = inject(LeagueStore);
  private api = inject(ApiService);
  protected activity = signal<Activity[]>([]);

  async ngOnInit() {
    const { data } = await this.api.supabase.from('activity').select('*').order('created_at', { ascending: false }).limit(20);
    this.activity.set((data as Activity[]) ?? []);
  }
}
