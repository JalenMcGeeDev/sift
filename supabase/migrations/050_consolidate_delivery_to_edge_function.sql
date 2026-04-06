-- Migration 050: Consolidate find delivery to edge function
--
-- Problems solved:
--   1. deliver_daily_finds() SQL function inserts into friend_find_deliveries
--      but never sends push notifications — users get finds silently.
--   2. Two competing delivery systems (SQL + edge function) writing to the same
--      table, each with their own interest-matching bugs.
--   3. split_part(interest_id, '-', 1) only works for categories whose prefix
--      equals the full category name (art, design, science, culture, health,
--      history, politics, business) but FAILS for technology (prefix "tech")
--      and philosophy (prefix "phil").
--
-- Changes:
--   1. Re-point daily-deliver-finds cron from SQL function to edge function
--   2. Drop deliver_daily_finds() — no longer needed
--   3. Fix split_part bug in deliver_first_find() and deliver_bonus_find()
--      by joining the interests table to resolve IDs to categories

-- ══════════════════════════════════════════════════════════════
-- 1. Swap cron job to call the edge function (with push notifications)
-- ══════════════════════════════════════════════════════════════

select cron.unschedule('daily-deliver-finds');

select cron.schedule(
  'daily-deliver-finds',
  '0 10 * * *',
  $$select net.http_post(
    url := 'https://donwwujbyxzpcjnhwugn.supabase.co/functions/v1/deliver-finds',
    headers := '{"Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRvbnd3dWpieXh6cGNqbmh3dWduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ0MDI1ODIsImV4cCI6MjA4OTk3ODU4Mn0.0LUKt66VtTx9aFdES54EyVn4sl3Y4fyTVF_x0wdj4e8", "Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb
  )$$
);

-- ══════════════════════════════════════════════════════════════
-- 2. Drop the now-unused SQL delivery function
-- ══════════════════════════════════════════════════════════════

drop function if exists deliver_daily_finds();

-- ══════════════════════════════════════════════════════════════
-- 3. Fix deliver_first_find() — join interests table instead of split_part
-- ══════════════════════════════════════════════════════════════

create or replace function deliver_first_find()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id          uuid   := auth.uid();
  v_user_interests   text[];
  v_rec              record;
  v_delivered        int    := 0;
  v_used_categories  text[] := '{}';
  v_used_types       text[] := '{}';
  v_used_sources     text[] := '{}';
