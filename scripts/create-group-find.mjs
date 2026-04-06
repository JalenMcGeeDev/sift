import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL || 'https://donwwujbyxzpcjnhwugn.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseKey) {
  // Read from .env or linked project
  console.error('Set SUPABASE_SERVICE_ROLE_KEY env var');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

const JALEN = '3745fc62-b3a5-46d2-9ea7-c275f71b2071';
const MORGAN = 'a3a9e806-64d0-4f89-a36b-3c6034b586a0';
const SUNSHINE = '2d116342-eafe-4dfa-b92a-8785b89c0a66';

const now = new Date().toISOString();
const closesAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

// 1. Publish find
const { data: find, error: findErr } = await supabase
  .from('finds')
  .insert({
    title: 'The Controversial Climate Tool Funding Real Change | Sandeep Roy Choudhury | TED',
    url: 'https://www.youtube.com/watch?v=ipazFIrVsJY',
    content_type: 'video',
    source_name: 'TED',
    category: 'culture',
    prompts: [
      'okay wait, did anyone else think that story about the community that got jobs from the reforestation project was super inspiring, or was it just me?',
      'am I crazy or did Sandeep totally downplay the risks of companies using carbon credits as a license to keep polluting? Like, is that not kind of a huge deal?',
      'what does this mean for how we should be holding big corporations accountable for their environmental impact? Are carbon markets enough or nah?',
    ],
    webview_verified: true,
  })
  .select()
  .single();

if (findErr) { console.error('Find insert error:', findErr); process.exit(1); }
console.log('Published find:', find.id);

// 2. Mark candidate published
await supabase
  .from('find_candidates')
  .update({ status: 'published', published_at: now })
  .eq('id', '25d0099e-376c-4610-9983-508ec54a1490');

// 3. Create group
const { data: group, error: grpErr } = await supabase
  .from('find_groups')
  .insert({ find_id: find.id, closes_at: closesAt })
  .select()
  .single();

if (grpErr) { console.error('Group create error:', grpErr); process.exit(1); }
console.log('Created group:', group.id);

// 4. Add members
const { error: memErr } = await supabase
  .from('find_group_members')
  .insert([
    { group_id: group.id, user_id: JALEN },
    { group_id: group.id, user_id: MORGAN },
    { group_id: group.id, user_id: SUNSHINE },
  ]);

if (memErr) { console.error('Member insert error:', memErr); process.exit(1); }
console.log('Added 3 members');

// 5. Create deliveries
const { error: delErr } = await supabase
  .from('group_find_deliveries')
  .insert([
    { user_id: JALEN, find_id: find.id, delivered_at: now, chat_closes_at: closesAt },
    { user_id: MORGAN, find_id: find.id, delivered_at: now, chat_closes_at: closesAt },
    { user_id: SUNSHINE, find_id: find.id, delivered_at: now, chat_closes_at: closesAt },
  ]);

if (delErr) { console.error('Delivery insert error:', delErr); process.exit(1); }
console.log('Delivered group find to Jalen, Morgan, and Sunshine');
console.log('Chat closes at:', closesAt);
