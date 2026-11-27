import type { NextFunction, Request, Response } from 'express';
import { env } from './env';
import { ApiError, db, must } from './supabase';

export interface Caller {
  id: string;
  email: string;
  isCommissioner: boolean;
  teamId: string | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      caller?: Caller;
    }
  }
}

/** Resolve the Supabase JWT in `Authorization: Bearer` to a league member. */
export async function requireUser(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = req.headers.authorization?.replace(/^Bearer /, '');
    if (!token) throw new ApiError(401, 'Not signed in');
    const { data, error } = await db().auth.getUser(token);
    if (error || !data.user?.email) throw new ApiError(401, 'Session expired');
    const email = data.user.email.toLowerCase();

    let profile = must(await db().from('profile').select('id, is_commissioner').eq('id', data.user.id).maybeSingle());
    if (!profile) throw new ApiError(403, 'Not a league member');
    // The configured commissioner email is promoted automatically.
    if (email === env.commissionerEmail && !profile.is_commissioner) {
      must(await db().from('profile').update({ is_commissioner: true }).eq('id', profile.id));
      profile = { ...profile, is_commissioner: true };
    }

    const team = must(await db().from('team').select('id').eq('owner_id', data.user.id).maybeSingle());
    req.caller = { id: data.user.id, email, isCommissioner: profile.is_commissioner, teamId: team?.id ?? null };
    next();
  } catch (e) {
    next(e);
  }
}

export function requireCommissioner(req: Request, _res: Response, next: NextFunction) {
  if (!req.caller?.isCommissioner) return next(new ApiError(403, 'Commissioner only'));
  next();
}
