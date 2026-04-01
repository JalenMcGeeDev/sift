// deliver-finds — Supabase Edge Function
//
// Takes approved find candidates, publishes them to the `finds` table,
// matches them to users based on interest categories, and creates
// deliveries for both strangers and friends.
//
// Strangers: `daily_find_deliveries` with auto-formed 3-person groups.
// Friends:   `friend_find_deliveries` (no auto-grouping — users form
//            their own friend_groups via the share flow).
//
// Each user gets TWO different finds per day — one per section.
//
// Designed to run once daily via cron, after editors have approved
// candidates for the day.

declare const Deno: { serve(handler: (req: Request) => Response | Promise<Response>): void };

import { createServiceClient, errorResponse, json } from '../_shared/supabase.ts';
import type { FindCandidate, InterestCategory } from '../_shared/types.ts';

// ── Helpers ─────────────────────────────────────────────────

function shuffleArray<T>(arr: T[]): T[] {
  const shuffled = [...arr];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/** Round-robin distribute shuffled items into N buckets */
function distributeUsers<T>(items: T[], bucketCount: number): T[][] {
  const shuffled = shuffleArray(items);
  const buckets: T[][] = Array.from({ length: bucketCount }, () => []);
  for (let i = 0; i < shuffled.length; i++) {
    buckets[i % bucketCount].push(shuffled[i]);
  }
  return buckets;
}

/** Send Expo push notifications to a list of user IDs */
async function sendPushNotifications(
  supabase: ReturnType<typeof createServiceClient>,
  userIds: string[],
  title: string,
  body: string,
) {
  if (!userIds.length) return;

  const { data: tokens } = await supabase
    .from('push_tokens')
    .select('token')
    .in('user_id', userIds);

  if (!tokens?.length) {
    console.log(`No push tokens found for ${userIds.length} user(s)`);
    return;
  }

  const messages = tokens.map((t: { token: string }) => ({
    to: t.token,
    sound: 'default',
    title,
    body,
  }));

  // Expo push API accepts batches of up to 100
  for (let i = 0; i < messages.length; i += 100) {
    const batch = messages.slice(i, i + 100);
    try {
      const res = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(batch),
      });
      const result = await res.json();
      console.log(`Push batch sent (${batch.length}):`, JSON.stringify(result.data?.length ?? result));
    } catch (err) {
      console.error('Push send error:', err);
    }
  }
}

