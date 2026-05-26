import Redis from 'ioredis';
import {config} from '../config';

function createRedisClient(name: string): Redis {
  const client = new Redis(config.redisUrl, {
    maxRetriesPerRequest: null, // required for Socket.IO adapter
    enableReadyCheck: false,
    tls: {rejectUnauthorized: false}, // Upstash requires TLS
    lazyConnect: true,
  });
  client.on('connect', () => console.log(`[Redis:${name}] connected`));
  client.on('error', err => console.error(`[Redis:${name}] error`, err.message));
  return client;
}

// Two clients: one for pub, one for sub (Socket.IO adapter requirement)
export const pubClient = createRedisClient('pub');
export const subClient = createRedisClient('sub');

// General-purpose client for presence/typing/etc.
export const redis = createRedisClient('main');

// ── Presence helpers ───────────────────────────────────────────────

const ONLINE_TTL = 60; // seconds; refreshed on heartbeat

export async function setUserOnline(userId: string): Promise<void> {
  await redis.setex(`online:${userId}`, ONLINE_TTL, '1');
}

export async function setUserOffline(userId: string): Promise<void> {
  await redis.del(`online:${userId}`);
}

export async function isUserOnline(userId: string): Promise<boolean> {
  const val = await redis.get(`online:${userId}`);
  return val === '1';
}

export async function refreshPresence(userId: string): Promise<void> {
  await redis.expire(`online:${userId}`, ONLINE_TTL);
}

// ── Typing helpers ─────────────────────────────────────────────────

const TYPING_TTL = 4; // seconds

export async function setTyping(conversationId: string, userId: string): Promise<void> {
  await redis.setex(`typing:${conversationId}:${userId}`, TYPING_TTL, '1');
}

export async function clearTyping(conversationId: string, userId: string): Promise<void> {
  await redis.del(`typing:${conversationId}:${userId}`);
}
