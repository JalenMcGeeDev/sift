-- Fix: push notification payloads missing find_id / group_id needed
-- for client-side deep linking when tapped.

-- 1. share_find_with_friends: include find_id in notification payload
CREATE OR REPLACE FUNCTION share_find_with_friends(
  p_friend_ids uuid[],
  p_find_id    uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id      uuid := auth.uid();
  v_group_id     uuid;
  v_fid          uuid;
  v_user_name    text;
  v_notified_ids uuid[] := '{}';
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT first_name INTO v_user_name
  FROM profiles WHERE id = v_user_id;
  v_user_name := coalesce(v_user_name, 'A friend');

  SELECT id INTO v_group_id
  FROM personal_groups
  WHERE find_id = p_find_id AND creator_id = v_user_id
  LIMIT 1;

  IF v_group_id IS NULL THEN
    INSERT INTO personal_groups (find_id, creator_id)
    VALUES (p_find_id, v_user_id)
    RETURNING id INTO v_group_id;

    INSERT INTO personal_group_members (group_id, user_id, invited_by, invite_status)
    VALUES (v_group_id, v_user_id, v_user_id, 'joined');
  END IF;

  FOREACH v_fid IN ARRAY p_friend_ids LOOP
    IF NOT EXISTS (
      SELECT 1 FROM friendships
      WHERE user_id = v_user_id AND friend_id = v_fid AND status = 'accepted'
    ) THEN
      CONTINUE;
    END IF;

    INSERT INTO personal_group_members (group_id, user_id, invited_by, invite_status)
    VALUES (v_group_id, v_fid, v_user_id, 'joined')
    ON CONFLICT (group_id, user_id) DO NOTHING;

    v_notified_ids := array_append(v_notified_ids, v_fid);
  END LOOP;

  IF array_length(v_notified_ids, 1) > 0 THEN
    PERFORM send_expo_push(
      v_notified_ids,
      'A friend shared a find with you',
      v_user_name || ' shared a find with you!',
      jsonb_build_object('type', 'find_shared', 'find_id', p_find_id)
    );
  END IF;

  RETURN v_group_id;
END;
$$;


-- 2. claim_pending_invites: use 'find_shared' (not 'shared_find') and include find_id
CREATE OR REPLACE FUNCTION claim_pending_invites()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id       uuid := auth.uid();
  v_phone         text;
  v_invite        record;
  v_inviter_ids   uuid[] := '{}';
  v_inviter_name  text;
  v_claimed       int := 0;
  v_first_find_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT phone INTO v_phone FROM auth.users WHERE id = v_user_id;
  IF v_phone IS NULL THEN
    RETURN jsonb_build_object('claimed', 0, 'inviter_ids', '[]'::jsonb);
  END IF;

  FOR v_invite IN
    SELECT fi.id, fi.invited_by, fi.friend_group_id, pg.find_id
    FROM friend_invites fi
    LEFT JOIN personal_groups pg ON pg.id = fi.friend_group_id
    WHERE fi.invited_phone = v_phone
      AND fi.used_by IS NULL
  LOOP
    UPDATE friend_invites SET used_by = v_user_id WHERE id = v_invite.id;

    IF NOT EXISTS (
      SELECT 1 FROM friendships
      WHERE user_id = v_invite.invited_by AND friend_id = v_user_id
    ) THEN
      INSERT INTO friendships (user_id, friend_id, status)
      VALUES (v_invite.invited_by, v_user_id, 'accepted');
      INSERT INTO friendships (user_id, friend_id, status)
      VALUES (v_user_id, v_invite.invited_by, 'accepted');
    END IF;

    IF v_invite.friend_group_id IS NOT NULL THEN
      INSERT INTO personal_group_members (group_id, user_id, invited_by, invite_status)
      VALUES (v_invite.friend_group_id, v_user_id, v_invite.invited_by, 'joined')
      ON CONFLICT (group_id, user_id) DO NOTHING;

      INSERT INTO personal_find_deliveries (user_id, find_id, delivered_at)
      SELECT v_user_id, pg.find_id, now()
      FROM personal_groups pg
      WHERE pg.id = v_invite.friend_group_id
      ON CONFLICT (user_id, find_id) DO UPDATE SET delivered_at = now()
      WHERE personal_find_deliveries.user_id = v_user_id;
    END IF;

    IF v_first_find_id IS NULL AND v_invite.find_id IS NOT NULL THEN
      v_first_find_id := v_invite.find_id;
    END IF;

    v_inviter_ids := array_append(v_inviter_ids, v_invite.invited_by);
    v_claimed := v_claimed + 1;
  END LOOP;

  IF v_claimed > 0 THEN
    SELECT first_name INTO v_inviter_name
    FROM profiles
    WHERE id = v_inviter_ids[1];
    v_inviter_name := coalesce(v_inviter_name, 'Someone');

    IF v_claimed = 1 THEN
      PERFORM send_expo_push(
        array[v_user_id],
        'New find shared with you 📖',
        v_inviter_name || ' shared a find with you!',
        jsonb_build_object('type', 'find_shared', 'find_id', v_first_find_id)
      );
    ELSE
      PERFORM send_expo_push(
        array[v_user_id],
        'New finds shared with you 📖',
        v_inviter_name || ' and others shared finds with you!',
        jsonb_build_object('type', 'find_shared')
      );
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'claimed', v_claimed,
    'inviter_ids', to_jsonb(v_inviter_ids)
  );
END;
$$;


-- 3. notify_owner_on_friend_message: include find_id in payload
CREATE OR REPLACE FUNCTION notify_owner_on_friend_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_creator_id uuid;
  v_sender_name text;
  v_find_id uuid;
BEGIN
  SELECT creator_id, find_id INTO v_creator_id, v_find_id
  FROM personal_groups
  WHERE id = NEW.group_id;

  IF v_creator_id IS NULL OR v_creator_id = NEW.user_id THEN
    RETURN NEW;
  END IF;

  SELECT first_name INTO v_sender_name
  FROM profiles
  WHERE id = NEW.user_id;
  v_sender_name := coalesce(v_sender_name, 'Someone');

  PERFORM send_expo_push(
    array[v_creator_id],
    'New comment on your find',
    v_sender_name || ' replied in your discussion!',
    jsonb_build_object('type', 'friend_chat_reply', 'find_id', v_find_id, 'group_id', NEW.group_id)
  );

  RETURN NEW;
END;
$$;


-- 4. notify_group_on_message: include find_id in payload
CREATE OR REPLACE FUNCTION notify_group_on_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_other_ids   uuid[];
  v_sender_name text;
  v_find_id     uuid;
BEGIN
  SELECT array_agg(user_id)
  INTO v_other_ids
  FROM find_group_members
  WHERE group_id = NEW.group_id
    AND user_id <> NEW.user_id;

  IF v_other_ids IS NULL OR array_length(v_other_ids, 1) IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT first_name INTO v_sender_name
  FROM profiles
  WHERE id = NEW.user_id;
  v_sender_name := coalesce(v_sender_name, 'Someone');

  -- Look up the find_id from the group
  SELECT find_id INTO v_find_id
  FROM find_groups
  WHERE id = NEW.group_id;

  PERFORM send_expo_push(
    v_other_ids,
    'New comment in your group',
    v_sender_name || ' left a comment in your group discussion!',
    jsonb_build_object('type', 'group_chat_reply', 'find_id', v_find_id, 'group_id', NEW.group_id)
  );

  RETURN NEW;
END;
$$;


-- 5. Add find_shared enum if missing (for claim_pending_invites fix)
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'find_shared';
