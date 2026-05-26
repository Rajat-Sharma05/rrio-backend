export interface DbUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  about: string;
  avatar_url?: string;
  created_at: string;
}

export interface DbConversation {
  id: string;
  name: string;
  is_group: boolean;
  group_description?: string;
  created_by: string;
  created_at: string;
  last_activity: string;
}

export interface DbMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  text: string;
  type: 'text' | 'image' | 'voice' | 'system';
  status: 'sent' | 'delivered' | 'read';
  is_deleted: boolean;
  created_at: string;
}

export interface DbParticipant {
  conversation_id: string;
  user_id: string;
  is_pinned: boolean;
  unread_count: number;
  joined_at: string;
}

// Socket payload types
export interface SendMessagePayload {
  conversationId: string;
  text: string;
  tempId: string; // client-generated id for optimistic UI
}

export interface TypingPayload {
  conversationId: string;
}

export interface JoinConversationPayload {
  conversationId: string;
}

export interface MarkReadPayload {
  conversationId: string;
  messageId: string;
}

// Enriched types sent to clients
export interface ClientMessage {
  id: string;
  tempId?: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  text: string;
  type: string;
  status: string;
  createdAt: string;
}

export interface ClientUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  about: string;
  isOnline: boolean;
}

// Attached by auth middleware to socket
export interface AuthPayload {
  sub: string;   // user id
  email: string;
  name: string;
}
