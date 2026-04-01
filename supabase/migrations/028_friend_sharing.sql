-- 028_friend_sharing.sql
-- Adds: share_find_with_friends RPC, add_friend_by_phone RPC,
--        updated claim_pending_invites (returns inviter IDs),
--        nullable friend_group_id on friend_invites,
--        Realtime on friendships table.

-- ============================================================
-- 1. Make friend_group_id nullable for standalone friend invites
-- ============================================================
alter table friend_invites
  alter column friend_group_id drop not null;

-- ============================================================
-- 2. share_find_with_friends(p_friend_ids uuid[], p_find_id uuid)
--    Creates/reuses a friend_group, adds friends, delivers the find.
--    Returns the group_id.
-- ============================================================
create or replace function share_find_with_friends(
  p_friend_ids uuid[],
  p_find_id    uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id  uuid := auth.uid();
  v_group_id uuid;
  v_fid      uuid;
begin
  -- Validate caller
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  -- Create or reuse a friend group for this find + creator
  select id into v_group_id
  from friend_groups
  where find_id = p_find_id and creator_id = v_user_id
  limit 1;

  if v_group_id is null then
    insert into friend_groups (find_id, creator_id)
    values (p_find_id, v_user_id)
    returning id into v_group_id;

    -- Add creator as member
    insert into friend_group_members (group_id, user_id, invited_by, invite_status)
    values (v_group_id, v_user_id, v_user_id, 'joined');
  end if;

  -- For each friend, validate friendship and add them
  foreach v_fid in array p_friend_ids loop
    -- Skip if not actually a friend
    if not exists (
      select 1 from friendships
      where user_id = v_user_id and friend_id = v_fid and status = 'accepted'
    ) then
      continue;
    end if;

    -- Add to group members
    insert into friend_group_members (group_id, user_id, invited_by, invite_status)
    values (v_group_id, v_fid, v_user_id, 'joined')
    on conflict (group_id, user_id) do nothing;

    -- Deliver the find
    insert into friend_find_deliveries (user_id, find_id, delivered_at)
    values (v_fid, p_find_id, now())
    on conflict (user_id, find_id) do nothing;
  end loop;

  return v_group_id;
end;
$$;

-- ============================================================
-- 3. add_friend_by_phone(p_phone text)
--    Looks up a user by phone. If found and not self and not
--    already friends, creates bidirectional friendships.
--    Returns JSON: { found: bool, friend_id, first_name, already_friends }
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
  v_existing    bool;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  -- Look up profile by phone_number
  select id, first_name into v_friend_id, v_friend_name
  from profiles
  where phone_number = p_phone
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

-- ============================================================
-- 4. Updated claim_pending_invites — returns inviter IDs as JSON
--    so the client can notify inviters about the new friendship.
--    Must drop first because return type changed from int to jsonb.
-- ============================================================
drop function if exists claim_pending_invites();

create or replace function claim_pending_invites()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id    uuid := auth.uid();
  v_phone      text;
  v_invite     record;
  v_claimed    int := 0;
  v_inviter_ids uuid[] := '{}';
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

    -- 2. Add user to friend group (only if invite has a group)
    if v_invite.friend_group_id is not null then
      insert into friend_group_members (group_id, user_id, invited_by, invite_status)
      values (v_invite.friend_group_id, v_user_id, v_invite.invited_by, 'joined')
      on conflict (group_id, user_id) do nothing;

      -- 3. Deliver the find
      insert into friend_find_deliveries (user_id, find_id, delivered_at)
      select v_user_id, fg.find_id, now()
      from friend_groups fg
      where fg.id = v_invite.friend_group_id
      on conflict (user_id, find_id) do nothing;
    end if;

    -- 4. Create friendship (both directions)
    insert into friendships (user_id, friend_id, status)
    values (v_invite.invited_by, v_user_id, 'accepted')
    on conflict (user_id, friend_id) do nothing;

    insert into friendships (user_id, friend_id, status)
    values (v_user_id, v_invite.invited_by, 'accepted')
    on conflict (user_id, friend_id) do nothing;

    v_inviter_ids := array_append(v_inviter_ids, v_invite.invited_by);
    v_claimed := v_claimed + 1;
  end loop;

  return jsonb_build_object(
    'claimed', v_claimed,
    'inviter_ids', to_jsonb(v_inviter_ids)
  );
end;
$$;

-- ============================================================
-- 5. Enable Realtime on friendships table
-- ============================================================
alter publication supabase_realtime add table friendships;
