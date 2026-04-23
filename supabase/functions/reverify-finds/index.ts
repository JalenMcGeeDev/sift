// reverify-finds — Supabase Edge Function
//
// Periodically re-checks a batch of verified finds and marks dead links as
// webview_verified = false so they are no longer delivered to users.
//
// "Dead" is defined as:
//   - HTTP status >= 400 (hard 404, gone, etc.)
//   - Soft 404: 200 status but page title / body signals a removed page
//   - X-Frame-Options: DENY or CSP frame-ancestors 'none' (can't render in webview)
//
// Processes BATCH_SIZE finds per run (oldest created_at first), cycling through
// the entire pool across multiple days. With a 163-find pool and batch of 25,
// the full pool is re-checked roughly every 7 days.
//
// YouTube and podcast URLs are skipped — they are always treated as valid.
//
// Designed to run once daily via pg_cron at 3am ET (before deliver-finds at 10am).

declare const Deno: {
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

import { createServiceClient, errorResponse, json } from '../_shared/supabase.ts';

const BATCH_SIZE = 25; // Max finds to check per run — keeps runtime well under 60s
const URL_TIMEOUT_MS = 8_000; // Per-URL fetch timeout

// ── Dead Page Detection ──────────────────────────────────────

function detectDeadPage(html: string): boolean {
  const lower = html.toLowerCase();

  const titleMatch = lower.match(/<title[^>]*>([\s\S]*?)<\/title>/);
  const title = titleMatch?.[1]?.trim() ?? '';

  const deadPatterns = [
    'page not found',
    '404',
    'not found',
    'page missing',
    'no longer available',
    'content removed',
    'page removed',
    'does not exist',
    'expired',
    "we can't find",
    "couldn't find",
    'cannot find',
    "page doesn't exist",
    'page has been removed',
    'this page is gone',
    'this page has moved',
    'oops',
  ];

  for (const pattern of deadPatterns) {
    if (title.includes(pattern)) return true;
  }

  const h1Matches = lower.match(/<h1[^>]*>([\s\S]*?)<\/h1>/g) ?? [];
  for (const h1 of h1Matches) {
    const text = h1.replace(/<[^>]+>/g, '').toLowerCase().trim();
    for (const pattern of deadPatterns) {
      if (text.includes(pattern)) return true;
    }
  }

  const deadBodyPatterns = [
    "404 territory",
    "the page you're looking for",
    "the page you requested",
    "this page could not be found",
    "we couldn't find the page",
    "the content you are looking for is no longer available",
    "the article you are looking for is no longer available",
    "sorry, this page isn't available",
    "this content has been removed",
    "this article has been removed",
    "the requested url was not found",
  ];
  for (const pattern of deadBodyPatterns) {
    if (lower.includes(pattern)) return true;
  }

  return false;
}

// Returns true if the URL is still live and renderable in a webview.
// Times out after 8 seconds per URL to stay within edge function limits.
async function isStillAlive(url: string): Promise<boolean> {
  // YouTube and podcast URLs are treated as always valid — they redirect
  // to apps or embed players; a standard HTTP check isn't meaningful.
  if (
    url.includes('youtube.com') ||
    url.includes('youtu.be') ||
    url.includes('podcastindex.org')
  ) {
    return true;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), URL_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Find/1.0)' },
      redirect: 'follow',
      signal: controller.signal,
    });

    if (!res.ok) return false;

    // Check webview-blocking headers
    const xfo = res.headers.get('x-frame-options')?.toLowerCase();
    if (xfo === 'deny') return false;

    const csp = res.headers.get('content-security-policy') ?? '';
    if (csp.includes("frame-ancestors 'none'")) return false;

    const html = await res.text();
    if (detectDeadPage(html)) return false;

    return true;
  } catch {
    // AbortError (timeout) or network failure — treat as dead
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// ── Main Handler ─────────────────────────────────────────────

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  try {
    const supabase = createServiceClient();

    // Optional body: { "full": true } to scan all verified finds in one pass
    let full = false;
    try {
      const body = await req.json();
      full = body?.full === true;
    } catch { /* no body or non-JSON — use defaults */ }

    // Fetch verified finds — full pass or oldest BATCH_SIZE (daily cycle)
    let query = supabase
      .from('finds')
      .select('id, title, url')
      .eq('webview_verified', true)
      .order('created_at', { ascending: true });

    if (!full) query = query.limit(BATCH_SIZE);

    const { data: finds, error: fetchErr } = await query;

    if (fetchErr) throw fetchErr;
    if (!finds || finds.length === 0) {
      return json({ message: 'No verified finds to check', checked: 0, dead: 0 });
    }

    const concurrency = full ? 10 : 5;
    console.log(`Checking ${finds.length} finds (${full ? 'full scan' : `batch of ${BATCH_SIZE}`}, concurrency ${concurrency})...`);

    const dead: { id: string; title: string; url: string }[] = [];

    // Process URLs concurrently
    for (let i = 0; i < finds.length; i += concurrency) {
      const batch = finds.slice(i, i + concurrency);
      const results = await Promise.all(
        batch.map(async (find) => {
          const alive = await isStillAlive(find.url);
          return { id: find.id, title: find.title, url: find.url, alive };
        }),
      );
      for (const r of results) {
        if (!r.alive) dead.push({ id: r.id, title: r.title, url: r.url });
      }
    }

    if (dead.length > 0) {
      const deadIds = dead.map((r) => r.id);

      const { error: updateErr } = await supabase
        .from('finds')
        .update({ webview_verified: false })
        .in('id', deadIds);

      if (updateErr) throw updateErr;

      for (const d of dead) {
        console.log(`  Marked dead: "${d.title}" — ${d.url}`);
      }
    }

    console.log(`Done. Checked: ${finds.length}, Dead: ${dead.length}`);

    return json({
      message: 'Reverification complete',
      checked: finds.length,
      dead: dead.length,
      dead_finds: dead.map((d) => ({ id: d.id, title: d.title, url: d.url })),
    });
  } catch (err) {
    console.error('reverify-finds error:', err);
    return errorResponse(err instanceof Error ? err.message : 'Unknown error');
  }
});
