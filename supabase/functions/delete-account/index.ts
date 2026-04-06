// delete-account — Supabase Edge Function
//
// Deletes the calling user's profile row and auth account using the service role.
// Must be called with a valid user JWT (Authorization header).
// Profile deletion cascades to friendships, push_tokens, etc.

declare const Deno: { serve(handler: (req: Request) => Response | Promise<Response>): void };

import { createServiceClient, errorResponse, json } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  try {
    const adminClient = createServiceClient();

    // Verify caller's JWT to get user ID
    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace('Bearer ', '');

    const { data: { user }, error: userErr } = await adminClient.auth.getUser(token);
    if (userErr || !user) {
      return errorResponse('Invalid or expired token', 401);
    }

    // Clean up user data before profile deletion.
    // Messages are PRESERVED (user_id set to NULL via FK ON DELETE SET NULL)
    // so other users can still see the conversation thread.

    // Delete this user's reactions and votes (these reference profiles with CASCADE)
    await adminClient.from('group_message_reactions').delete().eq('user_id', user.id);
    await adminClient.from('personal_message_reactions').delete().eq('user_id', user.id);
    await adminClient.from('message_votes').delete().eq('voter_id', user.id);
    await adminClient.from('friend_message_votes').delete().eq('voter_id', user.id);

    // Delete group memberships, votes, deliveries, relationships
    await adminClient.from('personal_group_members').delete().eq('user_id', user.id);
    await adminClient.from('find_group_members').delete().eq('user_id', user.id);
    await adminClient.from('post_session_votes').delete().eq('voter_id', user.id);
    await adminClient.from('post_session_votes').delete().eq('target_id', user.id);
    await adminClient.from('group_find_deliveries').delete().eq('user_id', user.id);
    await adminClient.from('personal_find_deliveries').delete().eq('user_id', user.id);
    await adminClient.from('friendships').delete().eq('user_id', user.id);
    await adminClient.from('friendships').delete().eq('friend_id', user.id);
    await adminClient.from('connections').delete().eq('user_id', user.id);
    await adminClient.from('connections').delete().eq('connected_user_id', user.id);
    await adminClient.from('push_tokens').delete().eq('user_id', user.id);
    await adminClient.from('find_ratings').delete().eq('user_id', user.id);
    await adminClient.from('find_reads').delete().eq('user_id', user.id);

    // Delete profile row — messages' user_id will be set to NULL (ON DELETE SET NULL)
    const { error: profileErr } = await adminClient
      .from('profiles')
      .delete()
      .eq('id', user.id);

    if (profileErr) {
      console.error('Failed to delete profile:', JSON.stringify(profileErr));
      return errorResponse(`Failed to delete profile: ${profileErr.message} (${profileErr.code})`, 500);
    }

    // Delete auth user
    const { error: deleteErr } = await adminClient.auth.admin.deleteUser(user.id);
    if (deleteErr) {
      console.error('Failed to delete auth user:', deleteErr);
      return errorResponse('Failed to delete auth account', 500);
    }

    return json({ success: true });
  } catch (err) {
    console.error('delete-account error:', err);
    return errorResponse('Internal server error', 500);
  }
});
