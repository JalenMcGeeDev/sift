-- sift v2: canonical finds + many-to-many topic linking
-- Migration 002: Refactor finds into global content + topic_finds join table

-- ============================================================
-- 1. Curated topic catalog (predefined interests for onboarding)
-- ============================================================
create table public.topic_catalog (
  id uuid default gen_random_uuid() primary key,
  name text not null unique,
  description text not null default '',
  emoji text not null default '📌',
  domain text not null default 'general',       -- e.g. 'tech', 'science', 'business', 'creative'
  sort_order int not null default 0,
  is_active boolean not null default true,
  embedding extensions.vector(1536),
  created_at timestamptz not null default now()
);

create index idx_topic_catalog_domain on public.topic_catalog (domain, sort_order);

-- Seed starter topics
insert into public.topic_catalog (name, description, emoji, domain, sort_order) values
  -- Tech
  ('Software Engineering', 'System design, architecture, dev tools, and best practices', '⚙️', 'tech', 1),
  ('AI & Machine Learning', 'LLMs, deep learning, NLP, computer vision, and AI research', '🤖', 'tech', 2),
  ('Web Development', 'Frontend frameworks, CSS, accessibility, and browser APIs', '🌐', 'tech', 3),
  ('Mobile Development', 'iOS, Android, React Native, Flutter, and cross-platform tools', '📱', 'tech', 4),
  ('DevOps & Cloud', 'CI/CD, Kubernetes, AWS, GCP, Azure, and infrastructure', '☁️', 'tech', 5),
  ('Cybersecurity', 'AppSec, network security, threat intel, and privacy', '🔒', 'tech', 6),
  ('Data Engineering', 'Pipelines, warehousing, streaming, and data infrastructure', '📊', 'tech', 7),
  ('Open Source', 'Notable OSS projects, contributions, and community', '🔓', 'tech', 8),
  -- Science
  ('Physics', 'Quantum mechanics, astrophysics, condensed matter, and experiments', '⚛️', 'science', 1),
  ('Biology & Biotech', 'Genetics, synthetic biology, neuroscience, and biotech breakthroughs', '🧬', 'science', 2),
  ('Climate & Energy', 'Clean energy, climate science, sustainability, and policy', '🌍', 'science', 3),
  ('Space & Astronomy', 'Space missions, exoplanets, telescopes, and cosmology', '🚀', 'science', 4),
  -- Business
  ('Product Management', 'Product strategy, user research, roadmaps, and frameworks', '🎯', 'business', 1),
  ('Startups', 'Fundraising, growth, hiring, and founder stories', '🚀', 'business', 2),
  ('Marketing & Growth', 'SEO, content marketing, analytics, and brand strategy', '📈', 'business', 3),
  ('Finance & Investing', 'Markets, fintech, personal finance, and economics', '💰', 'business', 4),
  -- Creative
  ('Design Systems', 'UI components, tokens, Figma workflows, and design ops', '🎨', 'creative', 1),
  ('UX Research', 'User testing, accessibility, interaction patterns, and design thinking', '🔍', 'creative', 2),
  ('Writing & Content', 'Technical writing, storytelling, newsletters, and publishing', '✍️', 'creative', 3),
  ('Music Production', 'DAWs, synthesis, mixing, mastering, and music tech', '🎵', 'creative', 4),
  ('Photography', 'Camera gear, editing workflows, composition, and visual storytelling', '📷', 'creative', 5),
  -- Lifestyle
  ('Fitness & Health', 'Exercise science, nutrition, recovery, and longevity research', '💪', 'lifestyle', 1),
  ('Cooking & Food', 'Recipes, food science, kitchen tools, and culinary culture', '🍳', 'lifestyle', 2),
  ('Woodworking', 'Joinery, hand tools, finishing, and project builds', '🪵', 'lifestyle', 3),
  ('Gaming', 'Game dev, esports, reviews, and gaming culture', '🎮', 'lifestyle', 4),
  ('Travel', 'Destinations, travel hacks, remote work, and cultural exploration', '✈️', 'lifestyle', 5);

