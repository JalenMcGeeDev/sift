-- 038_gate_shared_finds.sql
-- Gate find sharing behind friend request acceptance.
-- When someone shares a find via phone invite, the recipient gets the find
-- delivered (navigable) but with a pending friendship. Chat is locked until
-- the recipient accepts the friend request. Declining removes the find entirely.

-- ============================================================
-- 1. Update claim_pending_invites: pending friendships, push notification
-- ============================================================
create or replace function claim_pending_invites()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id     uuid := auth.uid();
  v_phone       text;
  v_invite      record;
  v_claimed     int := 0;
  v_inviter_ids uuid[] := '{}';
  v_inviter_name text;
  v_existing_status friendship_status;
begin
  -- Get the user's phone from auth.users
  select phone into v_phone
  from auth.users
  where id = v_user_id;

  if v_phone is null or v_phone = '' then
    return jsonb_build_object('claimed', 0, 'inviter_ids', '[]'::jsonb);
  end if;

  for v_invite in
    select fi.id, fi.friend_group_id, fi.invited_by
    from friend_invites fi
    where fi.phone_number = v_phone
      and fi.used_by is null
      and (fi.expires_at is null or fi.expires_at > now())
  loop
    -- 1. Mark invite as claimed
    update friend_invites
    set used_by = v_user_id
    where id = v_invite.id;

    -- 2. Add user to friend group with PENDING status (only if invite has a group)
    if v_invite.friend_group_id is not null then
      insert into friend_group_members (group_id, user_id, invited_by, invite_status)
      values (v_invite.friend_group_id, v_user_id, v_invite.invited_by, 'pending')
      on conflict (group_id, user_id) do nothing;

      -- 3. Deliver the find (makes it navigable, but chat is locked by invite_status)
      insert into friend_find_deliveries (user_id, find_id, delivered_at)
      select v_user_id, fg.find_id, now()
      from friend_groups fg
      where fg.id = v_invite.friend_group_id
      on conflict (user_id, find_id) do nothing;
    end if;

    -- 4. Check if a friendship already exists in either direction
    select status into v_existing_status
    from friendships
    where (user_id = v_invite.invited_by and friend_id = v_user_id)
       or (user_id = v_user_id and friend_id = v_invite.invited_by)
    limit 1;

    -- Only create a pending request if no friendship exists yet
    if v_existing_status is null then
      insert into friendships (user_id, friend_id, status)
      values (v_invite.invited_by, v_user_id, 'pending')
      on conflict (user_id, friend_id) do nothing;
    end if;

    -- If already accepted, auto-upgrade group membership to joined
    if v_existing_status = 'accepted' and v_invite.friend_group_id is not null then
      update friend_group_members
      set invite_status = 'joined'
      where group_id = v_invite.friend_group_id
        and user_id = v_user_id;
    end if;

    v_inviter_ids := array_append(v_inviter_ids, v_invite.invited_by);
    v_claimed := v_claimed + 1;
  end loop;

  -- 5. Send push notification to recipient about pending shared finds
  if v_claimed > 0 then
    -- Get one inviter name for the notification text
    select first_name into v_inviter_name
    from profiles
    where id = v_inviter_ids[1];
    v_inviter_name := coalesce(v_inviter_name, 'Someone');

    if v_claimed = 1 then
      perform send_expo_push(
        array[v_user_id],
        'New find shared with you 📖',
        v_inviter_name || ' shared a find with you!',
        '{"type":"shared_find"}'::jsonb
      );
    else
      perform send_expo_push(
        array[v_user_id],
        'New finds shared with you 📖',
        v_inviter_name || ' and others shared finds with you!',
        '{"type":"shared_find"}'::jsonb
      );
    end if;
  end if;

  return jsonb_build_object(
    'claimed', v_claimed,
    'inviter_ids', to_jsonb(v_inviter_ids)
  );
end;
$$;

-- ============================================================
-- 2. Update respond_to_friend_request: process linked invites on accept/reject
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
  v_user_name  text;
  v_requester  uuid;
  v_friend_id  uuid;
  v_status     friendship_status;
  v_invite     record;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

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

    -- Upgrade any pending group memberships from this requester's invites
    for v_invite in
      select fi.friend_group_id
      from friend_invites fi
      where fi.invited_by = v_requester
        and fi.used_by = v_user_id
        and fi.friend_group_id is not null
    loop
      update friend_group_members
      set invite_status = 'joined'
      where group_id = v_invite.friend_group_id
        and user_id = v_user_id;
    end loop;

    -- Notify the requester that their request was accepted
    select first_name into v_user_name
    from profiles where id = v_user_id;
    v_user_name := coalesce(v_user_name, 'A friend');

    perform send_expo_push(
      array[v_requester],
      'Friend request accepted! 🎉',
      v_user_name || ' accepted your friend request!',
      '{"type":"friend_accepted"}'::jsonb
    );

    return jsonb_build_object('accepted', true, 'requester_id', v_requester);
  else
    -- Reject: delete the pending friendship
    delete from friendships where id = p_friendship_id;

    -- Clean up any linked invites: remove group membership and find delivery
    for v_invite in
      select fi.friend_group_id, fg.find_id
      from friend_invites fi
      join friend_groups fg on fg.id = fi.friend_group_id
      where fi.invited_by = v_requester
        and fi.used_by = v_user_id
        and fi.friend_group_id is not null
    loop
      delete from friend_group_members
      where group_id = v_invite.friend_group_id
        and user_id = v_user_id;

      delete from friend_find_deliveries
      where user_id = v_user_id
        and find_id = v_invite.find_id;
    end loop;

    return jsonb_build_object('rejected', true);
  end if;
end;
$$;
