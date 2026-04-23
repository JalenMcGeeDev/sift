// curate-finds — Supabase Edge Function
//
// Polls configured content sources (RSS feeds, YouTube, Podcast Index,
// Hacker News, Reddit, Wikipedia, DEV.to, ArXiv), scores content with
// OpenAI, generates discussion prompts, and marks candidates as ready.
//
// Designed to run on a schedule (e.g. daily via pg_cron or external cron).
// Can also be triggered manually via HTTP POST.

declare const Deno: {
  serve(handler: (req: Request) => Response | Promise<Response>): void;
  env: { get(key: string): string | undefined };
};

import { chatCompletion, parseJSONArray } from '../_shared/openai.ts';
import { createServiceClient, errorResponse, getOpenAIKey, json } from '../_shared/supabase.ts';
import type { ContentSource, InterestCategory } from '../_shared/types.ts';

// ── Shared Types ────────────────────────────────────────────

type SourceType = ContentSource['source_type'];

interface FeedItem {
  title: string;
  url: string;
  summary: string;
  content_type: 'article' | 'video' | 'podcast';
  thumbnail_url?: string;
}

// ── Blocked Paywall Domains ─────────────────────────────────
// Sites known to be fully or metered paywalled. Checked against
// the URL hostname BEFORE any HTTP fetch to avoid wasted work.

const BLOCKED_DOMAINS = [
  'technologyreview.com',
  'nytimes.com',
  'wsj.com',
  'ft.com',
  'economist.com',
  'theathletic.com',
  'bloomberg.com',
  'washingtonpost.com',
  'newyorker.com',
  'wired.com',
  'theatlantic.com',
  'hbr.org',
  'foreignpolicy.com',
  'barrons.com',
  'thetimes.co.uk',
  'telegraph.co.uk',
];