-- ============================================================
-- 2. Add onboarding_completed to profiles 
-- ============================================================
alter table public.profiles
  add column if not exists display_name text,
  add column if not exists onboarding_completed boolean not null default false,
  add column if not exists preferred_content_types text[] not null default '{}';

-- ============================================================
-- 3. Link topics to catalog entries (optional canonical mapping)
-- ============================================================
alter table public.topics
  add column if not exists catalog_id uuid references public.topic_catalog on delete set null;

create index idx_topics_catalog on public.topics (catalog_id) where catalog_id is not null;

-- ============================================================
-- 4. Canonical finds table (global, one row per unique content)
-- ============================================================
create table public.canonical_finds (
  id uuid default gen_random_uuid() primary key,
  url text not null,
  url_hash bytea not null unique,               -- sha256(normalized_url)
  title text not null,
  source_name text not null,
  source_url text,
  published_at timestamptz,
  content_type content_type not null,
  ai_summary text,
  embedding extensions.vector(1536),
  duration int,                                  -- seconds, for video/podcast
  abstract text,                                 -- for papers
  citation_count int,                            -- for papers
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_canonical_finds_published on public.canonical_finds (published_at desc);
create index idx_canonical_finds_embedding on public.canonical_finds
  using ivfflat (embedding extensions.vector_cosine_ops) with (lists = 100);

-- ============================================================
-- 5. Topic-find link table (many-to-many)
-- ============================================================
create table public.topic_finds (
  topic_id uuid not null references public.topics on delete cascade,
  find_id uuid not null references public.canonical_finds on delete cascade,
  relevance_score real not null default 0,
  quality_score real not null default 0,
  match_reason jsonb not null default '{}'::jsonb,
  first_seen_at timestamptz not null default now(),
  surfaced_by uuid references public.profiles on delete set null,
  primary key (topic_id, find_id)
);

create index idx_topic_finds_topic_score on public.topic_finds (topic_id, relevance_score desc);
create index idx_topic_finds_find on public.topic_finds (find_id);

-- ============================================================
-- 6. Per-user state on topic-find pairs
-- ============================================================
create table public.topic_find_state (
  topic_id uuid not null,
  find_id uuid not null,
  user_id uuid not null references public.profiles on delete cascade,
  status find_status not null default 'new',
  reviewed_at timestamptz,
  boosted boolean not null default false,
  notes text,
  primary key (topic_id, find_id, user_id),
  foreign key (topic_id, find_id) references public.topic_finds (topic_id, find_id) on delete cascade
);

create index idx_topic_find_state_user on public.topic_find_state (user_id, topic_id, status);

-- ============================================================
-- 7. User topic selections (for onboarding + profile)
-- ============================================================
create table public.user_topic_selections (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references public.profiles on delete cascade,
  topic_id uuid not null references public.topics on delete cascade,
  catalog_id uuid references public.topic_catalog on delete set null,  -- null if custom
  is_custom boolean not null default false,
  display_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, topic_id)
);

create index idx_user_topic_selections_user on public.user_topic_selections (user_id, display_order);

-- ============================================================
-- 8. RLS Policies
-- ============================================================

-- topic_catalog: readable by everyone
alter table public.topic_catalog enable row level security;
create policy "topic_catalog_read" on public.topic_catalog for select using (true);

-- canonical_finds: readable by authenticated users
alter table public.canonical_finds enable row level security;
create policy "canonical_finds_read" on public.canonical_finds
  for select using (auth.role() = 'authenticated');

-- topic_finds: readable if user can see the topic
alter table public.topic_finds enable row level security;
create policy "topic_finds_read" on public.topic_finds
  for select using (
    exists (
      select 1 from public.topics t
      where t.id = topic_finds.topic_id
        and (t.user_id = auth.uid() or t.is_public = true)
    )
  );

-- topic_find_state: user can only access own state
alter table public.topic_find_state enable row level security;
create policy "topic_find_state_own" on public.topic_find_state
  for all using (user_id = auth.uid());

-- user_topic_selections: user can only access own selections
alter table public.user_topic_selections enable row level security;
create policy "user_topic_selections_own" on public.user_topic_selections
  for all using (user_id = auth.uid());
