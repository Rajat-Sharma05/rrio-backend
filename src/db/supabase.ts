import {createClient} from '@supabase/supabase-js';
import {config} from '../config';

// Service-role client — bypasses RLS, for server-only use
export const supabase = createClient(config.supabaseUrl, config.supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
  global: {
    headers: {Authorization: `Bearer ${config.supabaseServiceKey}`},
  },
});
