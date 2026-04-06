#!/usr/bin/env npx tsx
/**
 * seed-friend-find.ts
 *
 * Seeds a find into the personal flow for a specific user, matching their
 * interests. Pulls from curated candidates or invokes the curate-finds
 * Edge Function when the pool is empty. Each run delivers a different find.
 *
 * Usage:
 *   npx tsx scripts/seed-friend-find.ts <user-email> [--solo]
 *
 * Requirements:
 *   - SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env
 *   - The target user must already exist in auth.users / profiles
 */

import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

// ── Config ──────────────────────────────────────────────────

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error(
    '❌  Missing env vars. Add SUPABASE_SERVICE_ROLE_KEY to your .env file.\n'
  );
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// ── RSS + Content Helpers ───────────────────────────────────

interface FeedItem { title: string; url: string; summary: string }

async function parseFeed(feedUrl: string): Promise<FeedItem[]> {
  const res = await fetch(feedUrl, {
    headers: { 'User-Agent': 'Find/1.0 (seed-script)' },
  });
  if (!res.ok) return [];
  const xml = await res.text();
  const items: FeedItem[] = [];

  // RSS 2.0
  const rssItems = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  for (const itemXml of rssItems) {
    const title = extractTag(itemXml, 'title');
    const link = extractTag(itemXml, 'link') || extractAttr(itemXml, 'link', 'href');
    const desc = extractTag(itemXml, 'description') || '';
    if (title && link) {
      items.push({ title: decodeEntities(title), url: link.trim(), summary: stripHtml(desc).slice(0, 500) });
    }
  }
  // Atom
  if (!items.length) {
    const atomEntries = xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) ?? [];
    for (const entryXml of atomEntries) {
      const title = extractTag(entryXml, 'title');
      const link = extractAttr(entryXml, 'link', 'href');
      const summary = extractTag(entryXml, 'summary') || extractTag(entryXml, 'content') || '';
      if (title && link) {
        items.push({ title: decodeEntities(title), url: link.trim(), summary: stripHtml(summary).slice(0, 500) });
      }
    }
  }
  return items.slice(0, 15);
}

function extractTag(xml: string, tag: string): string | null {
  const cdata = xml.match(new RegExp(`<${tag}[^>]*>\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>\\s*</${tag}>`, 'i'));
  if (cdata) return cdata[1].trim();
  const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
  return m ? m[1].trim() : null;
}

