import {Socket} from 'socket.io';
import {setTyping, clearTyping} from '../../db/redis';
import {TypingPayload} from '../../types';

export function registerTypingHandlers(socket: Socket, userId: string, userName: string): void {
  socket.on('typing:start', async (payload: TypingPayload) => {
    const {conversationId} = payload;
    await setTyping(conversationId, userId);
    // Broadcast to everyone else in the conversation room
    socket.to(conversationId).emit('typing:start', {conversationId, userId, userName});
  });

  socket.on('typing:stop', async (payload: TypingPayload) => {
    const {conversationId} = payload;
    await clearTyping(conversationId, userId);
    socket.to(conversationId).emit('typing:stop', {conversationId, userId});
  });
}
