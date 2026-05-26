import {Server, Socket} from 'socket.io';
import {setUserOnline, setUserOffline, refreshPresence} from '../../db/redis';

export function registerPresenceHandlers(io: Server, socket: Socket, userId: string): void {
  // Mark online immediately on connect
  setUserOnline(userId).then(() => {
    socket.broadcast.emit('user:online', {userId});
  });

  // Heartbeat — client sends every 30s to refresh TTL
  socket.on('heartbeat', async () => {
    await refreshPresence(userId);
  });

  // On disconnect mark offline and notify all sockets
  socket.on('disconnect', async () => {
    await setUserOffline(userId);
    io.emit('user:offline', {userId});
  });
}
