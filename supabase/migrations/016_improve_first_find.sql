-- Improve deliver_first_find: match finds to the user's selected interests
-- and only deliver finds that passed webview verification (not paywalled).

create or replace function deliver_first_find()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_user_interests text[];
  v_friend_find_id uuid;
  v_stranger_find_id uuid;
begin
  -- Get the user's interests
  select interests into v_user_interests
  from profiles
  where id = v_user_id;

  if v_user_interests is null or array_length(v_user_interests, 1) is null then
    return; -- no interests selected
  end if;

  -- Find a matching find for the friend feed:
  -- Match category to user interests, only verified webview (no paywall),
  -- not already delivered to this user, prefer recent
  select f.id into v_friend_find_id
  from finds f
  where f.webview_verified = true
    and exists (
      select 1 from unnest(v_user_interests) as ui(interest)
      where f.category::text = split_part(ui.interest, '-', 1)
    )
    and not exists (
      select 1 from friend_find_deliveries ffd
      where ffd.user_id = v_user_id and ffd.find_id = f.id
    )
  order by f.created_at desc
  limit 1;

  -- Fallback: if no interest-matched find, pick any verified find
  if v_friend_find_id is null then
    select f.id into v_friend_find_id
    from finds f
    where f.webview_verified = true
      and not exists (
        select 1 from friend_find_deliveries ffd
        where ffd.user_id = v_user_id and ffd.find_id = f.id
      )
    order by f.created_at desc
    limit 1;
  end if;

  -- Find a DIFFERENT matching find for the stranger feed
  select f.id into v_stranger_find_id
  from finds f
  where f.webview_verified = true
    and f.id is distinct from v_friend_find_id
    and exists (
      select 1 from unnest(v_user_interests) as ui(interest)
      where f.category::text = split_part(ui.interest, '-', 1)
    )
    and not exists (
      select 1 from daily_find_deliveries dfd
      where dfd.user_id = v_user_id and dfd.find_id = f.id
    )
  order by f.created_at desc
  limit 1;

  -- Fallback: any verified find different from the friend find
  if v_stranger_find_id is null then
    select f.id into v_stranger_find_id
    from finds f
    where f.webview_verified = true
      and f.id is distinct from v_friend_find_id
      and not exists (
        select 1 from daily_find_deliveries dfd
        where dfd.user_id = v_user_id and dfd.find_id = f.id
      )
    order by f.created_at desc
    limit 1;
  end if;

  -- Ultimate fallback: reuse friend find for stranger if nothing else
  if v_stranger_find_id is null then
    v_stranger_find_id := v_friend_find_id;
  end if;

  -- Deliver to friend feed
  if v_friend_find_id is not null then
    insert into friend_find_deliveries (user_id, find_id, delivered_at)
    values (v_user_id, v_friend_find_id, now())
    on conflict do nothing;
  end if;

  -- Deliver to stranger feed
  if v_stranger_find_id is not null then
    insert into daily_find_deliveries (user_id, find_id, delivered_at, chat_closes_at)
    values (v_user_id, v_stranger_find_id, now(), now() + interval '48 hours')
    on conflict do nothing;
  end if;
end;
$$;
