import {Router, Request, Response} from 'express';
import {supabase} from '../db/supabase';
import {requireAuth} from '../middleware/auth';

const router = Router();

// POST /auth/register
router.post('/register', async (req: Request, res: Response): Promise<void> => {
  const {email, password, name, phone} = req.body as {
    email: string; password: string; name: string; phone?: string;
  };

  if (!email || !password || !name) {
    res.status(400).json({error: 'email, password and name are required'});
    return;
  }

  // Create auth user via Supabase Auth
  const {data: authData, error: authError} = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {name},
  });

  if (authError || !authData.user) {
    res.status(400).json({error: authError?.message ?? 'Registration failed'});
    return;
  }

  // Insert public profile
  const {error: profileError} = await supabase.from('users').insert({
    id: authData.user.id,
    name,
    email,
    phone: phone ?? null,
    about: 'Hey there! I am using ChatApp',
  });

  if (profileError) {
    console.error('[register] profile insert failed:', profileError.message, profileError.details);
    // Clean up the auth user so the email can be reused
    await supabase.auth.admin.deleteUser(authData.user.id);
    res.status(500).json({error: `Failed to create user profile: ${profileError.message}`});
    return;
  }

  res.status(201).json({userId: authData.user.id});
});

// POST /auth/login
router.post('/login', async (req: Request, res: Response): Promise<void> => {
  const {email, password} = req.body as {email: string; password: string};

  if (!email || !password) {
    res.status(400).json({error: 'email and password are required'});
    return;
  }

  const {data, error} = await supabase.auth.signInWithPassword({email, password});

  if (error || !data.session) {
    res.status(401).json({error: 'Invalid email or password'});
    return;
  }

  let {data: profile} = await supabase
    .from('users')
    .select('*')
    .eq('id', data.user.id)
    .single();

  // Backfill: if profile is missing (e.g. earlier registration failed mid-way),
  // create it now from auth metadata so the user can log in.
  if (!profile) {
    const name = (data.user.user_metadata?.name as string) ?? email.split('@')[0];
    const {data: inserted} = await supabase
      .from('users')
      .insert({
        id: data.user.id,
        name,
        email,
        about: 'Hey there! I am using ChatApp',
      })
      .select('*')
      .single();
    profile = inserted;
  }

  res.json({
    token: data.session.access_token,
    refreshToken: data.session.refresh_token,
    user: profile,
  });
});

// POST /auth/refresh
router.post('/refresh', async (req: Request, res: Response): Promise<void> => {
  const {refreshToken} = req.body as {refreshToken: string};

  if (!refreshToken) {
    res.status(400).json({error: 'refreshToken is required'});
    return;
  }

  const {data, error} = await supabase.auth.refreshSession({refresh_token: refreshToken});

  if (error || !data.session) {
    res.status(401).json({error: 'Invalid refresh token'});
    return;
  }

  res.json({
    token: data.session.access_token,
    refreshToken: data.session.refresh_token,
  });
});

// GET /auth/me
router.get('/me', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const {data, error} = await supabase
    .from('users')
    .select('*')
    .eq('id', req.user.sub)
    .single();

  if (error || !data) {
    res.status(404).json({error: 'User not found'});
    return;
  }
  res.json(data);
});

export default router;