function isBlockedDomain(url: string): boolean {
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return BLOCKED_DOMAINS.some((d) => hostname === d || hostname.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

// ── RSS Parsing ─────────────────────────────────────────────

async function parseFeed(feedUrl: string): Promise<FeedItem[]> {
  const res = await fetch(feedUrl, {
    headers: { 'User-Agent': 'Find/1.0 (content-curation-bot)' },
  });
  if (!res.ok) {
    console.warn(`Feed fetch failed (${res.status}): ${feedUrl}`);
    return [];
  }

  const xml = await res.text();
  const items: FeedItem[] = [];

  // Try RSS 2.0 <item> elements
  const rssItems = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  for (const itemXml of rssItems) {
    const title = extractTag(itemXml, 'title');
    const link = extractTag(itemXml, 'link') || extractAttr(itemXml, 'link', 'href');
    const desc = extractTag(itemXml, 'description') || extractTag(itemXml, 'content:encoded') || '';
    if (title && link) {
      items.push({ title: decodeEntities(title), url: link.trim(), summary: stripHtml(desc).slice(0, 500), content_type: 'article' });
    }
  }

  // Try Atom <entry> elements if no RSS items found
  if (items.length === 0) {
    const atomEntries = xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) ?? [];
    for (const entryXml of atomEntries) {
      const title = extractTag(entryXml, 'title');
      const link = extractAttr(entryXml, 'link', 'href');
      const summary = extractTag(entryXml, 'summary') || extractTag(entryXml, 'content') || '';
      if (title && link) {
        items.push({ title: decodeEntities(title), url: link.trim(), summary: stripHtml(summary).slice(0, 500), content_type: 'article' });
      }
    }
  }

  return items.slice(0, 20);
}

function extractTag(xml: string, tag: string): string | null {
  const cdataMatch = xml.match(new RegExp(`<${tag}[^>]*>\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>\\s*</${tag}>`, 'i'));
  if (cdataMatch) return cdataMatch[1].trim();
  const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
  return match ? match[1].trim() : null;
}

function extractAttr(xml: string, tag: string, attr: string): string | null {
  const match = xml.match(new RegExp(`<${tag}[^>]*${attr}="([^"]*)"`, 'i'));
  return match ? match[1] : null;
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

// ── YouTube API ─────────────────────────────────────────────

async function fetchYouTube(source: ContentSource): Promise<FeedItem[]> {
  const apiKey = Deno.env.get('YOUTUBE_API_KEY');
  if (!apiKey) {
    console.warn('YOUTUBE_API_KEY not set, skipping YouTube source');
    return [];
  }

  // feed_url stores the channel ID or search query
  // Format: "channel:UC..." or "search:topic keywords"
  const feedUrl = source.feed_url;
  let apiUrl: string;

  if (feedUrl.startsWith('channel:')) {
    const channelId = feedUrl.slice(8);
    apiUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&channelId=${encodeURIComponent(channelId)}&type=video&order=date&maxResults=15&videoDuration=medium&key=${apiKey}`;
  } else if (feedUrl.startsWith('search:')) {
    const query = feedUrl.slice(7);
    apiUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(query)}&type=video&order=date&maxResults=15&videoDuration=medium&publishedAfter=${new Date(Date.now() - 7 * 86400000).toISOString()}&key=${apiKey}`;
  } else {
    console.warn(`Invalid YouTube feed_url format: ${feedUrl}`);
    return [];
  }

  try {
    const res = await fetch(apiUrl);
    if (!res.ok) {
      console.warn(`YouTube API error (${res.status}): ${await res.text()}`);
      return [];
    }
    const data = await res.json();
    return (data.items ?? []).map((item: any) => ({
      title: item.snippet.title,
      url: `https://www.youtube.com/watch?v=${item.id.videoId}`,
      summary: item.snippet.description?.slice(0, 500) ?? '',
      content_type: 'video' as const,
      thumbnail_url: item.snippet.thumbnails?.high?.url ?? item.snippet.thumbnails?.default?.url ?? undefined,
    }));
  } catch (err) {
    console.warn(`YouTube fetch error: ${err}`);
    return [];
  }
}

// ── Podcast Index API ───────────────────────────────────────

function podcastIndexHeaders(): Record<string, string> {
  const apiKey = Deno.env.get('PODCAST_INDEX_KEY');
  const apiSecret = Deno.env.get('PODCAST_INDEX_SECRET');
  if (!apiKey || !apiSecret) return {};

  const now = Math.floor(Date.now() / 1000);
  // Podcast Index requires SHA-1 hash of key+secret+timestamp
  // Since crypto.subtle is available in Deno, compute it
  const authString = `${apiKey}${apiSecret}${now}`;
  return {
    'User-Agent': 'Find/1.0',
    'X-Auth-Key': apiKey,
    'X-Auth-Date': String(now),
    // We'll compute the hash inline
    'Authorization': authString,
  };
}

async function computePodcastAuth(apiKey: string, apiSecret: string): Promise<Record<string, string>> {
  const now = Math.floor(Date.now() / 1000);
  const encoder = new TextEncoder();
  const data = encoder.encode(`${apiKey}${apiSecret}${now}`);
  const hashBuffer = await crypto.subtle.digest('SHA-1', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

  return {
    'User-Agent': 'Find/1.0',
    'X-Auth-Key': apiKey,
    'X-Auth-Date': String(now),
    'Authorization': hashHex,
  };
}

async function fetchPodcastIndex(source: ContentSource): Promise<FeedItem[]> {
  const apiKey = Deno.env.get('PODCAST_INDEX_KEY');
  const apiSecret = Deno.env.get('PODCAST_INDEX_SECRET');
  if (!apiKey || !apiSecret) {
    console.warn('PODCAST_INDEX_KEY/SECRET not set, skipping podcast source');
    return [];
  }

  const headers = await computePodcastAuth(apiKey, apiSecret);

  // feed_url stores: "feed:FEED_ID" or "search:query terms"
  const feedUrl = source.feed_url;
  let apiUrl: string;

  if (feedUrl.startsWith('feed:')) {
    const feedId = feedUrl.slice(5);
    apiUrl = `https://api.podcastindex.org/api/1.0/episodes/byfeedid?id=${encodeURIComponent(feedId)}&max=10`;
  } else if (feedUrl.startsWith('search:')) {
    const query = feedUrl.slice(7);
    apiUrl = `https://api.podcastindex.org/api/1.0/search/byterm?q=${encodeURIComponent(query)}&max=10`;
  } else {
    console.warn(`Invalid podcast feed_url format: ${feedUrl}`);
    return [];
  }

  try {
    const res = await fetch(apiUrl, { headers });
    if (!res.ok) {
      console.warn(`Podcast Index API error (${res.status}): ${await res.text()}`);
      return [];
    }
    const data = await res.json();

    if (feedUrl.startsWith('feed:')) {
      return (data.items ?? []).map((ep: any) => ({
        title: ep.title,
        url: ep.link || ep.enclosureUrl || `https://podcastindex.org/episode/${ep.id}`,
        summary: (ep.description ?? '').replace(/<[^>]+>/g, '').slice(0, 500),
        content_type: 'podcast' as const,
        thumbnail_url: ep.image || ep.feedImage || undefined,
      }));
    } else {
      // search results are feeds, not episodes — get recent episodes from top results
      const items: FeedItem[] = [];
      for (const feed of (data.feeds ?? []).slice(0, 3)) {
        const epRes = await fetch(
          `https://api.podcastindex.org/api/1.0/episodes/byfeedid?id=${feed.id}&max=3`,
          { headers },
        );
        if (epRes.ok) {
          const epData = await epRes.json();
          for (const ep of (epData.items ?? [])) {
            items.push({
              title: `${feed.title}: ${ep.title}`,
              url: ep.link || ep.enclosureUrl || `https://podcastindex.org/episode/${ep.id}`,
              summary: (ep.description ?? '').replace(/<[^>]+>/g, '').slice(0, 500),
              content_type: 'podcast' as const,
              thumbnail_url: ep.image || feed.image || undefined,
            });
          }
        }
      }
      return items;
    }
  } catch (err) {
    console.warn(`Podcast Index fetch error: ${err}`);
    return [];
  }
}

// ── Hacker News API ─────────────────────────────────────────

async function fetchHackerNews(_source: ContentSource): Promise<FeedItem[]> {
  try {
    // Get top stories, then fetch details for top 10
    const res = await fetch('https://hacker-news.firebaseio.com/v0/topstories.json');
    if (!res.ok) return [];
    const ids: number[] = await res.json();

    const items: FeedItem[] = [];
    for (const id of ids.slice(0, 30)) {
      const storyRes = await fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`);
      if (!storyRes.ok) continue;
      const story = await storyRes.json();
      // Only include stories with external URLs (not Ask HN, Show HN polls, etc.)
      if (story.url && story.title && story.score > 50) {
        items.push({
          title: story.title,
          url: story.url,
          summary: `${story.score} points, ${story.descendants ?? 0} comments on Hacker News`,
          content_type: 'article',
        });
      }
      if (items.length >= 20) break;
    }
    return items;
  } catch (err) {
    console.warn(`HN fetch error: ${err}`);
    return [];
  }
}

// ── Reddit API ──────────────────────────────────────────────

async function fetchReddit(source: ContentSource): Promise<FeedItem[]> {
  // feed_url stores subreddit name, e.g. "r/science" or "r/philosophy"
  const subreddit = source.feed_url.replace(/^r\//, '');

  try {
    const res = await fetch(`https://www.reddit.com/r/${encodeURIComponent(subreddit)}/top/.json?t=week&limit=15`, {
      headers: { 'User-Agent': 'Find/1.0 (content-curation-bot)' },
    });
    if (!res.ok) {
      console.warn(`Reddit API error (${res.status})`);
      return [];
    }
    const data = await res.json();

    const items: FeedItem[] = [];
    for (const post of (data.data?.children ?? [])) {
      const d = post.data;
      // Only include link posts (not self posts), with decent upvotes
      if (d.is_self || !d.url || d.score < 100) continue;
      // Skip reddit-internal links (imgur galleries, reddit videos, etc.)
      if (d.url.includes('reddit.com') || d.url.includes('i.redd.it') || d.url.includes('v.redd.it')) continue;

      items.push({
        title: d.title,
        url: d.url,
        summary: d.selftext?.slice(0, 500) || `${d.score} upvotes on r/${subreddit}`,
        content_type: 'article',
      });
    }
    return items;
  } catch (err) {
    console.warn(`Reddit fetch error: ${err}`);
    return [];
  }
}

// ── Wikipedia API ───────────────────────────────────────────

async function fetchWikipedia(source: ContentSource): Promise<FeedItem[]> {
  // feed_url stores: "featured" for featured articles, or "search:topic" for topic search
  const feedUrl = source.feed_url;

  try {
    if (feedUrl === 'featured') {
      // Get today's featured article
      const today = new Date();
      const dateStr = `${today.getFullYear()}/${String(today.getMonth() + 1).padStart(2, '0')}/${String(today.getDate()).padStart(2, '0')}`;
      const res = await fetch(`https://api.wikimedia.org/feed/v1/wikipedia/en/featured/${dateStr}`, {
        headers: { 'User-Agent': 'Find/1.0 (content-curation-bot)' },
      });
      if (!res.ok) return [];
      const data = await res.json();

      const items: FeedItem[] = [];

      // Today's featured article
      if (data.tfa) {
        items.push({
          title: data.tfa.title?.replace(/_/g, ' ') ?? data.tfa.normalizedtitle,
          url: data.tfa.content_urls?.desktop?.page ?? `https://en.wikipedia.org/wiki/${data.tfa.title}`,
          summary: data.tfa.extract?.slice(0, 500) ?? '',
          content_type: 'article',
        });
      }

      // Most read articles (interesting cultural signal)
      for (const article of (data.mostread?.articles ?? []).slice(0, 5)) {
        // Skip main page and disambiguation pages
        if (article.title === 'Main_Page' || article.description?.includes('disambiguation')) continue;
        items.push({
          title: article.normalizedtitle ?? article.title?.replace(/_/g, ' '),
          url: article.content_urls?.desktop?.page ?? `https://en.wikipedia.org/wiki/${article.title}`,
          summary: article.extract?.slice(0, 500) ?? '',
          content_type: 'article',
        });
      }
      return items;
    } else if (feedUrl.startsWith('search:')) {
      const query = feedUrl.slice(7);
      const res = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=10&format=json&origin=*`,
        { headers: { 'User-Agent': 'Find/1.0' } },
      );
      if (!res.ok) return [];
      const data = await res.json();

      return (data.query?.search ?? []).map((item: any) => ({
        title: item.title,
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`,
        summary: item.snippet?.replace(/<[^>]+>/g, '').slice(0, 500) ?? '',
        content_type: 'article' as const,
      }));
    }
    return [];
  } catch (err) {
    console.warn(`Wikipedia fetch error: ${err}`);
    return [];
  }
}

