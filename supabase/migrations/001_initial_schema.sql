-- sift database schema
-- Migration 001: Initial schema
-- Requires extensions: pgvector, pg_cron, pg_net

-- ============================================================
-- Extensions
-- ============================================================
create extension if not exists vector with schema extensions;

-- ============================================================
-- Custom types
-- ============================================================
create type content_type as enum ('article', 'video', 'podcast', 'paper', 'tool');
create type find_status as enum ('new', 'pinned', 'dismissed', 'expired');
create type member_role as enum ('owner', 'member');
create type share_status as enum ('pending', 'pinned', 'dismissed');
create type refresh_frequency as enum ('daily', 'twice_daily', 'weekly');
create type notification_type as enum (
  'new_finds', 'find_shared', 'topic_forked', 'trending_find', 'weekly_digest'
);
create type source_type as enum (
  'rss', 'youtube', 'reddit', 'hackernews', 'podcast', 'semantic_scholar'
);

-- ============================================================
-- Tables
-- ============================================================

-- Profiles (extends auth.users)
create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  username text unique,
  avatar_url text,
  created_at timestamptz default now() not null
);

-- Topics
create table public.topics (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles on delete cascade not null,
  name text not null,
  description text not null default '',
  embedding extensions.vector(1536),
  is_public boolean default false not null,
  is_collaborative boolean default false not null,
  source_config jsonb default '{}'::jsonb not null,
  refresh_frequency refresh_frequency default 'daily' not null,
  forked_from uuid references public.topics on delete set null,
  fork_count int default 0 not null,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null
);

-- Finds
create table public.finds (
  id uuid default gen_random_uuid() primary key,
  topic_id uuid references public.topics on delete cascade not null,
  type content_type not null,
  title text not null,
  url text not null,
  source_name text not null,
  source_url text,
  published_at timestamptz,
  ai_summary text,
  embedding extensions.vector(1536),
  relevance_score float default 0 not null,
  quality_score float default 0 not null,
  duration int, -- seconds, for video/podcast
  abstract text, -- for papers
  citation_count int, -- for papers
  status find_status default 'new' not null,
  surfaced_by uuid references public.profiles on delete set null,
  created_at timestamptz default now() not null,
  reviewed_at timestamptz,
  -- Prevent duplicate URLs within the same topic
  unique (topic_id, url)
);

-- Topic members (for collaborative topics)
create table public.topic_members (
  topic_id uuid references public.topics on delete cascade not null,
  user_id uuid references public.profiles on delete cascade not null,
  role member_role default 'member' not null,
  joined_at timestamptz default now() not null,
  primary key (topic_id, user_id)
);

-- Topic sources
create table public.topic_sources (
  id uuid default gen_random_uuid() primary key,
  topic_id uuid references public.topics on delete cascade not null,
  source_type source_type not null,
  config jsonb default '{}'::jsonb not null,
  enabled boolean default true not null,
  last_pulled_at timestamptz
);

-- Follows (users follow specific topics)
create table public.follows (
  follower_id uuid references public.profiles on delete cascade not null,
  topic_id uuid references public.topics on delete cascade not null,
  created_at timestamptz default now() not null,
  primary key (follower_id, topic_id)
);

-- Shares
create table public.shares (
  id uuid default gen_random_uuid() primary key,
  from_user_id uuid references public.profiles on delete cascade not null,
  to_user_id uuid references public.profiles on delete cascade not null,
  find_id uuid references public.finds on delete cascade not null,
  target_topic_id uuid references public.topics on delete set null,
  message text,
  status share_status default 'pending' not null,
  created_at timestamptz default now() not null
);

-- Boosts (for collaborative topics)
create table public.boosts (
  find_id uuid references public.finds on delete cascade not null,
  user_id uuid references public.profiles on delete cascade not null,
  created_at timestamptz default now() not null,
  primary key (find_id, user_id)
);

