import express, { NextFunction, Request, Response, Router } from 'express';
import { requireUser } from './auth';
import { env } from './env';
import { handle } from './http';
import { commishRouter } from './routes/commish';
import { anonAuth, ApiError, db, must } from './supabase';

export function apiRouter(): Router {
  const api = Router();
  api.use(express.json({ limit: '5mb' }));

  // Public values the browser needs to create its Supabase client.
  api.get('/config', (_req, res) => {
    res.json({ supabaseUrl: env.supabaseUrl, supabaseAnonKey: env.supabaseAnonKey });
  });

  // Magic-link login. Only the commissioner and invited members may sign in.
  api.post(
    '/auth/request-link',
    handle(async (req, res) => {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new ApiError(400, 'Enter a valid email');
      const known = must(await db().from('profile').select('id').eq('email', email).maybeSingle());
      if (!known && email !== env.commissionerEmail) {
        throw new ApiError(403, 'That email has not been invited to the league. Ask your commissioner.');
      }
      const { error } = await anonAuth().auth.signInWithOtp({
        email,
        options: { emailRedirectTo: `${env.siteUrl}/login`, shouldCreateUser: true },
      });
      if (error) throw new ApiError(400, error.message);
      res.json({ ok: true });
    }),
  );

  // Everything below requires a signed-in league member.
  api.use(requireUser);

  api.get('/me', (req, res) => res.json(req.caller));
  api.use('/commish', commishRouter());

  api.use((_req, _res, next) => next(new ApiError(404, 'Not found')));
  api.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = err instanceof ApiError ? err.status : 500;
    if (status === 500) console.error(err);
    res.status(status).json({ error: err instanceof Error ? err.message : 'Server error' });
  });
  return api;
}
