-- Fix add_friend_by_phone: normalize phone numbers by stripping '+' prefix
-- before comparing, so '+19196140457' matches '19196140457' in profiles.

create or replace function add_friend_by_phone(p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id     uuid := auth.uid();
  v_friend_id   uuid;
  v_friend_name text;
  v_existing    bool;
  v_normalized  text;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  -- Normalize: strip leading '+' so both '+19196140457' and '19196140457' match
  v_normalized := regexp_replace(p_phone, '^\+', '');

  -- Look up profile by phone_number (try both with and without '+')
  select id, first_name into v_friend_id, v_friend_name
  from profiles
  where regexp_replace(phone_number, '^\+', '') = v_normalized
  limit 1;

  -- Not found on the app
  if v_friend_id is null then
    return jsonb_build_object('found', false);
  end if;

  -- Cannot friend yourself
  if v_friend_id = v_user_id then
    return jsonb_build_object('found', true, 'error', 'cannot_add_self');
  end if;

  -- Check if already friends
  select exists (
    select 1 from friendships
    where user_id = v_user_id and friend_id = v_friend_id and status = 'accepted'
  ) into v_existing;

  if v_existing then
    return jsonb_build_object(
      'found', true,
      'already_friends', true,
      'friend_id', v_friend_id,
      'first_name', v_friend_name
    );
  end if;

  -- Create bidirectional friendship
  insert into friendships (user_id, friend_id, status)
  values (v_user_id, v_friend_id, 'accepted')
  on conflict (user_id, friend_id) do nothing;

  insert into friendships (user_id, friend_id, status)
  values (v_friend_id, v_user_id, 'accepted')
  on conflict (user_id, friend_id) do nothing;

  return jsonb_build_object(
    'found', true,
    'already_friends', false,
    'friend_id', v_friend_id,
    'first_name', v_friend_name
  );
end;
$$;
