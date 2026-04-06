-- Migration 051: Fix interest category type-cast in deliver_first_find() and deliver_bonus_find()
--
-- Bug: migration 050 replaced split_part() with a JOIN on the interests table, but
-- interests.category is the enum type `interest_category`, not text.
-- The comparison `f.category::text = i.category` fails at runtime with:
--   "operator does not exist: text = interest_category"
-- This causes deliver_first_find() to throw on its first FOR loop, so no finds
-- are ever inserted — new users receive 0 finds on signup.
--
-- Fix: cast both sides to text: `f.category::text = i.category::text`
-- Also fix deliver_bonus_find() guard: it blocks after >= 2 deliveries,
-- but deliver_first_find now inserts 3 on signup — raise threshold to >= 4.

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
        where f.category::text = i.category::text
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
          where f.category::text = i.category::text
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

  -- Guard: max 4 finds per day (3 initial + 1 bonus)
  select count(*) into v_count
  from friend_find_deliveries
  where user_id = v_user_id
    and delivered_at >= v_today;

  if v_count >= 4 then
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
      where f.category::text = i.category::text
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
