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

    // Delete profile row first (cascades to friendships, push_tokens, etc.)
    const { error: profileErr } = await adminClient
      .from('profiles')
      .delete()
      .eq('id', user.id);

    if (profileErr) {
      console.error('Failed to delete profile:', profileErr);
      return errorResponse('Failed to delete profile', 500);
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
