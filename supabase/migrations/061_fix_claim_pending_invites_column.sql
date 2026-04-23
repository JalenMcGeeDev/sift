-- Fix claim_pending_invites: use fi.phone_number (correct column name)
-- Migration 059 accidentally used fi.invited_phone which does not exist.
-- The correct column is phone_number, as defined in 003_friends_schema.sql.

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
    WHERE fi.phone_number = v_phone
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
