-- Migration 030: Bonus find on low rating
--
-- Adds deliver_bonus_find() RPC that gives a user one extra find per day
-- when they rate their daily find 1 or 2 stars.
-- Guard: max 2 friend_find_deliveries per user per day (1 regular + 1 bonus).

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
      select 1 from unnest(v_interests) as ui(interest)
      where f.category::text = split_part(ui.interest, '-', 1)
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