begin
  -- Get the user's interests
  select interests into v_user_interests
  from profiles
  where id = v_user_id;

  if v_user_interests is null or array_length(v_user_interests, 1) is null then
    return;
  end if;

  --------------------------------------------------------------------------
  -- Pass 1: interest-matched, distinct category + content_type + source
  --------------------------------------------------------------------------
  for v_rec in
    select f.id, f.category::text as category, f.content_type::text as ctype, f.source_name
    from finds f
    where f.webview_verified = true
      and exists (
        select 1
        from unnest(v_user_interests) as ui(interest)
        join interests i on i.id = ui.interest
        where f.category::text = i.category
      )
      and not exists (
        select 1 from friend_find_deliveries ffd
        where ffd.user_id = v_user_id and ffd.find_id = f.id
      )
    order by f.created_at desc
  loop
    if v_rec.category   = any(v_used_categories) then continue; end if;
    if v_rec.ctype      = any(v_used_types)      then continue; end if;
    if v_rec.source_name = any(v_used_sources)    then continue; end if;

    insert into friend_find_deliveries (user_id, find_id, delivered_at)
    values (v_user_id, v_rec.id, now())
    on conflict do nothing;

    v_delivered       := v_delivered + 1;
    v_used_categories := array_append(v_used_categories, v_rec.category);
    v_used_types      := array_append(v_used_types, v_rec.ctype);
    v_used_sources    := array_append(v_used_sources, v_rec.source_name);
    exit when v_delivered >= 3;
  end loop;

  --------------------------------------------------------------------------
  -- Pass 2: interest-matched, relax content_type, distinct category + source
  --------------------------------------------------------------------------
  if v_delivered < 3 then
    for v_rec in
      select f.id, f.category::text as category, f.source_name
      from finds f
      where f.webview_verified = true
        and exists (
          select 1
          from unnest(v_user_interests) as ui(interest)
          join interests i on i.id = ui.interest
          where f.category::text = i.category
        )
        and not exists (
          select 1 from friend_find_deliveries ffd
          where ffd.user_id = v_user_id and ffd.find_id = f.id
        )
      order by f.created_at desc
    loop
      if v_rec.category    = any(v_used_categories) then continue; end if;
      if v_rec.source_name = any(v_used_sources)    then continue; end if;

      insert into friend_find_deliveries (user_id, find_id, delivered_at)
      values (v_user_id, v_rec.id, now())
      on conflict do nothing;

      v_delivered       := v_delivered + 1;
      v_used_categories := array_append(v_used_categories, v_rec.category);
      v_used_sources    := array_append(v_used_sources, v_rec.source_name);
      exit when v_delivered >= 3;
    end loop;
  end if;

  --------------------------------------------------------------------------
  -- Pass 3: any verified finds (no interest filter), distinct category + source
  --------------------------------------------------------------------------
  if v_delivered < 3 then
    for v_rec in
      select f.id, f.category::text as category, f.source_name
      from finds f
      where f.webview_verified = true
        and not exists (
          select 1 from friend_find_deliveries ffd
          where ffd.user_id = v_user_id and ffd.find_id = f.id
        )
      order by f.created_at desc
    loop
      if v_rec.category    = any(v_used_categories) then continue; end if;
      if v_rec.source_name = any(v_used_sources)    then continue; end if;

      insert into friend_find_deliveries (user_id, find_id, delivered_at)
      values (v_user_id, v_rec.id, now())
      on conflict do nothing;

      v_delivered       := v_delivered + 1;
      v_used_categories := array_append(v_used_categories, v_rec.category);
      v_used_sources    := array_append(v_used_sources, v_rec.source_name);
      exit when v_delivered >= 3;
    end loop;
  end if;

  --------------------------------------------------------------------------
  -- Pass 4: any verified finds, no diversity constraints — just fill slots
  --------------------------------------------------------------------------
  if v_delivered < 3 then
    for v_rec in
      select f.id
      from finds f
      where f.webview_verified = true
        and not exists (
          select 1 from friend_find_deliveries ffd
          where ffd.user_id = v_user_id and ffd.find_id = f.id
        )
      order by f.created_at desc
      limit (3 - v_delivered)
    loop
      insert into friend_find_deliveries (user_id, find_id, delivered_at)
      values (v_user_id, v_rec.id, now())
      on conflict do nothing;

      v_delivered := v_delivered + 1;
    end loop;
  end if;
end;
$$;

-- ══════════════════════════════════════════════════════════════
-- 4. Fix deliver_bonus_find() — join interests table instead of split_part
-- ══════════════════════════════════════════════════════════════

create or replace function deliver_bonus_find()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id  uuid := auth.uid();
  v_today    timestamptz;
  v_count    int;
  v_find_id  uuid;
  v_interests text[];
begin
  -- Resolve start-of-day in Eastern time
  v_today := (current_date at time zone 'America/New_York');

  -- Guard: only one bonus per day (regular + bonus = max 2)
  select count(*) into v_count
  from friend_find_deliveries
  where user_id = v_user_id
    and delivered_at >= v_today;

  if v_count >= 2 then
    raise exception 'Bonus find already claimed today';
  end if;

  -- Get user interests
  select interests into v_interests
  from profiles
  where id = v_user_id;

  -- Try interest-matched find the user hasn't seen
  select f.id into v_find_id
  from finds f
  where f.webview_verified = true
    and not exists (
      select 1 from friend_find_deliveries ffd
      where ffd.user_id = v_user_id and ffd.find_id = f.id
    )
    and exists (
      select 1
      from unnest(v_interests) as ui(interest)
      join interests i on i.id = ui.interest
      where f.category::text = i.category
    )
  order by random()
  limit 1;

  -- Fallback: any unseen verified find
  if v_find_id is null then
    select f.id into v_find_id
    from finds f
    where f.webview_verified = true
      and not exists (
        select 1 from friend_find_deliveries ffd
        where ffd.user_id = v_user_id and ffd.find_id = f.id
      )
    order by random()
    limit 1;
  end if;

  if v_find_id is null then
    raise exception 'No bonus finds available';
  end if;

  insert into friend_find_deliveries (user_id, find_id, delivered_at)
  values (v_user_id, v_find_id, now());

  return v_find_id;
end;
$$;
