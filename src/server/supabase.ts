import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { env } from './env';

let admin: SupabaseClient | undefined;

/** Service-role client: bypasses RLS. Only use after the API has authorized the caller. */
export function db(): SupabaseClient {
  admin ??= createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return admin;
}

/** Anon client for sending magic links (implicit flow so the browser can complete sign-in). */
export function anonAuth(): SupabaseClient {
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, flowType: 'implicit' },
  });
}

/**
 * Throw on Supabase errors so route handlers can stay linear. Data is only null
 * on error, except for `maybeSingle()` (typed `any`), which may still return null.
 */
export function must<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new ApiError(500, result.error.message);
  return result.data as NonNullable<T>;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