// ── DEV.to API ──────────────────────────────────────────────

async function fetchDevTo(source: ContentSource): Promise<FeedItem[]> {
  // feed_url stores a tag name, e.g. "tag:javascript" or "top" for top articles
  const feedUrl = source.feed_url;

  try {
    let apiUrl: string;
    if (feedUrl.startsWith('tag:')) {
      const tag = feedUrl.slice(4);
      apiUrl = `https://dev.to/api/articles?tag=${encodeURIComponent(tag)}&top=7&per_page=10`;
    } else {
      apiUrl = 'https://dev.to/api/articles?top=7&per_page=10';
    }

    const res = await fetch(apiUrl, {
      headers: { 'User-Agent': 'Find/1.0' },
    });
    if (!res.ok) return [];
    const articles = await res.json();

    return (articles ?? []).map((a: any) => ({
      title: a.title,
      url: a.url,
      summary: a.description?.slice(0, 500) ?? '',
      content_type: 'article' as const,
    }));
  } catch (err) {
    console.warn(`DEV.to fetch error: ${err}`);
    return [];
  }
}

// ── ArXiv API ───────────────────────────────────────────────

async function fetchArxiv(source: ContentSource): Promise<FeedItem[]> {
  // feed_url stores search query, e.g. "search:artificial intelligence"
  const feedUrl = source.feed_url;
  if (!feedUrl.startsWith('search:')) {
    console.warn(`Invalid ArXiv feed_url format: ${feedUrl}`);
    return [];
  }

  const query = feedUrl.slice(7);
  try {
    const res = await fetch(
      `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=10&sortBy=submittedDate&sortOrder=descending`,
      { headers: { 'User-Agent': 'Find/1.0' } },
    );
    if (!res.ok) return [];
    const xml = await res.text();

    const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) ?? [];
    return entries.map((entry) => {
      const title = (extractTag(entry, 'title') ?? '').replace(/\s+/g, ' ').trim();
      const link = extractAttr(entry, 'link', 'href') ?? '';
      const summary = (extractTag(entry, 'summary') ?? '').replace(/\s+/g, ' ').trim().slice(0, 500);
      return { title, url: link, summary, content_type: 'article' as const };
    }).filter(item => item.title && item.url);
  } catch (err) {
    console.warn(`ArXiv fetch error: ${err}`);
    return [];
  }
}

