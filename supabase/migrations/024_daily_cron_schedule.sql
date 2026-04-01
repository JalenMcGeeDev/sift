-- Daily find delivery + cron schedule
-- Delivers 3 fresh finds per user at 6 AM EST daily
-- Runs curate-finds every 4 hours to replenish the pool

-- Enable extensions (idempotent)
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- ── Daily delivery function ─────────────────────────────────
-- For each active user, picks 3 finds they haven't seen yet,
-- diversified by source and matched to their interests.

create or replace function deliver_daily_finds()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user record;
  v_find record;
  v_delivered int;
  v_used_sources text[];
begin
  for v_user in
    select id, interests
    from profiles
    where onboarding_completed = true
      and is_access_gated = false
  loop
    v_delivered := 0;
    v_used_sources := '{}';

    -- Pass 1: interest-matched finds, different sources
    for v_find in
      select f.id, f.source_name
      from finds f
      where f.webview_verified = true
        and not exists (
          select 1 from friend_find_deliveries ffd
          where ffd.user_id = v_user.id and ffd.find_id = f.id
        )
        and exists (
          select 1 from unnest(v_user.interests) as ui(interest)
          where f.category::text = split_part(ui.interest, '-', 1)
        )
      order by random()
    loop
      if v_find.source_name = any(v_used_sources) then
        continue;
      end if;

      insert into friend_find_deliveries (user_id, find_id, delivered_at)
      values (v_user.id, v_find.id, now())
      on conflict do nothing;

      v_delivered := v_delivered + 1;
      v_used_sources := array_append(v_used_sources, v_find.source_name);
      exit when v_delivered >= 3;
    end loop;

    -- Pass 2: any unseen finds, different sources
    if v_delivered < 3 then
      for v_find in
        select f.id, f.source_name
        from finds f
        where f.webview_verified = true
          and not exists (
            select 1 from friend_find_deliveries ffd
            where ffd.user_id = v_user.id and ffd.find_id = f.id
          )
        order by random()
      loop
        if v_find.source_name = any(v_used_sources) then
          continue;
        end if;

        insert into friend_find_deliveries (user_id, find_id, delivered_at)
        values (v_user.id, v_find.id, now())
        on conflict do nothing;

        v_delivered := v_delivered + 1;
        v_used_sources := array_append(v_used_sources, v_find.source_name);
        exit when v_delivered >= 3;
      end loop;
    end if;

    -- Pass 3: allow duplicate sources as last resort
    if v_delivered < 3 then
      for v_find in
        select f.id
        from finds f
        where f.webview_verified = true
          and not exists (
            select 1 from friend_find_deliveries ffd
            where ffd.user_id = v_user.id and ffd.find_id = f.id
          )
        order by random()
        limit (3 - v_delivered)
      loop
        insert into friend_find_deliveries (user_id, find_id, delivered_at)
        values (v_user.id, v_find.id, now())
        on conflict do nothing;
        v_delivered := v_delivered + 1;
      end loop;
    end if;
  end loop;
end;
$$;

-- ── Cron jobs ───────────────────────────────────────────────

-- Deliver 3 fresh finds to every user at 6 AM EST (10 AM UTC)
select cron.schedule(
  'daily-deliver-finds',
  '0 10 * * *',
  'select deliver_daily_finds()'
);

-- Run curate-finds every 4 hours to replenish the find pool
select cron.schedule(
  'curate-finds-job',
  '0 */4 * * *',
  $$select net.http_post(
    url := 'https://donwwujbyxzpcjnhwugn.supabase.co/functions/v1/curate-finds',
    headers := '{"Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRvbnd3dWpieXh6cGNqbmh3dWduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ0MDI1ODIsImV4cCI6MjA4OTk3ODU4Mn0.0LUKt66VtTx9aFdES54EyVn4sl3Y4fyTVF_x0wdj4e8", "Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb
  )$$
);
