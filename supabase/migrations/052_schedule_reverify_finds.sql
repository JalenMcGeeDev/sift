-- Migration 052: Schedule daily reverification of finds
--
-- Adds a pg_cron job that calls the reverify-finds edge function once per day
-- at 3am Eastern. This re-checks every webview_verified = true find and marks
-- any dead links (404, soft 404, content removed) as webview_verified = false
-- so they are no longer delivered to users.
--
-- Runs at 3am ET (08:00 UTC) — after curate-finds populates new content
-- but well before deliver-finds runs at 10am ET.

select cron.schedule(
  'daily-reverify-finds',
  '0 8 * * *',
  $$select net.http_post(
    url := 'https://donwwujbyxzpcjnhwugn.supabase.co/functions/v1/reverify-finds',
    headers := '{"Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRvbnd3dWpieXh6cGNqbmh3dWduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ0MDI1ODIsImV4cCI6MjA4OTk3ODU4Mn0.0LUKt66VtTx9aFdES54EyVn4sl3Y4fyTVF_x0wdj4e8", "Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb
  )$$
);
