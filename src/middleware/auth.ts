import {Request, Response, NextFunction} from 'express';
import {supabase} from '../db/supabase';
import {AuthPayload} from '../types';

declare global {
  namespace Express {
    interface Request {
      user: AuthPayload;
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({error: 'Missing authorization header'});
    return;
  }
  const token = header.slice(7);
  const {data, error} = await supabase.auth.getUser(token);
  if (error || !data.user) {
    console.error('[auth] getUser failed:', error?.message);
    res.status(401).json({error: 'Invalid or expired token'});
    return;
  }
  req.user = {
    sub: data.user.id,
    email: data.user.email ?? '',
    name: (data.user.user_metadata?.name as string) ?? '',
  };
  next();
}

export async function verifySocketToken(token: string): Promise<AuthPayload | null> {
  const {data, error} = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return {
    sub: data.user.id,
    email: data.user.email ?? '',
    name: (data.user.user_metadata?.name as string) ?? '',
  };
}
