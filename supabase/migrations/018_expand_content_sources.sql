-- Expand content sources to support YouTube, Podcast Index, Hacker News,
-- Reddit, Wikipedia, DEV.to, and ArXiv APIs alongside RSS feeds.
-- Also adds sources for previously uncovered categories:
-- business, politics, health, history, art, design.

-- ============================================================
-- Update source_type constraint to allow new API types
-- ============================================================
alter table content_sources
  drop constraint if exists content_sources_source_type_check;

alter table content_sources
  add constraint content_sources_source_type_check
  check (source_type in ('rss', 'youtube', 'podcast', 'hackernews', 'reddit', 'wikipedia', 'devto', 'arxiv'));

-- ============================================================
-- New RSS sources for uncovered categories
-- ============================================================
insert into content_sources (name, feed_url, source_type, category) values
  -- Business
  ('Harvard Business Review',  'https://hbr.org/resources/rss',                  'rss', 'business'),
  ('Fast Company',             'https://www.fastcompany.com/latest/rss',         'rss', 'business'),
  -- Politics
  ('ProPublica',               'https://feeds.propublica.org/propublica/main',   'rss', 'politics'),
  ('The Conversation - Politics', 'https://theconversation.com/us/politics/articles.atom', 'rss', 'politics'),
  -- Health
  ('STAT News',                'https://www.statnews.com/feed/',                 'rss', 'health'),
  ('The Conversation - Health', 'https://theconversation.com/us/health/articles.atom', 'rss', 'health'),
  -- History
  ('Smithsonian Magazine',     'https://www.smithsonianmag.com/rss/history/',    'rss', 'history'),
  ('History Today',            'https://www.historytoday.com/feed/rss.xml',      'rss', 'history'),
  -- Art
  ('Hyperallergic',            'https://hyperallergic.com/feed/',                'rss', 'art'),
  ('Artsy Editorial',          'https://www.artsy.net/rss/news',                 'rss', 'art'),
  -- Design
  ('Designboom',               'https://www.designboom.com/feed/',               'rss', 'design'),
  ('It''s Nice That',          'https://www.itsnicethat.com/rss',                'rss', 'design')
on conflict (feed_url) do nothing;

-- ============================================================
-- Hacker News (technology cross-category — high-signal aggregator)
-- ============================================================
insert into content_sources (name, feed_url, source_type, category) values
  ('Hacker News',  'hackernews:top', 'hackernews', 'technology')
on conflict (feed_url) do nothing;

-- ============================================================
-- Reddit (one per uncovered category + reinforce existing)
-- ============================================================
insert into content_sources (name, feed_url, source_type, category) values
  ('Reddit r/science',         'r/science',         'reddit', 'science'),
  ('Reddit r/philosophy',      'r/philosophy',      'reddit', 'philosophy'),
  ('Reddit r/business',        'r/business',        'reddit', 'business'),
  ('Reddit r/politics',        'r/politics',        'reddit', 'politics'),
  ('Reddit r/health',          'r/health',          'reddit', 'health'),
  ('Reddit r/history',         'r/history',         'reddit', 'history'),
  ('Reddit r/Art',             'r/Art',             'reddit', 'art'),
  ('Reddit r/Design',          'r/Design',          'reddit', 'design')
on conflict (feed_url) do nothing;

-- ============================================================
-- Wikipedia (featured articles — cross-category)
-- ============================================================
insert into content_sources (name, feed_url, source_type, category) values
  ('Wikipedia Featured',       'featured',          'wikipedia', 'culture')
on conflict (feed_url) do nothing;

-- ============================================================
-- DEV.to (technology articles)
-- ============================================================
insert into content_sources (name, feed_url, source_type, category) values
  ('DEV.to Top',               'top',               'devto', 'technology')
on conflict (feed_url) do nothing;

-- ============================================================
-- ArXiv (science & technology preprints)
-- ============================================================
insert into content_sources (name, feed_url, source_type, category) values
  ('ArXiv AI',                 'search:artificial intelligence',  'arxiv', 'science'),
  ('ArXiv Neuroscience',       'search:neuroscience',             'arxiv', 'science')
on conflict (feed_url) do nothing;

-- ============================================================
-- YouTube channels (placeholder — requires YOUTUBE_API_KEY env var)
-- feed_url format: "channel:CHANNEL_ID" or "search:keywords"
-- ============================================================
insert into content_sources (name, feed_url, source_type, category) values
  ('Kurzgesagt',               'channel:UCsXVk37bltHxD1rDPwtNM8Q', 'youtube', 'science'),
  ('Veritasium',               'channel:UCHnyfMqiRRG1u-2MsSQLbXA', 'youtube', 'science'),
  ('3Blue1Brown',              'channel:UCYO_jab_esuFRV4b17AJtAw', 'youtube', 'science'),
  ('Wendover Productions',     'channel:UC9RM-iSvTu1uPJb8X5yp3EQ', 'youtube', 'culture'),
  ('TED',                      'channel:UCAuUUnT6oDeKwE6v1NGQxug', 'youtube', 'culture'),
  ('Vox',                      'channel:UCLXo7UDZvByw2ixzpQCufnA', 'youtube', 'politics'),
  ('CrashCourse',              'channel:UCX6b17PVsYBQ0ip5gyeme-Q', 'youtube', 'history')
on conflict (feed_url) do nothing;

-- ============================================================
-- Podcast Index (placeholder — requires PODCAST_INDEX_KEY/SECRET)
-- feed_url format: "search:keywords" or "feed:FEED_ID"
-- ============================================================
insert into content_sources (name, feed_url, source_type, category) values
  ('Podcast: Science',         'search:science discoveries',       'podcast', 'science'),
  ('Podcast: Philosophy',      'search:philosophy ideas',          'podcast', 'philosophy'),
  ('Podcast: Business',        'search:business strategy',         'podcast', 'business'),
  ('Podcast: Health',          'search:health wellness research',  'podcast', 'health'),
  ('Podcast: History',         'search:history documentary',       'podcast', 'history'),
  ('Podcast: Design',          'search:design creativity',         'podcast', 'design')
on conflict (feed_url) do nothing;
