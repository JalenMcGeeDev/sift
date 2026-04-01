-- Migration 025: Fix daily delivery (1 per user) & boost curation schedule
--
-- Changes:
--   1. deliver_daily_finds() now delivers 1 find per user per day (was 3)
--   2. curate-finds cron runs every 2 hours (was 4)
--   3. deliver_first_find() stays unchanged at 3 finds (onboarding)

-- ── 1. Replace deliver_daily_finds() ────────────────────────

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
begin
  for v_user in
    select id, interests
    from profiles
    where onboarding_completed = true
      and is_access_gated = false
  loop
    -- Check if user already got a find today
    if exists (
      select 1 from friend_find_deliveries
      where user_id = v_user.id
        and delivered_at >= (current_date at time zone 'America/New_York')
    ) then
      continue;
    end if;

    v_delivered := 0;

    -- Try interest-matched find first
    for v_find in
      select f.id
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
      limit 1
    loop
      insert into friend_find_deliveries (user_id, find_id, delivered_at)
      values (v_user.id, v_find.id, now())
      on conflict do nothing;

      v_delivered := v_delivered + 1;
    end loop;

    -- Fallback: any unseen find
    if v_delivered < 1 then
      for v_find in
        select f.id
        from finds f
        where f.webview_verified = true
          and not exists (
            select 1 from friend_find_deliveries ffd
            where ffd.user_id = v_user.id and ffd.find_id = f.id
          )
        order by random()
        limit 1
      loop
        insert into friend_find_deliveries (user_id, find_id, delivered_at)
        values (v_user.id, v_find.id, now())
        on conflict do nothing;
      end loop;
    end if;
  end loop;
end;
$$;

-- ── 2. Update curate-finds cron to every 2 hours ───────────

-- Remove old schedule
select cron.unschedule('curate-finds-job');

-- New schedule: every 2 hours
select cron.schedule(
  'curate-finds-job',
  '0 */2 * * *',
  $$select net.http_post(
    url := 'https://donwwujbyxzpcjnhwugn.supabase.co/functions/v1/curate-finds',
    headers := '{"Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRvbnd3dWpieXh6cGNqbmh3dWduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ0MDI1ODIsImV4cCI6MjA4OTk3ODU4Mn0.0LUKt66VtTx9aFdES54EyVn4sl3Y4fyTVF_x0wdj4e8", "Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb
  )$$
);
