import {Server} from 'socket.io';
import {createAdapter} from '@socket.io/redis-adapter';
import {pubClient, subClient} from '../db/redis';
import {verifySocketToken} from '../middleware/auth';
import {registerPresenceHandlers} from './handlers/presence';
import {registerTypingHandlers} from './handlers/typing';
import {registerMessageHandlers} from './handlers/message';

export async function setupSocket(io: Server): Promise<void> {
  // Wire up Redis adapter so multiple server instances share events
  await Promise.all([pubClient.connect(), subClient.connect()]);
  io.adapter(createAdapter(pubClient, subClient));
  console.log('[Socket.IO] Redis adapter ready');

  // Auth middleware — runs before every connection
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) {
      return next(new Error('Missing auth token'));
    }
    const payload = await verifySocketToken(token);
    if (!payload) {
      return next(new Error('Invalid auth token'));
    }
    (socket as any).user = payload;
    next();
  });

  io.on('connection', socket => {
    const user = (socket as any).user;
    const userId: string = user.sub;
    const userName: string = user.name ?? user.email;

    console.log(`[Socket.IO] connected: ${userName} (${socket.id})`);

    registerPresenceHandlers(io, socket, userId);
    registerTypingHandlers(socket, userId, userName);
    registerMessageHandlers(io, socket, userId);
  });
}