// ── Semantic Scholar API ─────────────────────────────────────

async function fetchSemanticScholar(source: ContentSource): Promise<FeedItem[]> {
  // feed_url stores search query, e.g. "search:artificial intelligence"
  const feedUrl = source.feed_url;
  if (!feedUrl.startsWith('search:')) {
    console.warn(`Invalid Semantic Scholar feed_url format: ${feedUrl}`);
    return [];
  }

  const query = feedUrl.slice(7);
  // Fetch recent, highly-cited open-access papers
  const year = new Date().getFullYear();
  const apiUrl = `https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(query)}&limit=10&fields=title,url,abstract,year,citationCount,isOpenAccess,openAccessPdf&year=${year - 1}-${year}&openAccessPdf`;

  try {
    const headers: Record<string, string> = { 'User-Agent': 'Find/1.0' };
    const apiKey = Deno.env.get('SEMANTIC_SCHOLAR_API_KEY');
    if (apiKey) {
      headers['x-api-key'] = apiKey;
    }

    const res = await fetch(apiUrl, { headers });
    if (!res.ok) {
      console.warn(`Semantic Scholar API error (${res.status}): ${await res.text()}`);
      return [];
    }

    const data = await res.json();
    return (data.data ?? [])
      .filter((paper: any) => paper.title && (paper.url || paper.openAccessPdf?.url))
      .map((paper: any) => ({
        title: paper.title,
        url: paper.openAccessPdf?.url || paper.url,
        summary: (paper.abstract ?? '').slice(0, 500),
        content_type: 'article' as const,
      }));
  } catch (err) {
    console.warn(`Semantic Scholar fetch error: ${err}`);
    return [];
  }
}

