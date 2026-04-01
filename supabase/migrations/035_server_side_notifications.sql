-- Move push notifications from fire-and-forget client calls to
-- reliable server-side delivery via pg_net → Expo Push API.
--
-- Problem: the client sends notifications as a fire-and-forget
-- supabase.functions.invoke() that silently drops on network
-- issues, navigation, or component unmount.
--
-- Fix: each RPC now calls net.http_post() to the Expo Push API
-- directly.  pg_net fires the request asynchronously after the
-- transaction commits, so it never blocks the RPC response.

-- 1. Enable pg_net (already available on Supabase hosted)
create extension if not exists pg_net with schema net;

-- 2. Helper: send Expo push notifications from SQL
create or replace function send_expo_push(
  p_user_ids  uuid[],
  p_title     text,
  p_body      text,
  p_data      jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tokens  text[];
  v_messages jsonb;
begin
  -- Collect push tokens for the target users
  select array_agg(pt.token)
  into v_tokens
  from push_tokens pt
  where pt.user_id = any(p_user_ids);

  if v_tokens is null or array_length(v_tokens, 1) is null then
    return;  -- no tokens → nothing to send
  end if;

  -- Build Expo push messages array
  select jsonb_agg(jsonb_build_object(
    'to',    tok,
    'sound', 'default',
    'title', p_title,
    'body',  p_body,
    'data',  p_data
  ))
  into v_messages
  from unnest(v_tokens) as tok;

  -- Fire async HTTP POST to the Expo Push API (runs after commit)
  perform net.http_post(
    url     := 'https://exp.host/--/api/v2/push/send',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body    := v_messages
  );
end;
$$;

-- 3. Update share_find_with_friends to send push server-side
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
  v_user_id      uuid := auth.uid();
  v_group_id     uuid;
  v_fid          uuid;
  v_user_name    text;
  v_notified_ids uuid[] := '{}';
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  -- Sharer's display name
  select first_name into v_user_name
  from profiles where id = v_user_id;
  v_user_name := coalesce(v_user_name, 'A friend');

  -- Create or reuse a friend group for this find + creator
  select id into v_group_id
  from friend_groups
  where find_id = p_find_id and creator_id = v_user_id
  limit 1;

  if v_group_id is null then
    insert into friend_groups (find_id, creator_id)
    values (p_find_id, v_user_id)
    returning id into v_group_id;

    insert into friend_group_members (group_id, user_id, invited_by, invite_status)
    values (v_group_id, v_user_id, v_user_id, 'joined');
  end if;

  -- Add each validated friend
  foreach v_fid in array p_friend_ids loop
    if not exists (
      select 1 from friendships
      where user_id = v_user_id and friend_id = v_fid and status = 'accepted'
    ) then
      continue;
    end if;

    insert into friend_group_members (group_id, user_id, invited_by, invite_status)
    values (v_group_id, v_fid, v_user_id, 'joined')
    on conflict (group_id, user_id) do nothing;

    insert into friend_find_deliveries (user_id, find_id, delivered_at)
    values (v_fid, p_find_id, now())
    on conflict (user_id, find_id) do nothing;

    v_notified_ids := array_append(v_notified_ids, v_fid);
  end loop;

  -- Server-side push notification
  if array_length(v_notified_ids, 1) > 0 then
    perform send_expo_push(
      v_notified_ids,
      'A friend shared a find with you',
      v_user_name || ' shared a find with you!',
      '{"type":"find_shared"}'::jsonb
    );
  end if;

  return v_group_id;
end;
$$;

-- 4. Update add_friend_by_phone to send push server-side
create or replace function add_friend_by_phone(p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id     uuid := auth.uid();
  v_user_name   text;
  v_friend_id   uuid;
  v_friend_name text;
  v_existing    friendship_status;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  -- Sharer's name for the notification
  select first_name into v_user_name
  from profiles where id = v_user_id;
  v_user_name := coalesce(v_user_name, 'Someone');

  declare v_normalized text := regexp_replace(p_phone, '^\+', '');
  begin
    select id, first_name into v_friend_id, v_friend_name
    from profiles
    where regexp_replace(phone_number, '^\+', '') = v_normalized
    limit 1;
  end;

  if v_friend_id is null then
    return jsonb_build_object('found', false);
  end if;

  if v_friend_id = v_user_id then
    return jsonb_build_object('found', true, 'error', 'cannot_add_self');
  end if;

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

  -- Create a pending friend request
  insert into friendships (user_id, friend_id, status)
  values (v_user_id, v_friend_id, 'pending')
  on conflict (user_id, friend_id) do nothing;

  -- Server-side push notification
  perform send_expo_push(
    array[v_friend_id],
    'Friend Invite 👋',
    v_user_name || ' wants to share discussions with you on Find!',
    '{"type":"friend_request"}'::jsonb
  );

  return jsonb_build_object(
    'found', true,
    'already_friends', false,
    'request_sent', true,
    'friend_id', v_friend_id,
    'first_name', v_friend_name
  );
end;
$$;

-- 5. Update respond_to_friend_request to send push server-side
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
    update friendships set status = 'accepted' where id = p_friendship_id;

    insert into friendships (user_id, friend_id, status)
    values (v_user_id, v_requester, 'accepted')
    on conflict (user_id, friend_id)
      do update set status = 'accepted';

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
    delete from friendships where id = p_friendship_id;
    return jsonb_build_object('rejected', true);
  end if;
end;
$$;