-- Notifications
create table public.notifications (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles on delete cascade not null,
  type notification_type not null,
  payload jsonb default '{}'::jsonb not null,
  read boolean default false not null,
  created_at timestamptz default now() not null
);

-- Push tokens
create table public.push_tokens (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles on delete cascade not null,
  token text not null,
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz default now() not null,
  unique (user_id, token)
);

-- ============================================================
-- Indexes
-- ============================================================

-- Vector similarity indexes (ivfflat)
create index on public.topics using ivfflat (embedding extensions.vector_cosine_ops) with (lists = 100);
create index on public.finds using ivfflat (embedding extensions.vector_cosine_ops) with (lists = 100);

-- Query performance indexes
create index idx_finds_topic_status on public.finds (topic_id, status);
create index idx_finds_created on public.finds (created_at);
create index idx_finds_status_created on public.finds (status, created_at);
create index idx_follows_follower on public.follows (follower_id);
create index idx_follows_topic on public.follows (topic_id);
create index idx_notifications_user_read on public.notifications (user_id, read);
create index idx_notifications_created on public.notifications (created_at);
create index idx_topics_user on public.topics (user_id);
create index idx_topics_public on public.topics (is_public) where is_public = true;
create index idx_topic_sources_topic on public.topic_sources (topic_id);
create index idx_shares_to_user on public.shares (to_user_id, status);
create index idx_boosts_find on public.boosts (find_id);

-- ============================================================
-- Functions
-- ============================================================

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id)
  values (new.id);
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Auto-update updated_at on topics
create or replace function public.handle_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger topics_updated_at
  before update on public.topics
  for each row execute function public.handle_updated_at();

-- Increment fork count when a topic is forked
create or replace function public.handle_topic_fork()
returns trigger as $$
begin
  if new.forked_from is not null then
    update public.topics
    set fork_count = fork_count + 1
    where id = new.forked_from;
  end if;
  return new;
end;
$$ language plpgsql security definer;

create trigger on_topic_forked
  after insert on public.topics
  for each row execute function public.handle_topic_fork();

-- ============================================================
-- Row Level Security (RLS)
-- ============================================================

alter table public.profiles enable row level security;
alter table public.topics enable row level security;
alter table public.finds enable row level security;
alter table public.topic_members enable row level security;
alter table public.topic_sources enable row level security;
alter table public.follows enable row level security;
alter table public.shares enable row level security;
alter table public.boosts enable row level security;
alter table public.notifications enable row level security;
alter table public.push_tokens enable row level security;

-- Profiles: public read, own update
create policy "Profiles are publicly readable"
  on public.profiles for select using (true);

create policy "Users can update own profile"
  on public.profiles for update using (auth.uid() = id);

-- Topics: own full access + public read + collaborative member access
create policy "Users can read own topics"
  on public.topics for select using (
    user_id = auth.uid()
    or is_public = true
    or exists (
      select 1 from public.topic_members
      where topic_members.topic_id = topics.id
      and topic_members.user_id = auth.uid()
    )
  );

create policy "Users can create own topics"
  on public.topics for insert with check (user_id = auth.uid());

create policy "Users can update own topics"
  on public.topics for update using (
    user_id = auth.uid()
    or exists (
      select 1 from public.topic_members
      where topic_members.topic_id = topics.id
      and topic_members.user_id = auth.uid()
      and topic_members.role = 'owner'
    )
  );

create policy "Users can delete own topics"
  on public.topics for delete using (user_id = auth.uid());

-- Finds: access follows topic access
create policy "Users can read finds for accessible topics"
  on public.finds for select using (
    exists (
      select 1 from public.topics
      where topics.id = finds.topic_id
      and (
        topics.user_id = auth.uid()
        or topics.is_public = true
        or exists (
          select 1 from public.topic_members
          where topic_members.topic_id = topics.id
          and topic_members.user_id = auth.uid()
        )
      )
    )
  );

