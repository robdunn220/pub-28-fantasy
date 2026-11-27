import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { LeagueStore } from '../core/league.store';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header class="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
      <div class="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4">
        <a routerLink="/" class="flex shrink-0 items-center gap-2 font-extrabold tracking-tight">
          <span class="grid size-8 place-items-center rounded-lg bg-accent text-sm text-accent-fg">28</span>
          <span class="hidden sm:inline">{{ store.league()?.name ?? 'Pub 28 Fantasy' }}</span>
        </a>
        <nav class="hidden flex-1 items-center gap-1 md:flex">
          @for (link of links(); track link.path) {
            <a
              [routerLink]="link.path"
              routerLinkActive="bg-surface-2 text-fg"
              [routerLinkActiveOptions]="{ exact: link.path === '/' }"
              class="rounded-lg px-3 py-1.5 text-sm font-semibold text-muted hover:text-fg"
              >{{ link.label }}</a
            >
          }
        </nav>
        <div class="ml-auto flex items-center gap-2">
          <button class="btn-ghost px-2.5" (click)="toggleTheme()" [attr.aria-label]="'Switch to ' + (theme() === 'dark' ? 'light' : 'dark') + ' mode'">
            {{ theme() === 'dark' ? '☀' : '☾' }}
          </button>
          <button class="btn-ghost hidden sm:inline-flex" (click)="signOut()">Sign out</button>
          <button class="btn-ghost px-2.5 md:hidden" (click)="menuOpen.set(!menuOpen())" aria-label="Menu">☰</button>
        </div>
      </div>
      @if (menuOpen()) {
        <nav class="flex flex-col gap-1 border-t border-line px-4 py-2 md:hidden" (click)="menuOpen.set(false)">
          @for (link of links(); track link.path) {
            <a [routerLink]="link.path" class="rounded-lg px-3 py-2 text-sm font-semibold text-muted hover:bg-surface-2 hover:text-fg">{{ link.label }}</a>
          }
          <button class="rounded-lg px-3 py-2 text-left text-sm font-semibold text-muted" (click)="signOut()">Sign out</button>
        </nav>
      }
    </header>
    <main class="mx-auto max-w-7xl px-4 py-6">
      <router-outlet />
    </main>
  `,
})
export class Shell {
  protected auth = inject(AuthService);
  protected store = inject(LeagueStore);
  private router = inject(Router);
  protected menuOpen = signal(false);
  protected theme = signal<'dark' | 'light'>(
    (typeof document !== 'undefined' && (document.documentElement.dataset['theme'] as 'light')) || 'dark',
  );

  protected links = computed(() => {
    const team = this.store.myTeam();
    return [
      { path: '/', label: 'Home' },
      ...(team ? [{ path: `/team/${team.id}`, label: 'My Team' }] : []),
      { path: '/matchups', label: 'Matchups' },
      { path: '/standings', label: 'Standings' },
      { path: '/players', label: 'Players' },
      { path: '/draft', label: 'Draft' },
      { path: '/trades', label: 'Trades' },
      ...(this.auth.isCommissioner() ? [{ path: '/commish', label: 'Commish' }] : []),
    ];
  });

  toggleTheme() {
    const next = this.theme() === 'dark' ? 'light' : 'dark';
    this.theme.set(next);
    document.documentElement.dataset['theme'] = next;
    try {
      localStorage.setItem('theme', next);
    } catch {
      /* storage unavailable */
    }
  }

  async signOut() {
    await this.auth.signOut();
    await this.router.navigateByUrl('/login');
  }
}
