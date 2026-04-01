# Content Pipeline — Setup

## Architecture

The content pipeline runs as **Supabase Edge Functions** (Deno runtime) and is separate from the Expo app. It sources content from RSS feeds, scores it with OpenAI, generates discussion prompts, and delivers finds to users.

### Edge Functions

| Function | Purpose | Trigger |
|---|---|---|
| `curate-finds` | Polls RSS feeds → extracts article text → scores quality (OpenAI) → generates prompts → inserts candidates | Daily cron or manual POST |
| `approve-find` | Editor approves/rejects a candidate | Manual POST (from admin UI) |
| `deliver-finds` | Publishes approved candidates → creates deliveries for matching users → forms groups of 3 | Daily cron, after editor approvals |

### Data Flow

```
RSS Feeds → curate-finds → find_candidates (pending)
                                ↓
                          approve-find → find_candidates (approved)
                                ↓
                          deliver-finds → finds + daily_find_deliveries + groups
                                ↓
                          App queries finds via daily_find_deliveries join
```

## Required Environment Variables

Set these as **Supabase Edge Function secrets**:

```bash
# Set via Supabase CLI
supabase secrets set OPENAI_API_KEY=sk-...

# These are auto-available in Edge Functions:
# SUPABASE_URL
# SUPABASE_SERVICE_ROLE_KEY
```

## Database Migration

Run the pipeline migration to add the `find_candidates` and `content_sources` tables:

```bash
supabase db push
# or apply manually:
# supabase migration up
```

## Deploying Edge Functions

```bash
# Deploy all functions
supabase functions deploy curate-finds
supabase functions deploy approve-find
supabase functions deploy deliver-finds
```

## Running the Pipeline

### 1. Curate (source + score + generate prompts)

```bash
curl -X POST https://<project-ref>.supabase.co/functions/v1/curate-finds \
  -H "Authorization: Bearer <SUPABASE_ANON_KEY>"
```

This polls all enabled RSS feeds in `content_sources`, creates scored candidates in `find_candidates`, and generates prompts for suitable ones.

### 2. Review candidates

Query pending candidates:
```sql
SELECT id, title, source_name, category, quality_score, webview_ok
FROM find_candidates
WHERE status = 'pending'
ORDER BY quality_score DESC;
```

### 3. Approve

```bash
curl -X POST https://<project-ref>.supabase.co/functions/v1/approve-find \
  -H "Authorization: Bearer <SUPABASE_ANON_KEY>" \
  -H "Content-Type: application/json" \
  -d '{"candidate_id": "<uuid>", "action": "approve"}'
```

### 4. Deliver

```bash
curl -X POST https://<project-ref>.supabase.co/functions/v1/deliver-finds \
  -H "Authorization: Bearer <SUPABASE_ANON_KEY>"
```

## Scheduling with pg_cron

For automated daily operation, add cron jobs via Supabase Dashboard → SQL Editor:

```sql
-- Run curation at 2 AM UTC daily
SELECT cron.schedule(
  'daily-curate',
  '0 2 * * *',
  $$SELECT net.http_post(
    url := '<SUPABASE_URL>/functions/v1/curate-finds',
    headers := '{"Authorization": "Bearer <ANON_KEY>"}'::jsonb
  )$$
);

-- Run delivery at 8 AM UTC daily (after editor has approved)
SELECT cron.schedule(
  'daily-deliver',
  '0 8 * * *',
  $$SELECT net.http_post(
    url := '<SUPABASE_URL>/functions/v1/deliver-finds',
    headers := '{"Authorization": "Bearer <ANON_KEY>"}'::jsonb
  )$$
);
```

## Adding Content Sources

Insert new RSS feeds into `content_sources`:

```sql
INSERT INTO content_sources (name, feed_url, source_type, category)
VALUES ('New Source Name', 'https://example.com/feed.rss', 'rss', 'philosophy');
```

Seeded sources: Quanta Magazine, Aeon, MIT Technology Review, Nautilus, The Verge, Noema Magazine, Works in Progress, Longreads.
