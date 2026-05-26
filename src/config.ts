export const config = {
  supabaseUrl: process.env.SUPABASE_URL ?? '',
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  supabaseJwtSecret: process.env.SUPABASE_JWT_SECRET ?? '',
  redisUrl: process.env.REDIS_URL ?? '',
  port: Number(process.env.PORT ?? 3000),
  isDev: process.env.NODE_ENV !== 'production',
};

const missing = Object.entries(config)
  .filter(([k, v]) => k !== 'isDev' && !v)
  .map(([k]) => k);

if (missing.length > 0) {
  console.error(`Missing env vars: ${missing.join(', ')}`);
  process.exit(1);
}
