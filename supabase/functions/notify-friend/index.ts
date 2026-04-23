// notify-friend — Supabase Edge Function
//
// Sends push notifications for friend-related events.
// POST with JSON body:
//   { "user_ids": ["uuid", ...], "from_name": "Alice", "type": "new_friend" | "find_shared" }

declare const Deno: { serve(handler: (req: Request) => Response | Promise<Response>): void };

import { createServiceClient, errorResponse, json } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  try {
    const { user_ids, from_name, type } = await req.json();

    if (!Array.isArray(user_ids) || !user_ids.length || !from_name || !type) {
      return errorResponse('Need user_ids (string[]), from_name (string), and type', 400);
    }

    if (!['new_friend', 'find_shared', 'friend_request', 'friend_accepted'].includes(type)) {
      return errorResponse('type must be new_friend, find_shared, friend_request, or friend_accepted', 400);
    }

    const supabase = createServiceClient();

    // Look up push tokens for the target users
    const { data: tokens } = await supabase
      .from('push_tokens')
      .select('token')
      .in('user_id', user_ids);

    if (!tokens?.length) {
      return json({ sent: 0, reason: 'no_tokens' });
    }

    // Build notification content
    let title: string;
    let body: string;

    if (type === 'friend_request') {
      title = 'Friend Invite 👋';
      body = `${from_name} wants to share discussions with you on Find!`;
    } else if (type === 'friend_accepted') {
      title = 'Friend request accepted! 🎉';
      body = `${from_name} accepted your friend request!`;
    } else if (type === 'new_friend') {
      title = 'New friend! 🎉';
      body = `${from_name} joined Finds and is now your friend!`;
    } else {
      title = 'A friend shared a find with you';
      body = `${from_name} shared a find with you!`;
    }

    const messages = tokens.map((t: { token: string }) => ({
      to: t.token,
      sound: 'default',
      title,
      body,
      data: { type },
    }));

    // Send via Expo push API (batches of 100)
    let sent = 0;
    for (let i = 0; i < messages.length; i += 100) {
      const batch = messages.slice(i, i + 100);
      try {
        const res = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(batch),
        });
        const result = await res.json();
        sent += batch.length;
        console.log(`Push batch sent (${batch.length}):`, JSON.stringify(result.data?.length ?? result));
      } catch (err) {
        console.error('Push send error:', err);
      }
    }

    // Persist to notifications table
    const rows = user_ids.map((uid: string) => ({
      user_id: uid,
      type: type === 'new_friend' ? 'new_friend'
           : type === 'friend_request' ? 'friend_request'
           : type === 'friend_accepted' ? 'friend_accepted'
           : 'find_shared',
      payload: { title, body, type, from_name },
    }));

    const { error: notifErr } = await supabase
      .from('notifications')
      .insert(rows);

    if (notifErr) {
      console.error('Notification insert error:', notifErr.message);
    }

    return json({ sent });
  } catch (err) {
    console.error('notify-friend error:', err);
    return errorResponse(String(err), 500);
  }
});
