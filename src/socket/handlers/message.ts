import {Server, Socket} from 'socket.io';
import {supabase} from '../../db/supabase';
import {SendMessagePayload, MarkReadPayload, JoinConversationPayload, ClientMessage} from '../../types';

export function registerMessageHandlers(io: Server, socket: Socket, userId: string): void {

  // Join a conversation room to receive real-time events for it
  socket.on('conversation:join', async (payload: JoinConversationPayload) => {
    const {conversationId} = payload;

    // Verify user is a participant before joining the room
    const {data} = await supabase
      .from('conversation_participants')
      .select('user_id')
      .eq('conversation_id', conversationId)
      .eq('user_id', userId)
      .single();

    if (!data) return;
    socket.join(conversationId);
  });

  socket.on('conversation:leave', (payload: JoinConversationPayload) => {
    socket.leave(payload.conversationId);
  });

  // Send a new message
  socket.on('message:send', async (payload: SendMessagePayload, ack) => {
    const {conversationId, text, tempId} = payload;

    // Check participant
    const {data: participant} = await supabase
      .from('conversation_participants')
      .select('user_id')
      .eq('conversation_id', conversationId)
      .eq('user_id', userId)
      .single();

    if (!participant) {
      if (ack) ack({error: 'Not a participant'});
      return;
    }

    // Persist message
    const {data: message, error} = await supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        sender_id: userId,
        text: text.trim(),
        type: 'text',
        status: 'sent',
      })
      .select('*, users!sender_id(name)')
      .single();

    if (error || !message) {
      if (ack) ack({error: 'Failed to save message'});
      return;
    }

    // Update last_activity on conversation
    await supabase
      .from('conversations')
      .update({last_activity: message.created_at})
      .eq('id', conversationId);

    // Increment unread for all other participants
    await supabase.rpc('increment_unread', {
      p_conversation_id: conversationId,
      p_sender_id: userId,
    });

    const clientMessage: ClientMessage = {
      id: message.id,
      tempId,
      conversationId,
      senderId: userId,
      senderName: (message.users as {name: string}).name,
      text: message.text,
      type: message.type,
      status: message.status,
      createdAt: message.created_at,
    };

    // Broadcast to everyone in the room (including sender)
    io.to(conversationId).emit('message:new', clientMessage);

    // Acknowledge to sender
    if (ack) ack({ok: true, messageId: message.id});
  });

  // Mark messages as read
  socket.on('message:read', async (payload: MarkReadPayload) => {
    const {conversationId, messageId} = payload;

    await supabase
      .from('messages')
      .update({status: 'read'})
      .eq('id', messageId)
      .eq('conversation_id', conversationId);

    // Reset unread count for this user
    await supabase
      .from('conversation_participants')
      .update({unread_count: 0})
      .eq('conversation_id', conversationId)
      .eq('user_id', userId);

    // Notify the sender that their message was read
    io.to(conversationId).emit('message:read', {conversationId, messageId, readBy: userId});
  });
}
