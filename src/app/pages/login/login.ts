import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  template: `
    <div class="grid min-h-dvh place-items-center px-4">
      <div class="card w-full max-w-sm p-6">
        <div class="mb-6 flex items-center gap-3">
          <span class="grid size-10 place-items-center rounded-xl bg-accent font-extrabold text-accent-fg">28</span>
          <div>
            <h1 class="text-lg font-extrabold">Pub 28 Fantasy</h1>
            <p class="text-sm text-muted">Sign in with your email</p>
          </div>
        </div>

        @if (auth.session() && !auth.me()) {
          <p class="rounded-lg bg-loss/15 p-3 text-sm text-loss">
            You're signed in as {{ auth.session()!.user.email }}, but that account isn't in the league.
          </p>
          <button class="btn-ghost mt-4 w-full" (click)="auth.signOut()">Use a different email</button>
        } @else if (sent()) {
          <p class="text-sm">
            Check <strong>{{ email }}</strong> for a sign-in link. You can close this tab; the link opens the site signed in.
          </p>
          <button class="btn-ghost mt-4 w-full" (click)="sent.set(false)">Use a different email</button>
        } @else {
          <form (ngSubmit)="submit()" class="space-y-4">
            <div>
              <label class="label" for="email">Email</label>
              <input id="email" class="input" type="email" name="email" [(ngModel)]="email" required autocomplete="email" placeholder="you@example.com" />
            </div>
            @if (error()) {
              <p class="text-sm text-loss">{{ error() }}</p>
            }
            <button class="btn-primary w-full" [disabled]="busy() || !email">{{ busy() ? 'Sending…' : 'Email me a sign-in link' }}</button>
          </form>
        }
      </div>
    </div>
  `,
})
export class LoginPage {
  protected auth = inject(AuthService);
  private router = inject(Router);
  protected email = '';
  protected sent = signal(false);
  protected busy = signal(false);
  protected error = signal('');

  constructor() {
    // Landing here from a magic link signs the user in; continue to the app.
    effect(() => {
      if (this.auth.me()) void this.router.navigateByUrl('/');
    });
  }

  async submit() {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.auth.requestLink(this.email.trim());
      this.sent.set(true);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