create policy "Users can update finds in own/member topics"
  on public.finds for update using (
    exists (
      select 1 from public.topics
      where topics.id = finds.topic_id
      and (
        topics.user_id = auth.uid()
        or exists (
          select 1 from public.topic_members
          where topic_members.topic_id = topics.id
          and topic_members.user_id = auth.uid()
        )
      )
    )
  );

-- Service role can insert finds (discovery pipeline)
create policy "Service can insert finds"
  on public.finds for insert with check (true);

-- Topic members
create policy "Members can read topic membership"
  on public.topic_members for select using (
    user_id = auth.uid()
    or exists (
      select 1 from public.topic_members tm
      where tm.topic_id = topic_members.topic_id
      and tm.user_id = auth.uid()
    )
  );

create policy "Topic owners can manage members"
  on public.topic_members for insert with check (
    exists (
      select 1 from public.topics
      where topics.id = topic_members.topic_id
      and topics.user_id = auth.uid()
    )
  );

create policy "Topic owners can remove members"
  on public.topic_members for delete using (
    user_id = auth.uid()
    or exists (
      select 1 from public.topics
      where topics.id = topic_members.topic_id
      and topics.user_id = auth.uid()
    )
  );

-- Topic sources
create policy "Users can manage own topic sources"
  on public.topic_sources for all using (
    exists (
      select 1 from public.topics
      where topics.id = topic_sources.topic_id
      and topics.user_id = auth.uid()
    )
  );

-- Follows
create policy "Users can read follows on public topics"
  on public.follows for select using (
    follower_id = auth.uid()
    or exists (
      select 1 from public.topics
      where topics.id = follows.topic_id
      and topics.is_public = true
    )
  );

create policy "Users can follow/unfollow"
  on public.follows for insert with check (follower_id = auth.uid());

create policy "Users can unfollow"
  on public.follows for delete using (follower_id = auth.uid());

-- Shares
create policy "Users can read own shares"
  on public.shares for select using (
    from_user_id = auth.uid() or to_user_id = auth.uid()
  );

create policy "Users can create shares"
  on public.shares for insert with check (from_user_id = auth.uid());

create policy "Recipients can update share status"
  on public.shares for update using (to_user_id = auth.uid());

-- Boosts
create policy "Users can read boosts in accessible topics"
  on public.boosts for select using (
    exists (
      select 1 from public.finds
      join public.topics on topics.id = finds.topic_id
      where finds.id = boosts.find_id
      and (
        topics.user_id = auth.uid()
        or exists (
          select 1 from public.topic_members
          where topic_members.topic_id = topics.id
          and topic_members.user_id = auth.uid()
        )
      )
    )
  );

create policy "Members can boost"
  on public.boosts for insert with check (user_id = auth.uid());

create policy "Users can remove own boosts"
  on public.boosts for delete using (user_id = auth.uid());

-- Notifications: own only
create policy "Users can read own notifications"
  on public.notifications for select using (user_id = auth.uid());

create policy "Users can update own notifications"
  on public.notifications for update using (user_id = auth.uid());

-- Service role can insert notifications
create policy "Service can insert notifications"
  on public.notifications for insert with check (true);

-- Push tokens: own only
create policy "Users can manage own push tokens"
  on public.push_tokens for all using (user_id = auth.uid());

-- ============================================================
-- Realtime
-- ============================================================
-- Enable realtime for notifications (live updates)
alter publication supabase_realtime add table public.notifications;

-- ============================================================
-- Cron jobs (requires pg_cron extension)
-- ============================================================

-- Auto-expire unreviewed finds after 7 days
-- select cron.schedule(
--   'expire-old-finds',
--   '0 0 * * *', -- daily at midnight
--   $$
--     update public.finds
--     set status = 'expired'
--     where status = 'new'
--     and created_at < now() - interval '7 days';
--   $$
-- );
