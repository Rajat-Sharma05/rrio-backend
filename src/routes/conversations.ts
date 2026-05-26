import {Router, Request, Response} from 'express';
import {supabase} from '../db/supabase';
import {isUserOnline} from '../db/redis';
import {requireAuth} from '../middleware/auth';

const router = Router();
router.use(requireAuth);

// GET /conversations — list all conversations for the current user
router.get('/', async (req: Request, res: Response): Promise<void> => {
  const userId = req.user.sub;

  const {data: participations, error} = await supabase
    .from('conversation_participants')
    .select(`
      is_pinned,
      unread_count,
      conversations (
        id, name, is_group, group_description, last_activity, created_at,
        conversation_participants (
          is_pinned,
          users ( id, name, about )
        ),
        messages ( id, sender_id, text, type, status, created_at )
      )
    `)
    .eq('user_id', userId)
    .order('last_activity', {referencedTable: 'conversations', ascending: false});

  if (error) {
    res.status(500).json({error: error.message});
    return;
  }

  // Enrich with online status for DM participants
  const enriched = await Promise.all(
    (participations ?? []).map(async p => {
      const conv = p.conversations as any;
      const participants = (conv.conversation_participants ?? []).map((cp: any) => ({
        ...cp.users,
        isOnline: false,
      }));

      // Fetch online status for each participant
      await Promise.all(
        participants.map(async (u: any) => {
          u.isOnline = await isUserOnline(u.id);
        }),
      );

      // Last message only
      const msgs = conv.messages ?? [];
      const lastMessage = msgs.sort(
        (a: any, b: any) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
      );

      return {
        id: conv.id,
        name: conv.name,
        isGroup: conv.is_group,
        groupDescription: conv.group_description,
        lastActivity: conv.last_activity,
        createdAt: conv.created_at,
        isPinned: p.is_pinned,
        unreadCount: p.unread_count,
        participants,
        messages: lastMessage,
      };
    }),
  );

  res.json(enriched);
});

// POST /conversations — create a new DM or group
router.post('/', async (req: Request, res: Response): Promise<void> => {
  const userId = req.user.sub;
  const {name, isGroup, participantIds, groupDescription} = req.body as {
    name: string;
    isGroup: boolean;
    participantIds: string[];
    groupDescription?: string;
  };

  if (!participantIds?.length) {
    res.status(400).json({error: 'participantIds is required'});
    return;
  }

  const {data: conv, error} = await supabase
    .from('conversations')
    .insert({
      name,
      is_group: isGroup ?? false,
      group_description: groupDescription ?? null,
      created_by: userId,
      last_activity: new Date().toISOString(),
    })
    .select()
    .single();

  if (error || !conv) {
    res.status(500).json({error: error?.message ?? 'Failed to create conversation'});
    return;
  }

  // Add all participants including the creator
  const allParticipants = Array.from(new Set([userId, ...participantIds]));
  await supabase.from('conversation_participants').insert(
    allParticipants.map(uid => ({
      conversation_id: conv.id,
      user_id: uid,
      unread_count: 0,
      is_pinned: false,
    })),
  );

  res.status(201).json(conv);
});

// GET /conversations/users/search?q=name — find users (returns all if q empty)
router.get('/users/search', async (req: Request, res: Response): Promise<void> => {
  const q = (req.query.q as string) ?? '';

  let query = supabase
    .from('users')
    .select('id, name, about')
    .neq('id', req.user.sub)
    .order('name', {ascending: true})
    .limit(50);

  if (q.length >= 1) {
    query = query.ilike('name', `%${q}%`);
  }

  const {data} = await query;
  res.json(data ?? []);
});

export default router;