// ── Source Router ────────────────────────────────────────────

async function fetchItems(source: ContentSource): Promise<FeedItem[]> {
  switch (source.source_type) {
    case 'rss':       return parseFeed(source.feed_url);
    case 'youtube':   return fetchYouTube(source);
    case 'podcast':   return fetchPodcastIndex(source);
    case 'hackernews': return fetchHackerNews(source);
    case 'reddit':    return fetchReddit(source);
    case 'wikipedia': return fetchWikipedia(source);
    case 'devto':     return fetchDevTo(source);
    case 'arxiv':     return fetchArxiv(source);
    case 'semantic_scholar': return fetchSemanticScholar(source);
    default:
      console.warn(`Unknown source_type: ${source.source_type}`);
      return [];
  }
}

// ── Combined Fetch & Analyze (single HTTP request) ──────────

interface FetchAnalysis {
  articleText: string | null;
  webviewOk: boolean;
}

async function fetchAndAnalyze(url: string): Promise<FetchAnalysis> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; Find/1.0)',
        'Accept': 'text/html',
      },
      redirect: 'follow',
    });

    if (!res.ok) return { articleText: null, webviewOk: false };

    // Check webview-blocking headers
    const xfo = res.headers.get('x-frame-options')?.toLowerCase();
    const csp = res.headers.get('content-security-policy') ?? '';
    const headerBlocked = xfo === 'deny' || csp.includes("frame-ancestors 'none'");

    const html = await res.text();
    const isDead = detectDeadPage(html);

    const webviewOk = !headerBlocked && !isDead;

    // Article text extraction
    let articleText: string | null = null;
    if (!isDead && !detectPaywall(html)) {
      const paragraphs = html.match(/<p[^>]*>([\s\S]*?)<\/p>/gi) ?? [];
      const text = paragraphs
        .map((p) => stripHtml(p))
        .filter((t) => t.length > 40)
        .join('\n\n');
      articleText = text.length > 200 ? text.slice(0, 8000) : null;
    }

    return { articleText, webviewOk };
  } catch {
    return { articleText: null, webviewOk: false };
  }
}

// ── Article Text Extraction ─────────────────────────────────

async function extractArticleText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; Find/1.0)',
        'Accept': 'text/html',
      },
    });
    if (!res.ok) return null;

    const html = await res.text();

    // Reject if dead page (soft 404) detected
    if (detectDeadPage(html)) return null;

    // Reject if paywall detected
    if (detectPaywall(html)) return null;

    // Extract text from <p> tags (rough but effective for articles)
    const paragraphs = html.match(/<p[^>]*>([\s\S]*?)<\/p>/gi) ?? [];
    const text = paragraphs
      .map((p) => stripHtml(p))
      .filter((t) => t.length > 40)
      .join('\n\n');

    return text.length > 200 ? text.slice(0, 8000) : null;
  } catch {
    return null;
  }
}

/**
 * For YouTube/podcast items, use the summary/description directly
 * since we can't extract text from video/audio.
 * Video/podcast descriptions can be short, so accept shorter summaries
 * and supplement with title context.
 */
function getContentText(item: FeedItem, articleText: string | null): string | null {
  if (item.content_type === 'video' || item.content_type === 'podcast') {
    // Always include the title for scoring context
    const combined = `${item.title}. ${item.summary || ''}`.trim();
    return combined.length > 20 ? combined : null;
  }
  return articleText;
}

// ── Paywall Detection ───────────────────────────────────────

function detectPaywall(html: string): boolean {
  const lower = html.toLowerCase();

  const paywallSelectors = [
    'paywall', 'subscriber-only', 'subscribe-wall', 'metered-content',
    'premium-content', 'locked-content', 'registration-wall',
    'piano-offer', 'pw-gate', 'access-denied', 'content-gate',
    'nytimes-paywall', 'payed-content',
    'meter-overlay', 'article-meter', 'regwall',
  ];
  for (const sel of paywallSelectors) {
    if (lower.includes(sel)) return true;
  }

  if (lower.includes('"isaccessibleforfree":false') ||
      lower.includes('"isaccessibleforfree": false') ||
      lower.includes("'isaccessibleforfree':false")) {
    return true;
  }

  const paywallPhrases = [
    'subscribe to continue reading',
    'subscribe to read the full',
    'this article is for subscribers',
    'this content is for subscribers',
    'sign in to read',
    'already a subscriber? sign in',
    'create a free account to continue',
    'you\'ve reached your free article limit',
    'to continue reading, subscribe',
    'members-only story',
    'this is a premium article',
    'unlimited access to all stories',
    'subscribe for unlimited access',
    'free articles remaining',
    'your complimentary article',
    'you have used all of your free',
    'register for free to continue reading',
    'become a member for full access',
  ];
  for (const phrase of paywallPhrases) {
    if (lower.includes(phrase)) return true;
  }

  // Metered paywall domains — secondary HTML-based check (primary is URL-based isBlockedDomain)
  for (const domain of BLOCKED_DOMAINS) {
    if (lower.includes(domain)) return true;
  }

  return false;
}

