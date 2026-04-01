-- claim_pending_invites
-- Called after signup / on app launch. Matches the current user's phone
-- against unclaimed friend_invites and auto-joins them into the
-- corresponding friend groups, friend_find_deliveries, and friendships.

create or replace function claim_pending_invites()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id  uuid := auth.uid();
  v_phone    text;
  v_invite   record;
  v_claimed  int := 0;
begin
  -- Get the user's phone from auth.users
  select phone into v_phone
  from auth.users
  where id = v_user_id;

  if v_phone is null or v_phone = '' then
    return 0;
  end if;

  -- Loop through all unclaimed invites matching this phone number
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

    -- 2. Add user to friend group (skip if already a member)
    insert into friend_group_members (group_id, user_id, invited_by, invite_status)
    values (v_invite.friend_group_id, v_user_id, v_invite.invited_by, 'joined')
    on conflict (group_id, user_id) do nothing;

    -- 3. Deliver the find to the user (look up find_id from group)
    insert into friend_find_deliveries (user_id, find_id, delivered_at)
    select v_user_id, fg.find_id, now()
    from friend_groups fg
    where fg.id = v_invite.friend_group_id
    on conflict (user_id, find_id) do nothing;

    -- 4. Create friendship between inviter and new user (both directions)
    insert into friendships (user_id, friend_id, status)
    values (v_invite.invited_by, v_user_id, 'accepted')
    on conflict (user_id, friend_id) do nothing;

    insert into friendships (user_id, friend_id, status)
    values (v_user_id, v_invite.invited_by, 'accepted')
    on conflict (user_id, friend_id) do nothing;

    v_claimed := v_claimed + 1;
  end loop;

  return v_claimed;
end;
$$;
