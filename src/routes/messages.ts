import {Router, Request, Response} from 'express';
import {supabase} from '../db/supabase';
import {requireAuth} from '../middleware/auth';

const router = Router();
router.use(requireAuth);

// GET /messages/:conversationId?cursor=<iso_date>&limit=50
router.get('/:conversationId', async (req: Request, res: Response): Promise<void> => {
  const userId = req.user.sub;
  const {conversationId} = req.params;
  const limit = Math.min(Number(req.query.limit ?? 50), 100);
  const cursor = req.query.cursor as string | undefined;

  // Verify participant
  const {data: participant} = await supabase
    .from('conversation_participants')
    .select('user_id')
    .eq('conversation_id', conversationId)
    .eq('user_id', userId)
    .single();

  if (!participant) {
    res.status(403).json({error: 'Not a participant'});
    return;
  }

  let query = supabase
    .from('messages')
    .select('*, users!sender_id(id, name)')
    .eq('conversation_id', conversationId)
    .eq('is_deleted', false)
    .order('created_at', {ascending: false})
    .limit(limit);

  if (cursor) {
    query = query.lt('created_at', cursor);
  }

  const {data: messages, error} = await query;

  if (error) {
    res.status(500).json({error: error.message});
    return;
  }

  // Return in ascending order for the client to display
  const sorted = (messages ?? []).reverse();
  res.json(sorted);
});

export default router;
