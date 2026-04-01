-- Add academic journal RSS feeds, expand ArXiv topics, and add
-- Semantic Scholar as a new source type for broad research paper coverage.

-- ============================================================
-- Update source_type constraint to include semantic_scholar
-- ============================================================
alter table content_sources
  drop constraint if exists content_sources_source_type_check;

alter table content_sources
  add constraint content_sources_source_type_check
  check (source_type in (
    'rss', 'youtube', 'podcast', 'hackernews', 'reddit',
    'wikipedia', 'devto', 'arxiv', 'semantic_scholar'
  ));

-- ============================================================
-- Expand ArXiv topics (physics, math, CS, economics, biology)
-- ============================================================
insert into content_sources (name, feed_url, source_type, category) values
  ('ArXiv Physics',            'search:physics',                          'arxiv', 'science'),
  ('ArXiv Mathematics',        'search:mathematics',                      'arxiv', 'science'),
  ('ArXiv Computer Science',   'search:computer science',                 'arxiv', 'technology'),
  ('ArXiv Economics',          'search:economics',                        'arxiv', 'business'),
  ('ArXiv Quantitative Biology','search:quantitative biology',            'arxiv', 'health'),
  ('ArXiv Statistics',         'search:statistics',                       'arxiv', 'science')
on conflict (feed_url) do nothing;

-- ============================================================
-- Academic journal RSS feeds — multidisciplinary
-- ============================================================
insert into content_sources (name, feed_url, source_type, category) values
  ('Nature',                   'https://www.nature.com/nature.rss',                                          'rss', 'science'),
  ('Science (AAAS)',           'https://www.science.org/action/showFeed?type=etoc&feed=rss&jc=science',      'rss', 'science'),
  ('PNAS',                     'https://www.pnas.org/action/showFeed?type=etoc&feed=rss&jc=pnas',            'rss', 'science'),
  ('PLOS ONE',                 'https://journals.plos.org/plosone/feed/atom',                                'rss', 'science')
on conflict (feed_url) do nothing;

-- ============================================================
-- Academic journal RSS feeds — health & medicine
-- ============================================================
insert into content_sources (name, feed_url, source_type, category) values
  ('The Lancet',               'https://www.thelancet.com/rssfeed/lancet_current.xml',                       'rss', 'health'),
  ('BMJ Research',             'https://www.bmj.com/rss/recent.xml',                                        'rss', 'health'),
  ('NEJM',                     'https://www.nejm.org/action/showFeed?jc=nejm&type=etoc&feed=rss',            'rss', 'health'),
  ('Cell',                     'https://www.cell.com/cell/current.rss',                                      'rss', 'science')
on conflict (feed_url) do nothing;

-- ============================================================
-- Academic journal RSS feeds — technology & engineering
-- ============================================================
insert into content_sources (name, feed_url, source_type, category) values
  ('IEEE Spectrum',            'https://spectrum.ieee.org/feeds/feed.rss',                                   'rss', 'technology'),
  ('ACM TechNews',             'https://technews.acm.org/RSS-feed.xml',                                     'rss', 'technology'),
  ('MIT Technology Review',    'https://www.technologyreview.com/feed/',                                     'rss', 'technology')
on conflict (feed_url) do nothing;

-- ============================================================
-- Academic journal RSS feeds — social sciences & humanities
-- ============================================================
insert into content_sources (name, feed_url, source_type, category) values
  ('PhilPapers',               'https://philpapers.org/recent.rss',                                          'rss', 'philosophy'),
  ('SSRN Legal Studies',       'https://papers.ssrn.com/sol3/Jeljour_results.cfm?form_name=journalBrowse&journal_id=855935&Network=no&lim=false&npage=1&rss=true', 'rss', 'politics'),
  ('The Conversation - Science', 'https://theconversation.com/us/technology/articles.atom',                  'rss', 'science'),
  ('Aeon',                     'https://aeon.co/feed.rss',                                                   'rss', 'philosophy')
on conflict (feed_url) do nothing;

-- ============================================================
-- Semantic Scholar — broad academic paper search (free API)
-- Covers 200M+ papers across all disciplines
-- feed_url format: "search:query" or "topic:TOPIC_SLUG"
-- ============================================================
insert into content_sources (name, feed_url, source_type, category) values
  ('Semantic Scholar - AI',             'search:artificial intelligence',         'semantic_scholar', 'technology'),
  ('Semantic Scholar - Neuroscience',   'search:neuroscience',                    'semantic_scholar', 'science'),
  ('Semantic Scholar - Climate',        'search:climate change',                  'semantic_scholar', 'science'),
  ('Semantic Scholar - Psychology',     'search:psychology',                      'semantic_scholar', 'health'),
  ('Semantic Scholar - Economics',      'search:economics',                       'semantic_scholar', 'business'),
  ('Semantic Scholar - Philosophy',     'search:philosophy of mind',              'semantic_scholar', 'philosophy'),
  ('Semantic Scholar - Public Health',  'search:public health',                   'semantic_scholar', 'health'),
  ('Semantic Scholar - History',        'search:historiography',                  'semantic_scholar', 'history'),
  ('Semantic Scholar - Political Science', 'search:political science',            'semantic_scholar', 'politics'),
  ('Semantic Scholar - Design Research','search:human computer interaction',      'semantic_scholar', 'design')
on conflict (feed_url) do nothing;