// ── Dead Page / Soft 404 Detection ───────────────────────────

function detectDeadPage(html: string): boolean {
  const lower = html.toLowerCase();

  // Check <title> tag for dead page signals
  const titleMatch = lower.match(/<title[^>]*>([\s\S]*?)<\/title>/);
  const title = titleMatch?.[1]?.trim() ?? '';

  const deadTitlePatterns = [
    'page not found',
    '404',
    'not found',
    'page missing',
    'no longer available',
    'content removed',
    'page removed',
    'does not exist',
    'expired',
    'we can\'t find',
    'couldn\'t find',
    'cannot find',
    'page doesn\'t exist',
    'page has been removed',
    'this page is gone',
    'this page has moved',
    'oops',
  ];
  for (const pattern of deadTitlePatterns) {
    if (title.includes(pattern)) return true;
  }

  // Check <h1> tags for dead page signals
  const h1Matches = lower.match(/<h1[^>]*>([\s\S]*?)<\/h1>/g) ?? [];
  for (const h1 of h1Matches) {
    const text = stripHtml(h1).toLowerCase().trim();
    for (const pattern of deadTitlePatterns) {
      if (text.includes(pattern)) return true;
    }
  }

  // Check for common 404 page body indicators
  const deadBodyPatterns = [
    '404 territory',
    'the page you\'re looking for',
    'the page you requested',
    'this page could not be found',
    'we couldn\'t find the page',
    'the content you are looking for is no longer available',
    'the article you are looking for is no longer available',
    'sorry, this page isn\'t available',
    'this content has been removed',
    'this article has been removed',
    'the requested url was not found',
  ];
  for (const pattern of deadBodyPatterns) {
    if (lower.includes(pattern)) return true;
  }

  return false;
}

// ── Webview Compatibility Check ─────────────────────────────

async function checkWebviewCompat(url: string): Promise<boolean> {
  // YouTube and podcast URLs always work in webview
  if (url.includes('youtube.com') || url.includes('youtu.be') || url.includes('podcastindex.org')) {
    return true;
  }

  try {
    // Use GET instead of HEAD so we can inspect the body for soft 404s
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Find/1.0)' },
      redirect: 'follow',
    });

    if (!res.ok) return false;

    const xfo = res.headers.get('x-frame-options')?.toLowerCase();
    if (xfo === 'deny') return false;

    const csp = res.headers.get('content-security-policy') ?? '';
    if (csp.includes("frame-ancestors 'none'")) return false;

    // Read body to detect soft 404 pages (e.g. 200 status with "Page Not Found" content)
    const html = await res.text();
    if (detectDeadPage(html)) return false;

    return true;
  } catch {
    return false;
  }
}

// ── OpenAI: Quality Scoring ─────────────────────────────────

interface ScoringResult {
  quality_score: number;
  suitable: boolean;
  reason: string;
}

async function scoreCandidate(
  apiKey: string,
  title: string,
  summary: string,
  contentText: string,
  category: InterestCategory,
  contentType: 'article' | 'video' | 'podcast',
): Promise<ScoringResult> {
  const content = contentText.slice(0, 3000);

  const contentLabel = contentType === 'video' ? 'video' : contentType === 'podcast' ? 'podcast episode' : 'article';

  const response = await chatCompletion(apiKey, [
    {
      role: 'system',
      content: `You are a content quality evaluator for an intellectual content-sharing app called Find. 
Users receive one piece of content per day and discuss it with strangers.

Evaluate the given ${contentLabel} for:
1. Depth of argument (0.0–1.0): Does it present a substantive thesis, not just news reporting?
2. Discussion potential (0.0–1.0): Would smart strangers have interesting things to say about this?
3. Accessibility (0.0–1.0): Can a general intelligent adult understand it without domain expertise?
4. Freshness (0.0–1.0): Does it present a novel perspective or surprising insight?
5. Free access (boolean): Is the content freely accessible? ${contentType === 'video' ? 'YouTube videos are generally free.' : contentType === 'podcast' ? 'Podcast episodes are generally free.' : 'If ANY part is behind a paywall, mark as not suitable.'}

IMPORTANT: If the content appears truncated, mentions subscribing, or shows signs of a paywall, set suitable to false.

Return JSON only: { "quality_score": <0.0–1.0 weighted average>, "suitable": <boolean — true if score >= 0.6 AND freely accessible>, "reason": "<one sentence>" }`,
    },
    {
      role: 'user',
      content: `Title: ${title}\nCategory: ${category}\nType: ${contentType}\nSummary: ${summary}\n\nContent excerpt:\n${content}`,
    },
  ], { temperature: 0.3, max_tokens: 200 });

  try {
    return JSON.parse(response.replace(/```json\n?/g, '').replace(/```/g, ''));
  } catch {
    return { quality_score: 0, suitable: false, reason: 'Failed to parse scoring response' };
  }
}

