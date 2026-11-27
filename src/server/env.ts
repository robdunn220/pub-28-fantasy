import { existsSync } from 'node:fs';

// Load .env for local dev; in production the host sets real env vars.
if (existsSync('.env')) process.loadEnvFile('.env');

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env var ${name} (see .env.example)`);
  return value;
}

export const env = {
  get supabaseUrl() {
    return required('SUPABASE_URL');
  },
  get supabaseAnonKey() {
    return required('SUPABASE_ANON_KEY');
  },
  get supabaseServiceRoleKey() {
    return required('SUPABASE_SERVICE_ROLE_KEY');
  },
  /** The account that becomes commissioner on first login. */
  get commissionerEmail() {
    return required('COMMISSIONER_EMAIL').toLowerCase();
  },
  /** Public site URL used in magic-link redirects. */
  get siteUrl() {
    return process.env['SITE_URL'] ?? 'http://localhost:4200';
  },
  get jobsEnabled() {
    return process.env['JOBS_ENABLED'] === 'true';
  },
};
