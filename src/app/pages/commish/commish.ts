import { Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { byeCount, LeagueSettings, SCORING_CATEGORIES, STANDARD_SCORING, STARTER_SLOTS } from '../../../domain';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { LeagueStore, Team } from '../../core/league.store';

type Tab = 'league' | 'teams' | 'scoring' | 'schedule' | 'draft' | 'trades';

@Component({
  selector: 'app-commish',
  imports: [FormsModule, NgTemplateOutlet],
  template: `
    <h1 class="mb-1 text-2xl font-extrabold">Commissioner</h1>
    <p class="mb-6 text-sm text-muted">Changes here apply to the whole league and are logged in league activity.</p>

    @if (!store.league()) {
      <form class="card max-w-md space-y-4 p-6" (ngSubmit)="setup()">
        <h2 class="text-lg font-bold">Create the league</h2>
        <div>
          <label class="label" for="lname">League name</label>
          <input id="lname" class="input" name="name" [(ngModel)]="setupForm.name" required />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="label" for="lteams">Teams</label>
            <select id="lteams" class="input" name="teams" [(ngModel)]="setupForm.teamCount">
              @for (n of teamCounts; track n) {
                <option [ngValue]="n">{{ n }}</option>
              }
            </select>
          </div>
          <div>
            <label class="label" for="lseason">Season</label>
            <input id="lseason" class="input" type="number" name="season" [(ngModel)]="setupForm.season" />
          </div>
        </div>
        <button class="btn-primary w-full" [disabled]="busy()">Create league</button>
      </form>
    } @else {
      <div class="mb-6 flex flex-wrap gap-2">
        @for (t of tabs; track t.id) {
          <button class="chip" [class.chip-active]="tab() === t.id" (click)="tab.set(t.id)">{{ t.label }}</button>
        }
      </div>

      @if (tab() === 'league') {
        <section class="card max-w-xl space-y-4 p-6">
          <div>
            <label class="label" for="name">League name</label>
            <input id="name" class="input" [(ngModel)]="leagueName" />
          </div>
          <div>
            <label class="label" for="teamCount">Number of teams</label>
            <select id="teamCount" class="input" [(ngModel)]="settings().teamCount">
              @for (n of teamCounts; track n) {
                <option [ngValue]="n">{{ n }}</option>
              }
            </select>
            <p class="mt-1 text-xs text-muted">Adding teams creates empty ones; removing teams only removes unowned ones. Locked once the draft starts.</p>
          </div>
          <div>
            <label class="label" for="weeks">Regular season weeks</label>
            <input id="weeks" class="input" type="number" min="10" max="17" [(ngModel)]="settings().regularSeasonWeeks" />
          </div>
          <ng-container *ngTemplateOutlet="saveBar" />
        </section>
      }

      @if (tab() === 'teams') {
        <section class="card overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="text-left text-xs text-muted uppercase">
              <tr class="border-b border-line">
                <th class="p-3">Slot</th>
                <th class="p-3">Team</th>
                <th class="p-3">Abbrev</th>
                <th class="p-3">Owner</th>
                <th class="p-3">Waiver #</th>
                <th class="p-3">Locked</th>
                <th class="p-3"></th>
              </tr>
            </thead>
            <tbody>
              @for (t of editTeams(); track t.id) {
                <tr class="border-b border-line last:border-0">
                  <td class="p-3 tabular text-muted">{{ t.draft_slot }}</td>
                  <td class="p-3"><input class="input min-w-40" [(ngModel)]="t.name" /></td>
                  <td class="p-3"><input class="input w-20" maxlength="5" [(ngModel)]="t.abbrev" /></td>
                  <td class="p-3">
                    <select class="input min-w-48" [(ngModel)]="t.owner_id">
                      <option [ngValue]="null">Unclaimed</option>
                      @for (p of store.profiles(); track p.id) {
                        <option [ngValue]="p.id">{{ p.display_name }} ({{ p.email }})</option>
                      }
                    </select>
                  </td>
                  <td class="p-3"><input class="input w-20" type="number" [(ngModel)]="t.waiver_priority" /></td>
                  <td class="p-3"><input type="checkbox" class="size-4 accent-(--accent)" [(ngModel)]="t.locked" /></td>
                  <td class="p-3"><button class="btn-ghost" (click)="saveTeam(t)">Save</button></td>
                </tr>
              }
            </tbody>
          </table>
        </section>

        <form class="card mt-6 max-w-xl space-y-3 p-6" (ngSubmit)="invite()">
          <h2 class="font-bold">Invite a member</h2>
          <p class="text-sm text-muted">They'll get an email invite. Assigning a team gives them control of it.</p>
          <div class="grid gap-3 sm:grid-cols-[1fr_auto]">
            <input class="input" type="email" name="inviteEmail" [(ngModel)]="inviteEmail" placeholder="friend@example.com" required />
            <select class="input" name="inviteTeam" [(ngModel)]="inviteTeamId">
              <option [ngValue]="null">No team yet</option>
              @for (t of store.teams(); track t.id) {
                <option [ngValue]="t.id">{{ t.name }}{{ t.owner_id ? ' (owned)' : '' }}</option>
              }
            </select>
          </div>
          <button class="btn-primary" [disabled]="busy() || !inviteEmail">Send invite</button>
        </form>
      }

      @if (tab() === 'scoring') {
        <div class="grid gap-6 lg:grid-cols-[18rem_1fr]">
          <section class="card h-fit space-y-3 p-6">
            <h2 class="font-bold">Roster slots</h2>
            @for (slot of starterSlots; track slot) {
              <div class="flex items-center justify-between gap-3">
                <span class="text-sm font-semibold">{{ slot === 'FLEX' ? 'FLEX (RB/WR/TE)' : slot }}</span>
                <input class="input w-20" type="number" min="0" max="4" [(ngModel)]="settings().roster.starters[slot]" />
              </div>
            }
            <div class="flex items-center justify-between gap-3">
              <span class="text-sm font-semibold">Bench</span>
              <input class="input w-20" type="number" min="0" max="12" [(ngModel)]="settings().roster.bench" />
            </div>
            <div class="flex items-center justify-between gap-3">
              <span class="text-sm font-semibold">IR</span>
              <input class="input w-20" type="number" min="0" max="4" [(ngModel)]="settings().roster.ir" />
            </div>
          </section>
          <section class="card p-6">
            <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 class="font-bold">Scoring</h2>
              <div class="flex gap-2">
                <button class="btn-ghost" (click)="applyPreset(0)">Standard</button>
                <button class="btn-ghost" (click)="applyPreset(0.5)">Half PPR</button>
                <button class="btn-ghost" (click)="applyPreset(1)">PPR</button>
              </div>
            </div>
            <div class="grid gap-6 md:grid-cols-2">
              @for (cat of scoringCategories; track cat.group) {
                <div>
                  <h3 class="mb-2 text-xs font-bold tracking-wide text-muted uppercase">{{ cat.group }}</h3>
                  @for (k of cat.keys; track k[0]) {
                    <div class="flex items-center justify-between gap-3 border-b border-line py-1.5 last:border-0">
                      <span class="text-sm">{{ k[1] }}</span>
                      <input class="input w-24 text-right tabular" type="number" step="0.01" [(ngModel)]="settings().scoring[k[0]]" />
                    </div>
                  }
                </div>
              }
            </div>
          </section>
        </div>
        <div class="mt-4"><ng-container *ngTemplateOutlet="saveBar" /></div>
      }

      @if (tab() === 'schedule') {
        <div class="grid gap-6 lg:grid-cols-2">
          <section class="card space-y-4 p-6">
            <h2 class="font-bold">Playoffs</h2>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="label" for="pteams">Playoff teams</label>
                <select id="pteams" class="input" [(ngModel)]="settings().playoffs.teams">
                  @for (n of [4, 6, 8]; track n) {
                    <option [ngValue]="n">{{ n }}</option>
                  }
                </select>
              </div>
              <div>
                <label class="label" for="pstart">Start week</label>
                <input id="pstart" class="input" type="number" [(ngModel)]="settings().playoffs.startWeek" />
              </div>
            </div>
            <p class="text-sm text-muted">{{ playoffSummary() }}</p>
            <label class="flex items-center gap-2 text-sm">
              <input type="checkbox" class="size-4" [(ngModel)]="settings().playoffs.reseed" /> Re-seed each round (top seed plays lowest remaining)
            </label>
            <label class="flex items-center gap-2 text-sm">
              <input type="checkbox" class="size-4" [(ngModel)]="settings().playoffs.thirdPlaceGame" /> Play a 3rd-place game
            </label>
            <ng-container *ngTemplateOutlet="saveBar" />
          </section>
          <section class="card space-y-4 p-6">
            <h2 class="font-bold">Regular-season schedule</h2>
            <p class="text-sm text-muted">
              Builds a {{ settings().regularSeasonWeeks }}-week round robin for {{ store.teams().length }} teams in a random order. You can regenerate
              it until week 1 is final.
            </p>
            <button class="btn-primary" [disabled]="busy()" (click)="generateSchedule()">Generate schedule</button>
          </section>
        </div>
      }

      @if (tab() === 'draft') {
        <section class="card max-w-xl space-y-4 p-6">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="label" for="rounds">Rounds</label>
              <input id="rounds" class="input" type="number" min="1" max="30" [(ngModel)]="settings().draft.rounds" />
            </div>
            <div>
              <label class="label" for="timer">Pick timer (seconds)</label>
              <input id="timer" class="input" type="number" min="0" max="600" [(ngModel)]="settings().draft.pickSeconds" />
            </div>
          </div>
          <div>
            <label class="label" for="dtype">Draft type</label>
            <select id="dtype" class="input" [(ngModel)]="settings().draft.type">
              <option value="snake">Snake</option>
              <option value="linear">Linear</option>
            </select>
          </div>
          <ng-container *ngTemplateOutlet="saveBar" />
          <hr class="border-line" />
          <div>
            <h3 class="mb-2 font-bold">Draft order</h3>
            <ol class="mb-3 grid grid-cols-2 gap-1 text-sm">
              @for (t of store.teams(); track t.id) {
                <li><span class="tabular text-muted">{{ t.draft_slot }}.</span> {{ t.name }}</li>
              }
            </ol>
            <button class="btn-ghost" [disabled]="busy()" (click)="randomizeOrder()">Randomize order</button>
          </div>
        </section>
      }

      @if (tab() === 'trades') {
        <section class="card max-w-xl space-y-4 p-6">
          <div>
            <label class="label" for="review">Trade review</label>
            <select id="review" class="input" [(ngModel)]="settings().trades.review">
              <option value="commissioner">Commissioner approves or vetoes</option>
              <option value="league_vote">League votes to veto</option>
              <option value="none">No review (instant)</option>
            </select>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="label" for="rhours">Review period (hours)</label>
              <input id="rhours" class="input" type="number" min="0" max="96" [(ngModel)]="settings().trades.reviewHours" />
            </div>
            <div>
              <label class="label" for="deadline">Trade deadline (week)</label>
              <input id="deadline" class="input" type="number" min="1" max="17" [(ngModel)]="settings().trades.deadlineWeek" />
            </div>
          </div>
          @if (settings().trades.review === 'league_vote') {
            <div>
              <label class="label" for="votes">Veto votes needed</label>
              <input id="votes" class="input" type="number" min="1" [(ngModel)]="settings().trades.vetoVotesNeeded" />
            </div>
          }
          <div>
            <label class="label" for="wclear">Waiver period for dropped players (days)</label>
            <input id="wclear" class="input" type="number" min="0" max="7" [(ngModel)]="settings().waivers.clearDays" />
            <p class="mt-1 text-xs text-muted">Waiver priority is reverse standings. Claims process Wednesday 3am ET.</p>
          </div>
          <ng-container *ngTemplateOutlet="saveBar" />
        </section>
      }
    }

    @if (message()) {
      <div class="fixed right-4 bottom-4 z-50 card px-4 py-3 text-sm shadow-lg" [class.text-loss]="isError()">{{ message() }}</div>
    }

    <ng-template #saveBar>
      <button class="btn-primary" [disabled]="busy()" (click)="saveSettings()">{{ busy() ? 'Saving…' : 'Save settings' }}</button>
    </ng-template>
  `,
})
export class CommishPage {
  protected store = inject(LeagueStore);
  private api = inject(ApiService);
  private auth = inject(AuthService);

  protected readonly tabs: { id: Tab; label: string }[] = [
    { id: 'league', label: 'League' },
    { id: 'teams', label: 'Teams & Members' },
    { id: 'scoring', label: 'Rosters & Scoring' },
    { id: 'schedule', label: 'Schedule & Playoffs' },
    { id: 'draft', label: 'Draft' },
    { id: 'trades', label: 'Trades & Waivers' },
  ];
  protected readonly teamCounts = Array.from({ length: 9 }, (_, i) => i + 8);
  protected readonly starterSlots = STARTER_SLOTS;
  protected readonly scoringCategories = SCORING_CATEGORIES;

  protected tab = signal<Tab>('league');
  protected busy = signal(false);
  protected message = signal('');
  protected isError = signal(false);

  protected setupForm = { name: 'Pub 28 Fantasy', teamCount: 12, season: new Date().getFullYear() };
  protected leagueName = this.store.league()?.name ?? '';
  /** Editable copy of settings; saved as a whole. */
  protected settings = signal<LeagueSettings>(structuredClone(this.store.league()?.settings) as LeagueSettings);
  protected editTeams = signal<Team[]>(structuredClone(this.store.teams()));
  protected inviteEmail = '';
  protected inviteTeamId: string | null = null;

  protected playoffSummary = computed(() => {
    const p = this.settings()?.playoffs;
    if (!p) return '';
    const byes = byeCount(p.teams);
    const rounds = Math.ceil(Math.log2(p.teams));
    return `${p.teams} teams over weeks ${p.startWeek}-${p.startWeek + rounds - 1}` + (byes ? `; top ${byes} seeds get a first-round bye.` : '.');
  });

  private async run(fn: () => Promise<unknown>, success: string) {
    this.busy.set(true);
    try {
      await fn();
      await this.store.load();
      this.reset();
      this.flash(success, false);
    } catch (e) {
      this.flash((e as Error).message, true);
    } finally {
      this.busy.set(false);
    }
  }

  private reset() {
    this.leagueName = this.store.league()?.name ?? '';
    this.settings.set(structuredClone(this.store.league()?.settings) as LeagueSettings);
    this.editTeams.set(structuredClone(this.store.teams()));
  }

  private flash(text: string, error: boolean) {
    this.message.set(text);
    this.isError.set(error);
    setTimeout(() => this.message.set(''), 4000);
  }

  setup() {
    return this.run(async () => {
      await this.api.call('POST', '/commish/setup', this.setupForm);
      await this.auth.refreshMe();
    }, 'League created');
  }

  saveSettings() {
    return this.run(() => this.api.call('PATCH', '/commish/settings', { ...this.settings(), name: this.leagueName }), 'Settings saved');
  }

  saveTeam(t: Team) {
    const { name, abbrev, owner_id, locked, waiver_priority } = t;
    return this.run(async () => {
      await this.api.call('PATCH', `/commish/teams/${t.id}`, { name, abbrev, owner_id, locked, waiver_priority });
      await this.auth.refreshMe();
    }, `${name} saved`);
  }

  invite() {
    return this.run(async () => {
      await this.api.call('POST', '/commish/invite', { email: this.inviteEmail, teamId: this.inviteTeamId });
      this.inviteEmail = '';
      this.inviteTeamId = null;
    }, 'Invite sent');
  }

  applyPreset(ppr: number) {
    this.settings.update((s) => ({ ...s, scoring: { ...STANDARD_SCORING, rec: ppr } }));
  }

  generateSchedule() {
    return this.run(() => this.api.call('POST', '/commish/schedule/generate'), 'Schedule generated');
  }

  randomizeOrder() {
    return this.run(() => this.api.call('POST', '/commish/draft/randomize'), 'Draft order randomized');
  }
}