// ── OpenAI: Prompt Generation ───────────────────────────────

async function generatePrompts(
  apiKey: string,
  title: string,
  contentText: string,
  contentType: 'article' | 'video' | 'podcast',
): Promise<string[]> {
  const content = contentText.slice(0, 5000);
  const contentLabel = contentType === 'video' ? 'video' : contentType === 'podcast' ? 'podcast episode' : 'piece of content';

  const response = await chatCompletion(apiKey, [
    {
      role: 'system',
      content: `You're hosting a book club with friends. You'll get a ${contentLabel} that everyone just finished together.

Write exactly 3 conversation starters — the kind you'd throw out at a bar, not a classroom. Imagine you're texting your group chat: "okay wait, did anyone else think…"

Rules:
- Each one must reference something specific — a claim, a scene, a quote, a detail — so nobody can fake it without ${contentType === 'video' ? 'watching' : contentType === 'podcast' ? 'listening' : 'reading'}.
- One should be personal ("did this hit different for anyone else?"), one should be a friendly challenge ("am I crazy or is that take kind of wrong?"), one should zoom out ("what does this mean for…").
- Talk like a real person. 1–2 sentences max. No "discuss" or "analyze" or "consider" — that's homework energy.
- Return exactly 3 prompts as a JSON array of strings.`,
    },
    {
      role: 'user',
      content: `Title: ${title}\n\nContent:\n${content}`,
    },
  ], { temperature: 0.7, max_tokens: 1500 });

  return parseJSONArray(response).slice(0, 3);
}

// ── Concurrency Helper ──────────────────────────────────────

