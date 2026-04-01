-- Daily Find — Content Pipeline Tables
-- Tables to support AI-powered find sourcing, scoring, and delivery

-- ============================================================
-- Find candidates (AI-sourced, pending editor approval)
-- ============================================================
create table if not exists find_candidates (
  id              uuid primary key default uuid_generate_v4(),
  title           text not null,
  url             text not null unique,
  content_type    content_type not null,
  source_name     text not null,
  category        interest_category not null,
  -- AI-generated fields
  summary         text,
  quality_score   float,               -- 0.0–1.0, set by AI scoring
  prompts         text[] default '{}',  -- AI-generated prompts
  -- Pipeline status
  status          text not null default 'pending'
                  check (status in ('pending', 'approved', 'rejected', 'published')),
  webview_ok      boolean default null,  -- null = not checked, true/false = result
  rejection_reason text,
  -- Metadata
  source_feed_url text,                 -- which RSS feed / API this came from
  raw_content     text,                 -- extracted article text or transcript
  created_at      timestamptz not null default now(),
  reviewed_at     timestamptz,
  published_at    timestamptz
);

create index idx_candidates_status on find_candidates(status, created_at desc);
create index idx_candidates_category on find_candidates(category, status);

-- No RLS needed — only accessed by service_role key via Edge Functions
-- If admin UI is added later, add RLS for admin role

-- ============================================================
-- Content sources (RSS feeds, API endpoints to poll)
-- ============================================================
create table if not exists content_sources (
  id            uuid primary key default uuid_generate_v4(),
  name          text not null,
  feed_url      text not null unique,
  source_type   text not null default 'rss'
                check (source_type in ('rss', 'youtube', 'podcast')),
  category      interest_category not null,
  enabled       boolean not null default true,
  last_polled   timestamptz,
  created_at    timestamptz not null default now()
);

-- Seed a few high-quality RSS feeds
insert into content_sources (name, feed_url, source_type, category) values
  ('Quanta Magazine',   'https://api.quantamagazine.org/feed/', 'rss', 'science'),
  ('Aeon',              'https://aeon.co/feed.rss',             'rss', 'philosophy'),
  ('MIT Technology Review', 'https://www.technologyreview.com/feed/', 'rss', 'technology'),
  ('Nautilus',          'https://nautil.us/feed/',              'rss', 'science'),
  ('The Verge',         'https://www.theverge.com/rss/index.xml', 'rss', 'technology'),
  ('Noema Magazine',    'https://www.noemamag.com/feed/',       'rss', 'culture'),
  ('Works in Progress', 'https://www.worksinprogress.co/feed/', 'rss', 'culture'),
  ('Longreads',         'https://longreads.com/feed/',          'rss', 'culture')
on conflict (feed_url) do nothing;
