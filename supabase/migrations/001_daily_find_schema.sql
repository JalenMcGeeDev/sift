-- Daily Find — Schema
-- Invite-only app: one daily find, 3-person group chat, reputation system

-- ============================================================
-- Clean up old schema
-- ============================================================

-- Drop old tables (cascade to remove dependencies)
drop table if exists post_session_votes cascade;
drop table if exists message_votes cascade;
drop table if exists chat_messages cascade;
drop table if exists group_members cascade;
drop table if exists groups cascade;
drop table if exists daily_find_deliveries cascade;
drop table if exists connections cascade;
drop table if exists invites cascade;
drop table if exists finds cascade;
drop table if exists interests cascade;
drop table if exists profiles cascade;

-- Drop old types
drop type if exists content_type cascade;
drop type if exists interest_category cascade;
drop type if exists vote_direction cascade;
drop type if exists connection_status cascade;

-- Drop old trigger/function
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists handle_new_user();

-- ============================================================
-- Extensions
-- ============================================================
create extension if not exists "uuid-ossp";

-- ============================================================
-- Enums
-- ============================================================
create type content_type    as enum ('article', 'video', 'podcast');
create type interest_category as enum (
  'science', 'technology', 'culture', 'philosophy', 'design',
  'politics', 'health', 'history', 'art', 'business'
);
create type vote_direction as enum ('up', 'down');
create type connection_status as enum ('pending', 'accepted');

-- ============================================================
-- Profiles
-- ============================================================
create table profiles (
  id              uuid primary key references auth.users on delete cascade,
  first_name      text not null,
  avatar_url      text,
  bio             text,
  interests       text[] not null default '{}',
  reputation_score int not null default 0,
  is_access_gated boolean not null default false,
  onboarding_completed boolean not null default false,
  created_at      timestamptz not null default now()
);

alter table profiles enable row level security;

create policy "Users can read own profile"
  on profiles for select using (auth.uid() = id);

create policy "Users can insert own profile"
  on profiles for insert with check (auth.uid() = id);

create policy "Users can update own profile"
  on profiles for update using (auth.uid() = id);

-- Auto-create profile on signup
create or replace function handle_new_user()
returns trigger as $$
begin
  insert into profiles (id, first_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'first_name', 'User'));
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- ============================================================
-- Interests
-- ============================================================
create table interests (
  id        text primary key,
  name      text not null,
  category  interest_category not null,
  emoji     text not null default '',
  parent_id text references interests(id)
);

alter table interests enable row level security;
create policy "Anyone can read interests" on interests for select using (true);

-- ============================================================
-- Finds (curated content)
-- ============================================================
create table finds (
  id            uuid primary key default uuid_generate_v4(),
  title         text not null,
  url           text not null,
  content_type  content_type not null,
  thumbnail_url text,
  source_name   text not null,
  category      interest_category not null,
  prompts       text[] not null default '{}',
  webview_verified boolean not null default false,
  created_at    timestamptz not null default now()
);

alter table finds enable row level security;
create policy "Authenticated users can read finds" on finds for select using (auth.role() = 'authenticated');

-- ============================================================
-- Daily find delivery
-- ============================================================
create table daily_find_deliveries (
  id           uuid primary key default uuid_generate_v4(),
  user_id      uuid not null references profiles(id) on delete cascade,
  find_id      uuid not null references finds(id),
  delivered_at timestamptz not null default now(),
  chat_closes_at timestamptz not null,
  favorited    boolean not null default false,
  unique (user_id, find_id)
);

create index idx_deliveries_user_date on daily_find_deliveries(user_id, delivered_at desc);

alter table daily_find_deliveries enable row level security;
create policy "Users can read own deliveries"
  on daily_find_deliveries for select using (auth.uid() = user_id);

-- ============================================================
-- Groups (3-person)
-- ============================================================
create table groups (
  id         uuid primary key default uuid_generate_v4(),
  find_id    uuid not null references finds(id),
  closes_at  timestamptz not null,
  is_closed  boolean not null default false,
  created_at timestamptz not null default now()
);

alter table groups enable row level security;

create table group_members (
  group_id uuid not null references groups(id) on delete cascade,
  user_id  uuid not null references profiles(id) on delete cascade,
  primary key (group_id, user_id)
);

alter table group_members enable row level security;