async function runConcurrent<T, R>(
  items: T[],
  fn: (item: T) => Promise<R>,
  concurrency: number,
): Promise<R[]> {
  const results: R[] = [];
  let index = 0;

  async function worker() {
    while (index < items.length) {
      const i = index++;
      results[i] = await fn(items[i]);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
  return results;
}

// ── Process a single item (extract, score, insert) ──────────

async function processItem(
  item: FeedItem,
  source: ContentSource,
  openaiKey: string,
  supabase: ReturnType<typeof createServiceClient>,
): Promise<boolean> {
  try {
    // Podcasts are disabled — skip without scoring or inserting
    if (item.content_type === 'podcast') {
      console.log(`  Skipping (podcast disabled): ${item.title}`);
      return false;
    }

    // Block known paywalled domains at the URL level before any HTTP fetching
    if (isBlockedDomain(item.url)) {
      console.log(`  Skipping (blocked domain): ${item.title} — ${item.url}`);
      return false;
    }

    // Extract content text + webview compat (single fetch for articles)
    let contentText: string | null;
    let webviewOk: boolean;

    if (item.content_type === 'video' || item.content_type === 'podcast') {
      contentText = getContentText(item, null);
      // YouTube/podcast URLs always work in webview
      webviewOk = true;
    } else {
      const analysis = await fetchAndAnalyze(item.url);
      contentText = analysis.articleText;
      webviewOk = analysis.webviewOk;
      if (!contentText) {
        console.log(`  Skipping (no extractable text, paywall, or dead page): ${item.title}`);
        return false;
      }
    }

    if (!contentText) {
      console.log(`  Skipping (insufficient content): ${item.title}`);
      return false;
    }

    // Score content with OpenAI
    const scoring = await scoreCandidate(openaiKey, item.title, item.summary, contentText, source.category, item.content_type);

    console.log(`  Scored "${item.title}": ${scoring.quality_score.toFixed(2)} (${scoring.suitable ? 'suitable' : 'not suitable'})`);

    // Generate prompts only if suitable
    let prompts: string[] = [];
    if (scoring.suitable && webviewOk) {
      prompts = await generatePrompts(openaiKey, item.title, contentText, item.content_type);
    }

    // Insert candidate
    const { error: insertErr } = await supabase.from('find_candidates').insert({
      title: item.title,
      url: item.url,
      content_type: item.content_type,
      source_name: source.name,
      category: source.category,
      summary: item.summary || null,
      quality_score: scoring.quality_score,
      prompts,
      status: scoring.suitable && webviewOk ? 'approved' : 'rejected',
      webview_ok: webviewOk,
      rejection_reason: !scoring.suitable
        ? scoring.reason
        : !webviewOk
          ? 'Webview compatibility check failed (blocked or dead page)'
          : null,
      source_feed_url: source.feed_url,
      raw_content: contentText.slice(0, 10000),
    });

    if (insertErr) {
      console.warn(`  Insert error: ${insertErr.message}`);
      return false;
    }

    // Auto-publish approved candidates to the finds pool
    if (scoring.suitable && webviewOk) {
      const { error: pubErr } = await supabase.from('finds').insert({
        title: item.title,
        url: item.url,
        content_type: item.content_type,
        source_name: source.name,
        category: source.category,
        prompts,
        webview_verified: true,
        thumbnail_url: item.thumbnail_url || null,
      });
      if (pubErr) {
        console.warn(`  Auto-publish error: ${pubErr.message}`);
      } else {
        console.log(`  Auto-published to finds: "${item.title}"`);
      }
    }

    return true;
  } catch (err) {
    console.warn(`  Error processing "${item.title}": ${err}`);
    return false;
  }
}

// ── Main Handler ────────────────────────────────────────────

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  try {
    const supabase = createServiceClient();
    const openaiKey = getOpenAIKey();

    // 1. Fetch enabled content sources not polled in the last 2 hours
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    const { data: sources, error: srcErr } = await supabase
      .from('content_sources')
      .select('*')
      .eq('enabled', true)
      .or(`last_polled.is.null,last_polled.lt.${twoHoursAgo}`);

    if (srcErr) throw srcErr;
    if (!sources?.length) return json({ message: 'All sources recently polled', candidates: 0 });

    // 2. Fetch items from all sources concurrently (fast HTTP calls)
    const sourceItems = await runConcurrent(
      sources as ContentSource[],
      async (source) => {
        console.log(`Polling source: ${source.name} (${source.source_type})`);
        const items = await fetchItems(source);
        console.log(`  ${source.name}: ${items.length} items`);
        return { source, items };
      },
      10, // 10 sources fetched at once
    );

    // 3. Collect all items, then batch-check which URLs already exist
    const allEntries: Array<{ source: ContentSource; item: FeedItem }> = [];
    for (const { source, items } of sourceItems) {
      for (const item of items) {
        allEntries.push({ source, item });
      }
    }

    // Batch URL dedup: check 50 URLs at a time
    const newEntries: Array<{ source: ContentSource; item: FeedItem }> = [];
    for (let i = 0; i < allEntries.length; i += 50) {
      const batch = allEntries.slice(i, i + 50);
      const urls = batch.map(e => e.item.url);
      const { data: existing } = await supabase
        .from('find_candidates')
        .select('url')
        .in('url', urls);
      const existingUrls = new Set((existing ?? []).map((r: { url: string }) => r.url));
      for (const entry of batch) {
        if (!existingUrls.has(entry.item.url)) {
          newEntries.push(entry);
        }
      }
    }

    console.log(`${allEntries.length} total items, ${newEntries.length} new after dedup`);

    // 4. Process new items with concurrency limit (OpenAI calls are the bottleneck)
    const results = await runConcurrent(
      newEntries,
      ({ source, item }) => processItem(item, source, openaiKey, supabase),
      5, // 5 items scored concurrently
    );

    const totalCandidates = results.filter(Boolean).length;

    // 5. Update last_polled for all sources we fetched
    const sourceIds = (sources as ContentSource[]).map(s => s.id);
    await supabase
      .from('content_sources')
      .update({ last_polled: new Date().toISOString() })
      .in('id', sourceIds);

    // Build per-source stats
    const stats: Record<string, number> = {};
    for (const { source } of sourceItems) {
      stats[source.name] = 0;
    }
    for (let i = 0; i < newEntries.length; i++) {
      if (results[i]) {
        stats[newEntries[i].source.name] = (stats[newEntries[i].source.name] ?? 0) + 1;
      }
    }

    return json({
      message: 'Curation complete',
      candidates_created: totalCandidates,
      sources_polled: sources.length,
      new_items_found: newEntries.length,
      per_source: stats,
    });
  } catch (err) {
    console.error('Curation error:', err);
    return errorResponse(err instanceof Error ? err.message : 'Unknown error');
  }
});
