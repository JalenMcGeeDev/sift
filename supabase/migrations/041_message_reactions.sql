-- ============================================================
-- 041 · Message reactions (iMessage-style tapbacks)
-- ============================================================
-- Adds emoji reaction tables for both stranger and friend chats.
-- Allowed emoji: 👍 ❤️ 😂 😮 😢 👎

-- ── Stranger chat reactions ─────────────────────────────────

create table chat_message_reactions (
  id          uuid primary key default gen_random_uuid(),
  message_id  uuid not null references chat_messages(id) on delete cascade,
  user_id     uuid not null references profiles(id),
  emoji       text not null check (emoji in ('👍','❤️','😂','😮','😢','👎')),
  created_at  timestamptz not null default now(),
  unique (message_id, user_id, emoji)
);

create index idx_chat_reactions_message on chat_message_reactions(message_id);

alter table chat_message_reactions enable row level security;

create policy "Group members can view reactions"
  on chat_message_reactions for select using (
    exists (
      select 1 from chat_messages cm
      join group_members gm on gm.group_id = cm.group_id
      where cm.id = chat_message_reactions.message_id
        and gm.user_id = auth.uid()
    )
  );

create policy "Group members can add reactions"
  on chat_message_reactions for insert with check (
    auth.uid() = user_id
    and exists (
      select 1 from chat_messages cm
      join group_members gm on gm.group_id = cm.group_id
      where cm.id = chat_message_reactions.message_id
        and gm.user_id = auth.uid()
    )
  );

create policy "Users can remove own reactions"
  on chat_message_reactions for delete using (
    auth.uid() = user_id
  );

-- ── Friend chat reactions ───────────────────────────────────

create table friend_chat_message_reactions (
  id          uuid primary key default gen_random_uuid(),
  message_id  uuid not null references friend_chat_messages(id) on delete cascade,
  user_id     uuid not null references profiles(id),
  emoji       text not null check (emoji in ('👍','❤️','😂','😮','😢','👎')),
  created_at  timestamptz not null default now(),
  unique (message_id, user_id, emoji)
);

create index idx_friend_chat_reactions_message on friend_chat_message_reactions(message_id);

alter table friend_chat_message_reactions enable row level security;

create policy "Friend group members can view reactions"
  on friend_chat_message_reactions for select using (
    exists (
      select 1 from friend_chat_messages fcm
      join friend_group_members fgm on fgm.group_id = fcm.group_id
      where fcm.id = friend_chat_message_reactions.message_id
        and fgm.user_id = auth.uid()
        and fgm.invite_status = 'joined'
    )
  );

create policy "Friend group members can add reactions"
  on friend_chat_message_reactions for insert with check (
    auth.uid() = user_id
    and exists (
      select 1 from friend_chat_messages fcm
      join friend_group_members fgm on fgm.group_id = fcm.group_id
      where fcm.id = friend_chat_message_reactions.message_id
        and fgm.user_id = auth.uid()
        and fgm.invite_status = 'joined'
    )
  );

create policy "Users can remove own friend reactions"
  on friend_chat_message_reactions for delete using (
    auth.uid() = user_id
  );

-- ── Realtime ────────────────────────────────────────────────

alter publication supabase_realtime add table chat_message_reactions;
alter publication supabase_realtime add table friend_chat_message_reactions;