// ── Main Handler ────────────────────────────────────────────

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  try {
    const supabase = createServiceClient();

    // 1. Get approved candidates that haven't been published yet
    const { data: candidates, error: candErr } = await supabase
      .from('find_candidates')
      .select('*')
      .eq('status', 'approved')
      .order('quality_score', { ascending: false });

    if (candErr) throw candErr;
    if (!candidates?.length) {
      return json({ message: 'No approved candidates to deliver', delivered: 0 });
    }

    // Group candidates by category
    const byCategory = new Map<InterestCategory, FindCandidate[]>();
    for (const c of candidates as FindCandidate[]) {
      const list = byCategory.get(c.category) || [];
      list.push(c);
      byCategory.set(c.category, list);
    }

    let strangerDeliveries = 0;
    let friendDeliveries = 0;
    let groupsFormed = 0;

    // Track users delivered within this run to enforce 1 per user
    const deliveredStrangerThisRun = new Set<string>();
    const deliveredFriendThisRun = new Set<string>();

    // 2. For each category with candidates, find matching users
    for (const [category, categoryCandidates] of byCategory) {
      // Split candidates: even indices → stranger pool, odd → friend pool
      const strangerPool: FindCandidate[] = [];
      const friendPool: FindCandidate[] = [];
      for (let ci = 0; ci < categoryCandidates.length; ci++) {
        if (ci % 2 === 0) strangerPool.push(categoryCandidates[ci]);
        else friendPool.push(categoryCandidates[ci]);
      }

      // Track published find IDs for potential reuse in friend deliveries
      const publishedFindIds = new Map<string, string>();

      // Find users who have this category in their interests
      const { data: users, error: usersErr } = await supabase
        .from('profiles')
        .select('id, interests')
        .eq('onboarding_completed', true)
        .eq('is_access_gated', false);

      if (usersErr) throw usersErr;
      if (!users?.length) continue;

      // Filter to users whose interests include this category
      const typedUsers = users as { id: string; interests: string[] }[];
      const matchingUsers = typedUsers.filter((u) =>
        u.interests.some((i) => i.toLowerCase().includes(category))
      );

      if (!matchingUsers.length) {
        console.log(`No users matched for category: ${category}`);
        continue;
      }

      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      // ── Stranger deliveries ───────────────────────────────

      // Check which users already received a stranger find today
      const { data: existingStrangerDeliveries } = await supabase
        .from('daily_find_deliveries')
        .select('user_id')
        .gte('delivered_at', todayStart.toISOString());

      const alreadyDeliveredStranger = new Set(
        (existingStrangerDeliveries ?? []).map((d: { user_id: string }) => d.user_id)
      );

      const eligibleStrangerUsers = matchingUsers.filter(
        (u) => !alreadyDeliveredStranger.has(u.id) && !deliveredStrangerThisRun.has(u.id)
      );

      if (eligibleStrangerUsers.length && strangerPool.length) {
        // Cap stranger finds: need at least 3 users per find for group formation
        const maxStrangerFinds = Math.max(1, Math.floor(eligibleStrangerUsers.length / 3));
        const numStrangerFinds = Math.min(strangerPool.length, maxStrangerFinds);
        const strangerBuckets = distributeUsers(eligibleStrangerUsers, numStrangerFinds);

        console.log(`Distributing ${eligibleStrangerUsers.length} stranger users across ${numStrangerFinds} finds for "${category}"`);

        for (let bi = 0; bi < strangerBuckets.length; bi++) {
          const bucketUsers = strangerBuckets[bi];
          if (!bucketUsers.length) continue;
          const candidate = strangerPool[bi];

          const { data: strangerFind, error: sfErr } = await supabase
            .from('finds')
            .insert({
              title: candidate.title,
              url: candidate.url,
              content_type: candidate.content_type,
              source_name: candidate.source_name,
              category: candidate.category,
              prompts: candidate.prompts,
              webview_verified: candidate.webview_ok ?? false,
            })
            .select()
            .single();

          if (sfErr) {
            console.error(`Failed to publish stranger find: ${sfErr.message}`);
            continue;
          }

          publishedFindIds.set(candidate.id, strangerFind.id);

          await supabase
            .from('find_candidates')
            .update({ status: 'published', published_at: new Date().toISOString() })
            .eq('id', candidate.id);

          const chatClosesAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

          const deliveries = bucketUsers.map((u) => ({
            user_id: u.id,
            find_id: strangerFind.id,
            delivered_at: new Date().toISOString(),
            chat_closes_at: chatClosesAt,
          }));

          const { error: delErr } = await supabase
            .from('daily_find_deliveries')
            .insert(deliveries);

          if (delErr) {
            console.error(`Stranger delivery insert error: ${delErr.message}`);
          } else {
            strangerDeliveries += bucketUsers.length;
            for (const u of bucketUsers) deliveredStrangerThisRun.add(u.id);
            console.log(`  Delivered stranger find "${candidate.title}" to ${bucketUsers.length} users`);

            await sendPushNotifications(
              supabase,
              bucketUsers.map((u) => u.id),
              'Your daily Find is here ✨',
              candidate.title,
            );
          }

          // Form groups of 3 within this bucket
          const shuffled = shuffleArray(bucketUsers.map((u) => u.id));

          for (let i = 0; i + 2 < shuffled.length; i += 3) {
            const groupMembers = shuffled.slice(i, i + 3);

            const { data: group, error: grpErr } = await supabase
              .from('groups')
              .insert({
                find_id: strangerFind.id,
                closes_at: chatClosesAt,
              })
              .select()
              .single();

            if (grpErr) {
              console.error(`Group creation error: ${grpErr.message}`);
              continue;
            }

            const memberInserts = (groupMembers as string[]).map((userId) => ({
              group_id: group.id,
              user_id: userId,
            }));

            const { error: memErr } = await supabase
              .from('group_members')
              .insert(memberInserts);

            if (memErr) {
              console.error(`Group member insert error: ${memErr.message}`);
            } else {
              groupsFormed++;
            }
          }

          const leftover = shuffled.length % 3;
          if (leftover > 0) {
            console.log(`  ${leftover} user(s) in solo reflection mode for strangers: ${category}`);
          }
        }
      }

      // ── Friend deliveries ─────────────────────────────────

      const { data: existingFriendDeliveries } = await supabase
        .from('friend_find_deliveries')
        .select('user_id')
        .gte('delivered_at', todayStart.toISOString());

      const alreadyDeliveredFriend = new Set(
        (existingFriendDeliveries ?? []).map((d: { user_id: string }) => d.user_id)
      );

      const eligibleFriendUsers = matchingUsers.filter(
        (u) => !alreadyDeliveredFriend.has(u.id) && !deliveredFriendThisRun.has(u.id)
      );

      if (eligibleFriendUsers.length) {
        // Use friend pool if available, otherwise fall back to stranger pool
        const effectiveFriendPool = friendPool.length > 0 ? friendPool : strangerPool;
        const numFriendFinds = Math.min(effectiveFriendPool.length, Math.max(1, Math.ceil(eligibleFriendUsers.length / 25)));
        const friendBuckets = distributeUsers(eligibleFriendUsers, numFriendFinds);

        console.log(`Distributing ${eligibleFriendUsers.length} friend users across ${numFriendFinds} finds for "${category}"`);

        const strangerPushUsers = new Set(
          eligibleStrangerUsers?.map((u: { id: string }) => u.id) ?? []
        );

        for (let bi = 0; bi < friendBuckets.length; bi++) {
          const bucketUsers = friendBuckets[bi];
          if (!bucketUsers.length) continue;
          const candidate = effectiveFriendPool[bi];

          let friendFindId: string;
          const isReuse = publishedFindIds.has(candidate.id);

          if (isReuse) {
            // Already published during stranger delivery — reuse
            friendFindId = publishedFindIds.get(candidate.id)!;
          } else {
            const { data: friendFind, error: ffErr } = await supabase
              .from('finds')
              .insert({
                title: candidate.title,
                url: candidate.url,
                content_type: candidate.content_type,
                source_name: candidate.source_name,
                category: candidate.category,
                prompts: candidate.prompts,
                webview_verified: candidate.webview_ok ?? false,
              })
              .select()
              .single();

            if (ffErr) {
              console.error(`Failed to publish friend find: ${ffErr.message}`);
              continue;
            }

            await supabase
              .from('find_candidates')
              .update({ status: 'published', published_at: new Date().toISOString() })
              .eq('id', candidate.id);

            friendFindId = friendFind.id;
          }

          const fDeliveries = bucketUsers.map((u) => ({
            user_id: u.id,
            find_id: friendFindId,
            delivered_at: new Date().toISOString(),
          }));

          const { error: fDelErr } = await supabase
            .from('friend_find_deliveries')
            .insert(fDeliveries);

          if (fDelErr) {
            console.error(`Friend delivery insert error: ${fDelErr.message}`);
          } else {
            friendDeliveries += bucketUsers.length;
            for (const u of bucketUsers) deliveredFriendThisRun.add(u.id);
            console.log(`  Delivered friend find "${candidate.title}" to ${bucketUsers.length} users${isReuse ? ' (reused)' : ''}`);

            const friendOnlyUsers = bucketUsers
              .map((u) => u.id)
              .filter((id) => !strangerPushUsers.has(id));
            if (friendOnlyUsers.length) {
              await sendPushNotifications(
                supabase,
                friendOnlyUsers,
                'Your daily Find is here ✨',
                candidate.title,
              );
            }
          }
        }
      }
    }

    return json({
      message: 'Delivery complete',
      stranger_finds_delivered: strangerDeliveries,
      friend_finds_delivered: friendDeliveries,
      groups_formed: groupsFormed,
    });
  } catch (err) {
    console.error('Delivery error:', err);
    return errorResponse(err instanceof Error ? err.message : 'Unknown error');
  }
});
