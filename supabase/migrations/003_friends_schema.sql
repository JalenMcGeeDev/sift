-- Find — Friends Schema
-- Adds phone number support, friendships, friend find deliveries,
-- friend groups, friend chat, and friend invites for off-app users.

-- Ensure pgcrypto is available for gen_random_uuid()
create extension if not exists pgcrypto with schema extensions;

-- ============================================================
-- Enums
-- ============================================================
create type friendship_status as enum ('pending', 'accepted', 'blocked');
create type friend_invite_status as enum ('pending', 'joined');

-- ============================================================
-- Add phone number to profiles
-- ============================================================
alter table profiles add column phone_number text;
create unique index idx_profiles_phone on profiles(phone_number) where phone_number is not null;

-- ============================================================
-- Friendships
-- ============================================================
create table friendships (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles(id) on delete cascade,
  friend_id  uuid not null references profiles(id) on delete cascade,
  status     friendship_status not null default 'pending',
  created_at timestamptz not null default now(),
  unique (user_id, friend_id),
  check (user_id <> friend_id)
);

create index idx_friendships_user on friendships(user_id, status);
create index idx_friendships_friend on friendships(friend_id, status);

alter table friendships enable row level security;

create policy "Users can read own friendships"
  on friendships for select using (auth.uid() = user_id or auth.uid() = friend_id);

create policy "Users can create friendships"
  on friendships for insert with check (auth.uid() = user_id);

create policy "Users can update own friendships"
  on friendships for update using (auth.uid() = user_id or auth.uid() = friend_id);

create policy "Users can delete own friendships"
  on friendships for delete using (auth.uid() = user_id or auth.uid() = friend_id);

-- ============================================================
-- Friend find deliveries (separate from stranger deliveries)
-- ============================================================
create table friend_find_deliveries (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references profiles(id) on delete cascade,
  find_id      uuid not null references finds(id),
  delivered_at timestamptz not null default now(),
  unique (user_id, find_id)
);

create index idx_friend_deliveries_user_date on friend_find_deliveries(user_id, delivered_at desc);

alter table friend_find_deliveries enable row level security;

create policy "Users can read own friend deliveries"
  on friend_find_deliveries for select using (auth.uid() = user_id);

-- ============================================================
-- Friend groups (creator-managed)
-- ============================================================
create table friend_groups (
  id         uuid primary key default gen_random_uuid(),
  find_id    uuid not null references finds(id),
  creator_id uuid not null references profiles(id),
  created_at timestamptz not null default now()
);

alter table friend_groups enable row level security;

create table friend_group_members (
  group_id      uuid not null references friend_groups(id) on delete cascade,
  user_id       uuid not null references profiles(id) on delete cascade,
  invited_by    uuid references profiles(id),
  joined_at     timestamptz not null default now(),
  invite_status friend_invite_status not null default 'pending',
  primary key (group_id, user_id)
);

alter table friend_group_members enable row level security;

-- Creator is always a member; members can read their groups
create policy "Members can read their friend groups"
  on friend_groups for select using (
    exists (
      select 1 from friend_group_members
      where friend_group_members.group_id = friend_groups.id
        and friend_group_members.user_id = auth.uid()
    )
  );

create policy "Authenticated users can create friend groups"
  on friend_groups for insert with check (auth.uid() = creator_id);

create policy "Creator can update friend group"
  on friend_groups for update using (auth.uid() = creator_id);

create policy "Members can read friend group membership"
  on friend_group_members for select using (
    exists (
      select 1 from friend_group_members fgm
      where fgm.group_id = friend_group_members.group_id
        and fgm.user_id = auth.uid()
    )
  );

create policy "Creator can add friend group members"
  on friend_group_members for insert with check (
    exists (
      select 1 from friend_groups
      where friend_groups.id = friend_group_members.group_id
        and friend_groups.creator_id = auth.uid()
    )
    or auth.uid() = friend_group_members.user_id
  );

create policy "Creator can update friend group members"
  on friend_group_members for update using (
    exists (
      select 1 from friend_groups
      where friend_groups.id = friend_group_members.group_id
        and friend_groups.creator_id = auth.uid()
    )
  );

-- ============================================================
-- Friend chat messages (no time limit)
-- ============================================================
create table friend_chat_messages (
  id           uuid primary key default gen_random_uuid(),
  group_id     uuid not null references friend_groups(id) on delete cascade,
  user_id      uuid not null references profiles(id),
  content      text not null,
  prompt_index int,
  reply_to_id  uuid references friend_chat_messages(id),
  created_at   timestamptz not null default now()
);

create index idx_friend_messages_group on friend_chat_messages(group_id, created_at);

alter table friend_chat_messages enable row level security;

create policy "Friend group members can read messages"
  on friend_chat_messages for select using (
    exists (
      select 1 from friend_group_members
      where friend_group_members.group_id = friend_chat_messages.group_id
        and friend_group_members.user_id = auth.uid()
    )
  );

create policy "Friend group members can insert messages"
  on friend_chat_messages for insert with check (
    auth.uid() = user_id
    and exists (
      select 1 from friend_group_members
      where friend_group_members.group_id = friend_chat_messages.group_id
        and friend_group_members.user_id = auth.uid()
        and friend_group_members.invite_status = 'joined'
    )
  );

-- ============================================================
-- Friend message votes
-- ============================================================
create table friend_message_votes (
  message_id uuid not null references friend_chat_messages(id) on delete cascade,
  voter_id   uuid not null references profiles(id),
  direction  vote_direction not null,
  created_at timestamptz not null default now(),
  primary key (message_id, voter_id)
);

alter table friend_message_votes enable row level security;

create policy "Friend group members can vote on messages"
  on friend_message_votes for all using (
    exists (
      select 1 from friend_chat_messages fcm
      join friend_group_members fgm on fgm.group_id = fcm.group_id
      where fcm.id = friend_message_votes.message_id and fgm.user_id = auth.uid()
    )
  );

-- ============================================================
-- Friend invites (for off-app users via share link)
-- ============================================================
create table friend_invites (
  id              uuid primary key default gen_random_uuid(),
  friend_group_id uuid not null references friend_groups(id) on delete cascade,
  phone_number    text not null,
  invite_code     text unique not null,
  invited_by      uuid not null references profiles(id),
  used_by         uuid references profiles(id),
  created_at      timestamptz not null default now(),
  expires_at      timestamptz
);

create index idx_friend_invites_code on friend_invites(invite_code);
create index idx_friend_invites_phone on friend_invites(phone_number);

alter table friend_invites enable row level security;

create policy "Invite creator can read own invites"
  on friend_invites for select using (auth.uid() = invited_by);

create policy "Anyone can look up invite by code"
  on friend_invites for select using (true);

create policy "Authenticated users can create invites"
  on friend_invites for insert with check (auth.uid() = invited_by);

create policy "Invite can be claimed"
  on friend_invites for update using (used_by is null or auth.uid() = used_by);
