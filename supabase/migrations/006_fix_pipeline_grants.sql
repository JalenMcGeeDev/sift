-- Re-create pipeline tables that were lost and fix PostgREST grants

-- ============================================================
-- Find candidates (AI-sourced, pending editor approval)
-- ============================================================
create table if not exists find_candidates (
  id              uuid primary key default gen_random_uuid(),
  title           text not null,
  url             text not null unique,
  content_type    content_type not null,
  source_name     text not null,
  category        interest_category not null,
  summary         text,
  quality_score   float,
  prompts         text[] default '{}',
  status          text not null default 'pending'
                  check (status in ('pending', 'approved', 'rejected', 'published')),
  webview_ok      boolean default null,
  rejection_reason text,
  source_feed_url text,
  raw_content     text,
  created_at      timestamptz not null default now(),
  reviewed_at     timestamptz,
  published_at    timestamptz
);

create index if not exists idx_candidates_status on find_candidates(status, created_at desc);
create index if not exists idx_candidates_category on find_candidates(category, status);

-- ============================================================
-- Content sources (RSS feeds, API endpoints to poll)
-- ============================================================
create table if not exists content_sources (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  feed_url      text not null unique,
  source_type   text not null default 'rss'
                check (source_type in ('rss', 'youtube', 'podcast')),
  category      interest_category not null,
  enabled       boolean not null default true,
  last_polled   timestamptz,
  created_at    timestamptz not null default now()
);

-- Seed high-quality RSS feeds
insert into content_sources (name, feed_url, source_type, category) values
  ('Quanta Magazine',       'https://api.quantamagazine.org/feed/', 'rss', 'science'),
  ('Aeon',                  'https://aeon.co/feed.rss',             'rss', 'philosophy'),
  ('MIT Technology Review',  'https://www.technologyreview.com/feed/', 'rss', 'technology'),
  ('Nautilus',              'https://nautil.us/feed/',              'rss', 'science'),
  ('The Verge',             'https://www.theverge.com/rss/index.xml', 'rss', 'technology'),
  ('Noema Magazine',        'https://www.noemamag.com/feed/',       'rss', 'culture'),
  ('Works in Progress',     'https://www.worksinprogress.co/feed/', 'rss', 'culture'),
  ('Longreads',             'https://longreads.com/feed/',          'rss', 'culture')
on conflict (feed_url) do nothing;

-- ============================================================
-- Grant access so PostgREST can see these tables
-- ============================================================
grant select, insert, update, delete on find_candidates to service_role;
grant select, insert, update, delete on content_sources to service_role;
grant select on find_candidates to anon, authenticated;
grant select on content_sources to anon, authenticated;

notify pgrst, 'reload schema';
