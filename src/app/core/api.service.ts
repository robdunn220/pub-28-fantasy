import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * Browser access to the backend: a Supabase client for reads/realtime and
 * `call()` for writes through the Express API.
 */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private client?: SupabaseClient;

  get supabase(): SupabaseClient {
    if (!this.client) throw new Error('ApiService.init() has not run');
    return this.client;
  }

  async init(): Promise<void> {
    if (this.client) return;
    const res = await fetch('/api/config');
    if (!res.ok) throw new Error('Could not load app config. Is .env set up?');
    const { supabaseUrl, supabaseAnonKey } = await res.json();
    this.client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { flowType: 'implicit', detectSessionInUrl: true, persistSession: true },
    });
  }

  /** Call the league API with the current session token. Throws with the server's message on failure. */
  async call<T = unknown>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T> {
    const { data } = await this.supabase.auth.getSession();
    const res = await fetch(`/api${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
    return json as T;
  }
}
