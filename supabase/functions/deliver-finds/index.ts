// deliver-finds — Supabase Edge Function
//
// Takes approved find candidates, publishes them to the `finds` table,
// matches them to users based on interest categories, and creates
// deliveries for both groups and personal feeds.
//
// Groups:   `group_find_deliveries` with auto-formed 3-person groups.
//           Delivered every other day, only when enough users exist to
//           form at least one group of 3.
// Personal: `personal_find_deliveries` — 1 find per user per day.
//           (No auto-grouping — users form their own personal_groups
//            via the share flow.)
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

/** Send Expo push notifications to a list of user IDs and persist to notifications table */
async function sendPushNotifications(
  supabase: ReturnType<typeof createServiceClient>,
  userIds: string[],
  title: string,
  body: string,
  data?: Record<string, unknown>,
) {
  if (!userIds.length) return;

  const { data: tokens } = await supabase
    .from('push_tokens')
    .select('token')
    .in('user_id', userIds);

  if (!tokens?.length) {
    console.log(`No push tokens found for ${userIds.length} user(s)`);
  } else {
    const messages = tokens.map((t: { token: string }) => ({
      to: t.token,
      sound: 'default',
      title,
      body,
      ...(data ? { data } : {}),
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

  // Persist to notifications table
  const notifType = (data?.type as string) || 'new_finds';
  const rows = userIds.map((uid) => ({
    user_id: uid,
    type: notifType,
    payload: { title, body, ...data },
  }));

  const { error: notifErr } = await supabase
    .from('notifications')
    .insert(rows);

  if (notifErr) {
    console.error('Notification insert error:', notifErr.message);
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

    let groupDeliveries = 0;
    let personalDeliveries = 0;
    let groupsFormed = 0;

    // Track users delivered within this run to enforce 1 per user
    const deliveredGroupThisRun = new Set<string>();
    const deliveredPersonalThisRun = new Set<string>();
    // Track which find_id each user received as a group find (to prevent same-day duplicates)
    const userGroupFindId = new Map<string, string>();

    // ── Per-user every-other-day cadence for group delivery ─
    // Each user must have a 1-day gap between group deliveries.
    // If a user misses their day (no group formed), they retry next day.
    const yesterdayStart = new Date();
    yesterdayStart.setDate(yesterdayStart.getDate() - 1);
    yesterdayStart.setHours(0, 0, 0, 0);

    const { data: recentGroupDeliveries } = await supabase
      .from('group_find_deliveries')
      .select('user_id')
      .gte('delivered_at', yesterdayStart.toISOString());

    // Users who received a group find yesterday or today are ineligible
    const recentlyDeliveredGroup = new Set(
      (recentGroupDeliveries ?? []).map((d: { user_id: string }) => d.user_id)
    );
    console.log(`${recentlyDeliveredGroup.size} user(s) on group cooldown (delivered in last 1-2 days)`);

    // Pre-fetch users and interest map once (instead of per-category)
    const { data: allUsers, error: usersErr } = await supabase
      .from('profiles')
      .select('id, interests')
      .eq('onboarding_completed', true)
      .eq('is_access_gated', false);

    if (usersErr) throw usersErr;

    const { data: interestRows } = await supabase
      .from('interests')
      .select('id, category');
    const interestCategoryMap = new Map<string, string>(
      (interestRows ?? []).map((r: { id: string; category: string }) => [r.id, r.category])
    );

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    // Pre-fetch existing personal deliveries for today
    const { data: existingAllPersonalDeliveries } = await supabase
      .from('personal_find_deliveries')
      .select('user_id')
      .gte('delivered_at', todayStart.toISOString());

    const alreadyDeliveredPersonal = new Set(
      (existingAllPersonalDeliveries ?? []).map((d: { user_id: string }) => d.user_id)
    );

    // 2. For each category with candidates, find matching users
    for (const [category, categoryCandidates] of byCategory) {
      // Split candidates: even indices → group pool, odd → personal pool
      const groupPool: FindCandidate[] = [];
      const personalPool: FindCandidate[] = [];
      for (let ci = 0; ci < categoryCandidates.length; ci++) {
        if (ci % 2 === 0) groupPool.push(categoryCandidates[ci]);
        else personalPool.push(categoryCandidates[ci]);
      }

      // Track published find IDs for potential reuse in personal deliveries
      const publishedFindIds = new Map<string, string>();

      if (!allUsers?.length) continue;

      const typedUsers = allUsers as { id: string; interests: string[] }[];
      const matchingUsers = typedUsers.filter((u) =>
        u.interests.some((i) => interestCategoryMap.get(i) === category)
      );

      if (!matchingUsers.length) {
        console.log(`No users matched for category: ${category}`);
        continue;
      }

      // ── Group deliveries ─────────────────────────────────

      // Per-user cadence: skip users who got a group find yesterday or today
      const eligibleGroupUsers = matchingUsers.filter(
        (u) => !recentlyDeliveredGroup.has(u.id) && !deliveredGroupThisRun.has(u.id)
      );

      if (eligibleGroupUsers.length && groupPool.length) {
        // Cap group finds: need at least 3 users per find for group formation
        const maxGroupFinds = Math.max(1, Math.floor(eligibleGroupUsers.length / 3));
        const numGroupFinds = Math.min(groupPool.length, maxGroupFinds);
        const groupBuckets = distributeUsers(eligibleGroupUsers, numGroupFinds);

        console.log(`Distributing ${eligibleGroupUsers.length} group users across ${numGroupFinds} finds for "${category}"`);

        for (let bi = 0; bi < groupBuckets.length; bi++) {
          const bucketUsers = groupBuckets[bi];
          if (!bucketUsers.length) continue;
          const candidate = groupPool[bi];

          const { data: groupFind, error: sfErr } = await supabase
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
            console.error(`Failed to publish group find: ${sfErr.message}`);
            continue;
          }

          publishedFindIds.set(candidate.id, groupFind.id);

          await supabase
            .from('find_candidates')
            .update({ status: 'published', published_at: new Date().toISOString() })
            .eq('id', candidate.id);

          const chatClosesAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

          // Form groups of 3 first — only deliver to users who land in a group
          const shuffled = shuffleArray(bucketUsers.map((u) => u.id));
          const groupedUserIds: string[] = [];

          // Batch: build all group inserts, then insert all at once
          const groupInserts: { find_id: string; closes_at: string }[] = [];
          const memberBatches: string[][] = [];
          for (let i = 0; i + 2 < shuffled.length; i += 3) {
            groupInserts.push({ find_id: groupFind.id, closes_at: chatClosesAt });
            memberBatches.push(shuffled.slice(i, i + 3));
          }

          if (groupInserts.length) {
            const { data: groups, error: grpErr } = await supabase
              .from('find_groups')
              .insert(groupInserts)
              .select();

            if (grpErr || !groups?.length) {
              console.error(`Group creation error: ${grpErr?.message}`);
            } else {
              const allMemberInserts: { group_id: string; user_id: string }[] = [];
              for (let gi = 0; gi < groups.length; gi++) {
                for (const userId of memberBatches[gi]) {
                  allMemberInserts.push({ group_id: groups[gi].id, user_id: userId });
                }
                groupedUserIds.push(...memberBatches[gi]);
              }

              const { error: memErr } = await supabase
                .from('find_group_members')
                .insert(allMemberInserts);

              if (memErr) {
                console.error(`Group member insert error: ${memErr.message}`);
              } else {
                groupsFormed += groups.length;
              }
            }
          }

          const leftover = shuffled.length % 3;
          if (leftover > 0) {
            console.log(`  ${leftover} user(s) skipped (not enough for a group): ${category}`);
          }

          // Only deliver to users who were placed in a group
          if (groupedUserIds.length === 0) {
            console.log(`  No groups formed for "${candidate.title}" — skipping delivery`);
            continue;
          }

          const deliveries = groupedUserIds.map((uid) => ({
            user_id: uid,
            find_id: groupFind.id,
            delivered_at: new Date().toISOString(),
            chat_closes_at: chatClosesAt,
          }));

          const { error: delErr } = await supabase
            .from('group_find_deliveries')
            .insert(deliveries);

          if (delErr) {
            console.error(`Group delivery insert error: ${delErr.message}`);
          } else {
            groupDeliveries += groupedUserIds.length;
            for (const uid of groupedUserIds) {
              deliveredGroupThisRun.add(uid);
              userGroupFindId.set(uid, groupFind.id);
            }
            console.log(`  Delivered group find "${candidate.title}" to ${groupedUserIds.length} users (${groupsFormed} group(s))`);

            await sendPushNotifications(
              supabase,
              groupedUserIds,
              'Your daily Find is here ✨',
              candidate.title,
              { type: 'daily_find', find_id: groupFind.id },
            );
          }
        }
      }

      // ── Personal deliveries ───────────────────────────────

      const eligiblePersonalUsers = matchingUsers.filter(
        (u) => !alreadyDeliveredPersonal.has(u.id) && !deliveredPersonalThisRun.has(u.id)
      );

      if (eligiblePersonalUsers.length) {
        // Use personal pool if available, otherwise fall back to group pool
        const effectivePersonalPool = personalPool.length > 0 ? personalPool : groupPool;
        const numPersonalFinds = Math.min(effectivePersonalPool.length, Math.max(1, Math.ceil(eligiblePersonalUsers.length / 25)));
        const personalBuckets = distributeUsers(eligiblePersonalUsers, numPersonalFinds);

        console.log(`Distributing ${eligiblePersonalUsers.length} personal users across ${numPersonalFinds} finds for "${category}"`);

        for (let bi = 0; bi < personalBuckets.length; bi++) {
          const bucketUsers = personalBuckets[bi];
          if (!bucketUsers.length) continue;
          const candidate = effectivePersonalPool[bi];

          let personalFindId: string;
          const isReuse = publishedFindIds.has(candidate.id);

          if (isReuse) {
            // Already published during group delivery — reuse
            personalFindId = publishedFindIds.get(candidate.id)!;
          } else {
            const { data: personalFind, error: ffErr } = await supabase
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
              console.error(`Failed to publish personal find: ${ffErr.message}`);
              continue;
            }

            await supabase
              .from('find_candidates')
              .update({ status: 'published', published_at: new Date().toISOString() })
              .eq('id', candidate.id);

            personalFindId = personalFind.id;
          }

          // Exclude users who already received this same find as a group find today
          const safeBucketUsers = bucketUsers.filter(
            (u) => userGroupFindId.get(u.id) !== personalFindId
          );
          if (safeBucketUsers.length < bucketUsers.length) {
            console.log(`  Skipped ${bucketUsers.length - safeBucketUsers.length} user(s) — already got this find as a group find`);
          }
          if (!safeBucketUsers.length) continue;

          const fDeliveries = safeBucketUsers.map((u) => ({
            user_id: u.id,
            find_id: personalFindId,
            delivered_at: new Date().toISOString(),
          }));

          const { error: fDelErr } = await supabase
            .from('personal_find_deliveries')
            .insert(fDeliveries);

          if (fDelErr) {
            console.error(`Personal delivery insert error: ${fDelErr.message}`);
          } else {
            personalDeliveries += safeBucketUsers.length;
            for (const u of safeBucketUsers) deliveredPersonalThisRun.add(u.id);
            console.log(`  Delivered personal find "${candidate.title}" to ${safeBucketUsers.length} users${isReuse ? ' (reused)' : ''}`);

            await sendPushNotifications(
              supabase,
              safeBucketUsers.map((u) => u.id),
              'A personal Find just for you 🔍',
              candidate.title,
              { type: 'daily_find', find_id: personalFindId },
            );
          }
        }
      }
    }

    return json({
      message: 'Delivery complete',
      group_finds_delivered: groupDeliveries,
      personal_finds_delivered: personalDeliveries,
      groups_formed: groupsFormed,
    });
  } catch (err) {
    console.error('Delivery error:', err);
    return errorResponse(err instanceof Error ? err.message : 'Unknown error');
  }
});
