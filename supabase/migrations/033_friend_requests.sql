-- Fix friend profiles visibility and add accept/reject friend request flow.

-- ============================================================
-- 1. Allow friends to read each other's basic profile info
--    Currently only auth.uid() = id can read profiles, which
--    prevents the friend join from resolving names.
-- ============================================================
create policy "Friends can read friend profiles"
  on profiles for select
  using (
    auth.uid() = id
    or exists (
      select 1 from friendships
      where status = 'accepted'
        and (
          (user_id = auth.uid() and friend_id = profiles.id)
          or (friend_id = auth.uid() and user_id = profiles.id)
        )
    )
    or exists (
      select 1 from friendships
      where status = 'pending'
        and (
          (user_id = auth.uid() and friend_id = profiles.id)
          or (friend_id = auth.uid() and user_id = profiles.id)
        )
    )
  );

-- ============================================================
-- 2. Update add_friend_by_phone to create a PENDING request
--    instead of instant accepted bidirectional friendship.
-- ============================================================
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
  v_existing    friendship_status;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  -- Normalize: strip leading '+' so both formats match
  declare v_normalized text := regexp_replace(p_phone, '^\+', '');
  begin
    select id, first_name into v_friend_id, v_friend_name
    from profiles
    where regexp_replace(phone_number, '^\+', '') = v_normalized
    limit 1;
  end;

  -- Not found on the app
  if v_friend_id is null then
    return jsonb_build_object('found', false);
  end if;

  -- Cannot friend yourself
  if v_friend_id = v_user_id then
    return jsonb_build_object('found', true, 'error', 'cannot_add_self');
  end if;

  -- Check if friendship already exists (in either direction)
  select status into v_existing
  from friendships
  where (user_id = v_user_id and friend_id = v_friend_id)
     or (user_id = v_friend_id and friend_id = v_user_id)
  limit 1;

  if v_existing = 'accepted' then
    return jsonb_build_object(
      'found', true,
      'already_friends', true,
      'friend_id', v_friend_id,
      'first_name', v_friend_name
    );
  end if;

  if v_existing = 'pending' then
    return jsonb_build_object(
      'found', true,
      'already_pending', true,
      'friend_id', v_friend_id,
      'first_name', v_friend_name
    );
  end if;

  -- Create a pending friend request (one-directional)
  insert into friendships (user_id, friend_id, status)
  values (v_user_id, v_friend_id, 'pending')
  on conflict (user_id, friend_id) do nothing;

  return jsonb_build_object(
    'found', true,
    'already_friends', false,
    'request_sent', true,
    'friend_id', v_friend_id,
    'first_name', v_friend_name
  );
end;
$$;

-- ============================================================
-- 3. respond_to_friend_request: accept or reject a pending request
-- ============================================================
create or replace function respond_to_friend_request(
  p_friendship_id uuid,
  p_accept boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id    uuid := auth.uid();
  v_requester  uuid;
  v_friend_id  uuid;
  v_status     friendship_status;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  -- The current user must be the friend_id (the recipient)
  select user_id, friend_id, status
  into v_requester, v_friend_id, v_status
  from friendships
  where id = p_friendship_id;

  if v_friend_id is null then
    return jsonb_build_object('error', 'not_found');
  end if;

  if v_friend_id <> v_user_id then
    return jsonb_build_object('error', 'not_authorized');
  end if;

  if v_status <> 'pending' then
    return jsonb_build_object('error', 'not_pending');
  end if;

  if p_accept then
    -- Accept: update to accepted and create reverse friendship
    update friendships set status = 'accepted' where id = p_friendship_id;

    insert into friendships (user_id, friend_id, status)
    values (v_user_id, v_requester, 'accepted')
    on conflict (user_id, friend_id)
      do update set status = 'accepted';

    return jsonb_build_object('accepted', true, 'requester_id', v_requester);
  else
    -- Reject: delete the pending request
    delete from friendships where id = p_friendship_id;
    return jsonb_build_object('rejected', true);
  end if;
end;
$$;
