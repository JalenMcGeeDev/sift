-- ============================================================
-- Message editing support
-- Adds updated_at tracking + edit history for both chat tables
-- ============================================================

-- Stranger chat messages: add updated_at
alter table chat_messages add column if not exists updated_at timestamptz;

-- Friend chat messages: add updated_at
alter table friend_chat_messages add column if not exists updated_at timestamptz;

-- Edit history for stranger chat messages
create table chat_message_edits (
  id           uuid primary key default gen_random_uuid(),
  message_id   uuid not null references chat_messages(id) on delete cascade,
  old_content  text not null,
  edited_at    timestamptz not null default now()
);

create index idx_chat_edits_message on chat_message_edits(message_id, edited_at);

alter table chat_message_edits enable row level security;

create policy "Group members can view edit history"
  on chat_message_edits for select using (
    exists (
      select 1 from chat_messages cm
      join group_members gm on gm.group_id = cm.group_id
      where cm.id = chat_message_edits.message_id
        and gm.user_id = auth.uid()
    )
  );

-- Edit history for friend chat messages
create table friend_chat_message_edits (
  id           uuid primary key default gen_random_uuid(),
  message_id   uuid not null references friend_chat_messages(id) on delete cascade,
  old_content  text not null,
  edited_at    timestamptz not null default now()
);

create index idx_friend_edits_message on friend_chat_message_edits(message_id, edited_at);

alter table friend_chat_message_edits enable row level security;

create policy "Friend group members can view edit history"
  on friend_chat_message_edits for select using (
    exists (
      select 1 from friend_chat_messages fcm
      join friend_group_members fgm on fgm.group_id = fcm.group_id
      where fcm.id = friend_chat_message_edits.message_id
        and fgm.user_id = auth.uid()
    )
  );

-- Update policy: users can only edit their own messages
create policy "Users can update own messages"
  on chat_messages for update using (
    auth.uid() = user_id
  ) with check (
    auth.uid() = user_id
  );

create policy "Users can update own friend messages"
  on friend_chat_messages for update using (
    auth.uid() = user_id
  ) with check (
    auth.uid() = user_id
  );

-- Insert policy for edit history (only message author)
create policy "Message author can insert edit record"
  on chat_message_edits for insert with check (
    exists (
      select 1 from chat_messages cm
      where cm.id = chat_message_edits.message_id
        and cm.user_id = auth.uid()
    )
  );

create policy "Friend message author can insert edit record"
  on friend_chat_message_edits for insert with check (
    exists (
      select 1 from friend_chat_messages fcm
      where fcm.id = friend_chat_message_edits.message_id
        and fcm.user_id = auth.uid()
    )
  );
