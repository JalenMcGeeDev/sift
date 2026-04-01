-- Fix: shared finds were appearing in the "Yours" section because
-- share_find_with_friends inserted into friend_find_deliveries.
-- Shared finds are already accessible via friend_group_members,
-- so that delivery insert was creating duplicates.

-- 1. Recreate share_find_with_friends WITHOUT the delivery insert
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

-- 2. Clean up existing delivery records that came from shares.
--    A delivery is share-originated if the user is in a friend_group_members
--    row where they didn't create the group and had no separate curated delivery
--    before the group was created.
delete from friend_find_deliveries d
where exists (
  select 1
  from friend_group_members fgm
  join friend_groups fg on fg.id = fgm.group_id
  where fgm.user_id = d.user_id
    and fg.find_id  = d.find_id
    and fg.creator_id <> d.user_id
)
and not exists (
  -- Keep the delivery if the user also received it via the daily curation pipeline
  -- (delivered before the group was created, meaning they got it independently)
  select 1
  from friend_group_members fgm2
  join friend_groups fg2 on fg2.id = fgm2.group_id
  where fgm2.user_id = d.user_id
    and fg2.find_id  = d.find_id
    and fg2.creator_id <> d.user_id
    and d.delivered_at < fg2.created_at
);