function extractAttr(xml: string, tag: string, attr: string): string | null {
  const m = xml.match(new RegExp(`<${tag}[^>]*${attr}="([^"]*)"`, 'i'));
  return m ? m[1] : null;
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

async function generatePromptsWithAI(title: string, summary: string): Promise<string[]> {
  if (!OPENAI_API_KEY) return generateFallbackPrompts(title);

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${OPENAI_API_KEY}` },
      body: JSON.stringify({
        model: 'gpt-4o',
        temperature: 0.7,
        max_tokens: 1000,
        messages: [
          { role: 'system', content: `You run a casual book club. Write 3 conversation starters for this article — warm, punchy, like a friend asking over drinks, not exam questions. Each should reference something specific from the piece. Use "you" freely. 1–2 sentences max. Return a JSON array of strings, no markdown fences.` },
          { role: 'user', content: `Title: ${title}\n\nSummary: ${summary}` },
        ],
      }),
    });
    if (!res.ok) return generateFallbackPrompts(title);
    const data = await res.json();
    const raw = data.choices?.[0]?.message?.content ?? '';
    const cleaned = raw.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();
    return JSON.parse(cleaned);
  } catch {
    return generateFallbackPrompts(title);
  }
}

function generateFallbackPrompts(title: string): string[] {
  return [
    `Okay so what actually surprised you in "${title}"? Anything change your mind?`,
    `Be honest — did you buy the main argument, or were you side-eyeing parts of it?`,
    `Does this connect to anything in your own life? Even loosely.`,
  ];
}

// ── Helpers ─────────────────────────────────────────────────

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

// ── Main ────────────────────────────────────────────────────

async function main() {
  const identifier = process.argv[2];
  const soloMode = process.argv.includes('--solo');

  if (!identifier) {
    console.error('Usage: npx tsx scripts/seed-friend-find.ts <email|phone|user-id> [--solo]');
    process.exit(1);
  }

  // 1. Look up the user by email, phone, or UUID
  console.log(`\n🔍  Looking up user: ${identifier}`);
  const { data: { users }, error: userErr } = await supabase.auth.admin.listUsers();
  if (userErr) throw userErr;

  const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(identifier);
  const user = users.find((u) =>
    isUUID ? u.id === identifier :
    u.email === identifier ||
    u.phone === identifier ||
    u.phone === identifier.replace(/\D/g, '')
  );
  if (!user) {
    console.error(`❌  No user found matching "${identifier}"`);
    console.log('   Registered users:');
    users.forEach((u) => console.log(`     - ${u.email || u.phone || '(no contact)'} (${u.id})`));
    process.exit(1);
  }
  console.log(`✅  Found user: ${user.email || user.phone} → ${user.id}`);

  // 2. Get the user's profile + interests
  const { data: profile, error: profileErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  if (profileErr) {
    console.error(`❌  No profile found for user. Has onboarding completed?`);
    throw profileErr;
  }
  console.log(`👤  Profile: ${profile.first_name}`);
  console.log(`🏷️   Interests: ${(profile.interests ?? []).join(', ') || '(none)'}`);

  if (!profile.interests?.length) {
    console.error('❌  User has no interests set. Complete onboarding first.');
    process.exit(1);
  }

  // 3. Resolve interest IDs → DB category enums via the interests table
  const { data: interestRows, error: intErr } = await supabase
    .from('interests')
    .select('id, category')
    .in('id', profile.interests);

  if (intErr) throw intErr;

  const userCategories = [...new Set(
    (interestRows ?? []).map((i: { category: string }) => i.category)
  )];

  if (!userCategories.length) {
    console.error('❌  Could not map user interests to categories.');
    process.exit(1);
  }
  console.log(`🗂️   Categories: ${userCategories.join(', ')}`);

  // 4. Find already-delivered find IDs so we don't repeat
  const { data: pastDeliveries } = await supabase
    .from('personal_find_deliveries')
    .select('find_id')
    .eq('user_id', user.id);

  const deliveredFindIds = new Set(
    (pastDeliveries ?? []).map((d: { find_id: string }) => d.find_id)
  );
  console.log(`📋  Already delivered: ${deliveredFindIds.size} find(s)`);

  // 5. Look for an eligible candidate, or fetch fresh from RSS

  // First try existing curated candidates
  const { data: candidates } = await supabase
    .from('find_candidates')
    .select('*')
    .in('status', ['approved', 'pending'])
    .eq('webview_ok', true)
    .gte('quality_score', 0.6)
    .in('category', userCategories)
    .order('quality_score', { ascending: false });

  // Filter out already-delivered finds
  const { data: existingFinds } = await supabase.from('finds').select('id, url');
  const deliveredUrls = new Set<string>();
  for (const f of existingFinds ?? []) {
    if (deliveredFindIds.has(f.id)) deliveredUrls.add(f.url);
  }
  // Also skip URLs that already exist as finds (even if not delivered to this user)
  const allFindUrls = new Set((existingFinds ?? []).map((f: { url: string }) => f.url));

  const freshCandidates = (candidates ?? []).filter(
    (c: { url: string; prompts: string[] }) =>
      !deliveredUrls.has(c.url) && c.prompts?.length >= 2
  );

  let selectedFind: {
    title: string; url: string; content_type: string;
    source_name: string; category: string; prompts: string[];
    candidateId?: string;
  } | null = null;

  if (freshCandidates.length > 0) {
    const c = pickRandom(freshCandidates);
    selectedFind = { ...c, candidateId: c.id };
    console.log(`\n🎯  Found ${freshCandidates.length} curated candidate(s) — picked one`);
  } else {
    // Fetch fresh content directly from RSS feeds matching user's categories
    console.log(`\n⏳  No curated candidates. Fetching fresh content from RSS...`);

    const { data: sources } = await supabase
      .from('content_sources')
      .select('*')
      .eq('enabled', true)
      .in('category', userCategories);

    if (!sources?.length) {
      console.error('❌  No content sources configured for user categories.');
      console.error(`   Categories needed: ${userCategories.join(', ')}`);
      process.exit(1);
    }

    // Shuffle sources and try to find a fresh article
    const shuffledSources = [...sources].sort(() => Math.random() - 0.5);
    for (const source of shuffledSources) {
      console.log(`   Fetching: ${source.name} (${source.category})...`);
      const items = await parseFeed(source.feed_url);
      const freshItems = items.filter((item) => !allFindUrls.has(item.url));

      if (freshItems.length > 0) {
        const item = pickRandom(freshItems);
        console.log(`   ✅ Found: "${item.title}"`);

        const prompts = await generatePromptsWithAI(item.title, item.summary);
        console.log(`   Generated ${prompts.length} prompt(s)${OPENAI_API_KEY ? ' via OpenAI' : ' (fallback)'}`);

        selectedFind = {
          title: item.title,
          url: item.url,
          content_type: 'article',
          source_name: source.name,
          category: source.category,
          prompts,
        };
        break;
      }
    }

    if (!selectedFind) {
      console.error('❌  Could not find any fresh articles from RSS feeds.');
      console.error('   All articles may have been delivered already. Try adding more content sources.');
      process.exit(1);
    }
  }

  console.log(`📄  Selected: "${selectedFind!.title}"`);

  // 6. Publish as a find
  const { data: find, error: findErr } = await supabase
    .from('finds')
    .insert({
      title: selectedFind!.title,
      url: selectedFind!.url,
      content_type: selectedFind!.content_type,
      source_name: selectedFind!.source_name,
      category: selectedFind!.category,
      prompts: selectedFind!.prompts,
      webview_verified: true,
    })
    .select()
    .single();

  if (findErr) throw findErr;
  console.log(`✅  Find created: ${find.id}`);

  // Mark candidate as published if it came from the candidates table
  if (selectedFind!.candidateId) {
    await supabase
      .from('find_candidates')
      .update({ status: 'published', published_at: new Date().toISOString() })
      .eq('id', selectedFind!.candidateId);
  }

  // 7. Create personal_find_delivery
  console.log(`📬  Delivering find to ${profile.first_name}...`);
  const { error: deliveryErr } = await supabase
    .from('personal_find_deliveries')
    .insert({
      user_id: user.id,
      find_id: find.id,
    });

  if (deliveryErr) throw deliveryErr;
  console.log(`✅  Personal delivery created`);

  // 8. Find friends to add to the group
  let friendIds: string[] = [];

  if (!soloMode) {
    console.log(`\n👥  Looking for accepted friends...`);
    const { data: friendships, error: friendErr } = await supabase
      .from('friendships')
      .select('user_id, friend_id')
      .or(`user_id.eq.${user.id},friend_id.eq.${user.id}`)
      .eq('status', 'accepted');

    if (friendErr) throw friendErr;

    friendIds = (friendships ?? []).map((f) =>
      f.user_id === user.id ? f.friend_id : f.user_id
    );

    if (friendIds.length === 0) {
      console.log(`⚠️   No accepted friends found. Creating a solo group.`);
    } else {
      console.log(`✅  Found ${friendIds.length} friend(s): ${friendIds.join(', ')}`);
    }
  } else {
    console.log(`\n🙋  --solo flag: skipping friend lookup`);
  }

  // 9. Create personal_group
  console.log(`\n🏠  Creating personal group...`);
  const { data: group, error: groupErr } = await supabase
    .from('personal_groups')
    .insert({
      find_id: find.id,
      creator_id: user.id,
    })
    .select()
    .single();

  if (groupErr) throw groupErr;
  console.log(`✅  Personal group created: ${group.id}`);

  // 10. Add members (creator + friends)
  const allMembers = [user.id, ...friendIds];
  const memberInserts = allMembers.map((uid) => ({
    group_id: group.id,
    user_id: uid,
    invited_by: user.id,
    invite_status: 'joined' as const,
  }));

  const { error: memErr } = await supabase
    .from('personal_group_members')
    .insert(memberInserts);

  if (memErr) throw memErr;
  console.log(`✅  Added ${allMembers.length} member(s) to group`);

  // Also deliver the find to friends
  if (friendIds.length > 0) {
    const friendDeliveries = friendIds.map((fid) => ({
      user_id: fid,
      find_id: find.id,
    }));
    await supabase.from('personal_find_deliveries').insert(friendDeliveries);
    console.log(`📬  Delivered find to ${friendIds.length} friend(s)`);
  }

  // 11. Summary
  console.log(`\n${'─'.repeat(50)}`);
  console.log(`🎉  Personal find seeded successfully!\n`);
  console.log(`   Find:     "${find.title}"`);
  console.log(`   Category: ${find.category}`);
  console.log(`   Source:   ${find.source_name}`);
  console.log(`   Find ID:  ${find.id}`);
  console.log(`   Group:    ${group.id}`);
  console.log(`   Members:  ${allMembers.length} (you${friendIds.length ? ' + ' + friendIds.length + ' friend(s)' : ''})`);
  console.log(`\n   Prompts:`);
  find.prompts.forEach((p: string, i: number) => console.log(`     ${i + 1}. ${p}`));
  console.log(`\n   The find should now appear in the app's personal flow.`);
  console.log(`${'─'.repeat(50)}\n`);
}

main().catch((err) => {
  console.error('\n❌  Script failed:', err.message ?? err);
  process.exit(1);
});