create policy "Members can read their groups"
  on groups for select using (
    exists (select 1 from group_members where group_members.group_id = groups.id and group_members.user_id = auth.uid())
  );

create policy "Members can read group membership"
  on group_members for select using (
    exists (select 1 from group_members gm where gm.group_id = group_members.group_id and gm.user_id = auth.uid())
  );

-- ============================================================
-- Chat messages
-- ============================================================
create table chat_messages (
  id           uuid primary key default uuid_generate_v4(),
  group_id     uuid not null references groups(id) on delete cascade,
  user_id      uuid not null references profiles(id),
  content      text not null,
  prompt_index int,
  reply_to_id  uuid references chat_messages(id),
  created_at   timestamptz not null default now()
);

create index idx_messages_group on chat_messages(group_id, created_at);

alter table chat_messages enable row level security;

create policy "Group members can read messages"
  on chat_messages for select using (
    exists (select 1 from group_members where group_members.group_id = chat_messages.group_id and group_members.user_id = auth.uid())
  );

create policy "Group members can insert messages"
  on chat_messages for insert with check (
    auth.uid() = user_id
    and exists (select 1 from group_members where group_members.group_id = chat_messages.group_id and group_members.user_id = auth.uid())
    and exists (select 1 from groups where groups.id = chat_messages.group_id and groups.is_closed = false and groups.closes_at > now())
  );

-- ============================================================
-- Votes (on individual messages)
-- ============================================================
create table message_votes (
  message_id uuid not null references chat_messages(id) on delete cascade,
  voter_id   uuid not null references profiles(id),
  direction  vote_direction not null,
  created_at timestamptz not null default now(),
  primary key (message_id, voter_id)
);

alter table message_votes enable row level security;

create policy "Group members can vote on messages"
  on message_votes for all using (
    exists (
      select 1 from chat_messages cm
      join group_members gm on gm.group_id = cm.group_id
      where cm.id = message_votes.message_id and gm.user_id = auth.uid()
    )
  );

-- ============================================================
-- Post-session overall votes
-- ============================================================
create table post_session_votes (
  group_id  uuid not null references groups(id) on delete cascade,
  voter_id  uuid not null references profiles(id),
  target_id uuid not null references profiles(id),
  direction vote_direction not null,
  created_at timestamptz not null default now(),
  primary key (group_id, voter_id, target_id),
  check (voter_id <> target_id)
);

alter table post_session_votes enable row level security;

create policy "Group members can cast post-session votes"
  on post_session_votes for all using (
    exists (select 1 from group_members where group_members.group_id = post_session_votes.group_id and group_members.user_id = auth.uid())
  );

-- ============================================================
-- Connections (mutual from past group sessions)
-- ============================================================
create table connections (
  id               uuid primary key default uuid_generate_v4(),
  user_id          uuid not null references profiles(id) on delete cascade,
  connected_user_id uuid not null references profiles(id) on delete cascade,
  session_group_id uuid not null references groups(id),
  status           connection_status not null default 'pending',
  created_at       timestamptz not null default now(),
  unique (user_id, connected_user_id)
);

alter table connections enable row level security;

create policy "Users can read own connections"
  on connections for select using (auth.uid() = user_id or auth.uid() = connected_user_id);

create policy "Users can create connection requests"
  on connections for insert with check (auth.uid() = user_id);

-- ============================================================
-- Invites
-- ============================================================
create table invites (
  id          uuid primary key default uuid_generate_v4(),
  code        text unique not null,
  invited_by  uuid references profiles(id),
  used_by     uuid references profiles(id),
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);

alter table invites enable row level security;
create policy "Users can check invite codes" on invites for select using (true);

-- ============================================================
-- Seed interests
-- ============================================================
insert into interests (id, name, category, emoji) values
  ('science-1',    'Science',     'science',     '🔬'),
  ('tech-1',       'Technology',  'technology',  '💻'),
  ('culture-1',    'Culture',     'culture',     '🎭'),
  ('phil-1',       'Philosophy',  'philosophy',  '🤔'),
  ('design-1',     'Design',      'design',      '🎨'),
  ('politics-1',   'Politics',    'politics',    '🏛️'),
  ('health-1',     'Health',      'health',      '🧬'),
  ('history-1',    'History',     'history',     '📜'),
  ('art-1',        'Art',         'art',         '🖼️'),
  ('business-1',   'Business',    'business',    '📊');
