import { computed, inject, Injectable, signal } from '@angular/core';
import { Session } from '@supabase/supabase-js';
import { ApiService } from './api.service';

export interface Me {
  id: string;
  email: string;
  isCommissioner: boolean;
  teamId: string | null;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private api = inject(ApiService);
  readonly session = signal<Session | null>(null);
  readonly me = signal<Me | null>(null);
  readonly ready = signal(false);
  readonly isCommissioner = computed(() => !!this.me()?.isCommissioner);

  async init(): Promise<void> {
    const { data } = await this.api.supabase.auth.getSession();
    await this.setSession(data.session);
    this.api.supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token !== this.session()?.access_token) void this.setSession(session);
    });
    this.ready.set(true);
  }

  private async setSession(session: Session | null) {
    this.session.set(session);
    if (!session) return this.me.set(null);
    try {
      this.me.set(await this.api.call<Me>('GET', '/me'));
    } catch {
      this.me.set(null);
    }
  }

  /** Reload membership (e.g. after a commissioner assigns a team). */
  async refreshMe() {
    await this.setSession(this.session());
  }

  requestLink(email: string) {
    return this.api.call('POST', '/auth/request-link', { email });
  }

  async signOut() {
    await this.api.supabase.auth.signOut();
    this.session.set(null);
    this.me.set(null);
  }
}
