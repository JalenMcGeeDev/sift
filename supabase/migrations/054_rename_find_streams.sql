-- 054_rename_find_streams.sql
-- Rename "strangers"/"friends" find streams to "groups"/"personal"
-- Social graph tables (friendships, friend_invites) stay unchanged.

BEGIN;

-- ============================================================
-- 1. RENAME TABLES (10 tables)
-- ============================================================

ALTER TABLE daily_find_deliveries RENAME TO group_find_deliveries;
ALTER TABLE groups               RENAME TO find_groups;
ALTER TABLE group_members        RENAME TO find_group_members;
ALTER TABLE chat_messages        RENAME TO group_messages;
ALTER TABLE chat_message_reactions RENAME TO group_message_reactions;

ALTER TABLE friend_find_deliveries       RENAME TO personal_find_deliveries;
ALTER TABLE friend_groups                RENAME TO personal_groups;
ALTER TABLE friend_group_members         RENAME TO personal_group_members;
ALTER TABLE friend_chat_messages         RENAME TO personal_messages;
ALTER TABLE friend_chat_message_reactions RENAME TO personal_message_reactions;

-- ============================================================
-- 2. RENAME COLUMN
-- ============================================================

ALTER TABLE profiles RENAME COLUMN strangers_intro_seen TO groups_intro_seen;

-- ============================================================
-- 3. REALTIME PUBLICATION — remove old, add new
-- ============================================================

ALTER PUBLICATION supabase_realtime DROP TABLE group_messages;
ALTER PUBLICATION supabase_realtime DROP TABLE personal_messages;
ALTER PUBLICATION supabase_realtime DROP TABLE group_message_reactions;
ALTER PUBLICATION supabase_realtime DROP TABLE personal_message_reactions;
ALTER PUBLICATION supabase_realtime DROP TABLE personal_group_members;

ALTER PUBLICATION supabase_realtime ADD TABLE group_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE personal_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE group_message_reactions;
ALTER PUBLICATION supabase_realtime ADD TABLE personal_message_reactions;
ALTER PUBLICATION supabase_realtime ADD TABLE personal_group_members;

-- ============================================================
-- 4. DROP TRIGGER (before dropping function)
-- ============================================================

DROP TRIGGER IF EXISTS trg_notify_owner_on_friend_message ON personal_messages;

-- ============================================================
-- 5. DROP AND RECREATE FUNCTIONS (7 functions)
-- ============================================================

-- 5a. auth_user_friend_group_ids → references personal_group_members
CREATE OR REPLACE FUNCTION auth_user_friend_group_ids()
RETURNS SETOF uuid
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT group_id FROM personal_group_members WHERE user_id = auth.uid();
$$;

-- 5b. deliver_first_find → references personal_find_deliveries
CREATE OR REPLACE FUNCTION deliver_first_find()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id          uuid   := auth.uid();
  v_user_interests   text[];
  v_rec              record;
  v_delivered        int    := 0;
  v_used_categories  text[] := '{}';
  v_used_types       text[] := '{}';
  v_used_sources     text[] := '{}';
BEGIN
  SELECT interests INTO v_user_interests
  FROM profiles
  WHERE id = v_user_id;

  IF v_user_interests IS NULL OR array_length(v_user_interests, 1) IS NULL THEN
    RETURN;
  END IF;

  -- Pass 1: interest-matched, distinct category + content_type + source
  FOR v_rec IN
    SELECT f.id, f.category::text AS category, f.content_type::text AS ctype, f.source_name
    FROM finds f
    WHERE f.webview_verified = true
      AND EXISTS (
        SELECT 1
        FROM unnest(v_user_interests) AS ui(interest)
        JOIN interests i ON i.id = ui.interest
        WHERE f.category::text = i.category::text
      )
      AND NOT EXISTS (
        SELECT 1 FROM personal_find_deliveries pfd
        WHERE pfd.user_id = v_user_id AND pfd.find_id = f.id
      )
    ORDER BY f.created_at DESC
  LOOP
    IF v_rec.category   = ANY(v_used_categories) THEN CONTINUE; END IF;
    IF v_rec.ctype      = ANY(v_used_types)      THEN CONTINUE; END IF;
    IF v_rec.source_name = ANY(v_used_sources)    THEN CONTINUE; END IF;

    INSERT INTO personal_find_deliveries (user_id, find_id, delivered_at)
    VALUES (v_user_id, v_rec.id, now())
    ON CONFLICT DO NOTHING;

    v_delivered       := v_delivered + 1;
    v_used_categories := array_append(v_used_categories, v_rec.category);
    v_used_types      := array_append(v_used_types, v_rec.ctype);
    v_used_sources    := array_append(v_used_sources, v_rec.source_name);
    EXIT WHEN v_delivered >= 3;
  END LOOP;

  -- Pass 2: interest-matched, relax content_type, distinct category + source
  IF v_delivered < 3 THEN
    FOR v_rec IN
      SELECT f.id, f.category::text AS category, f.source_name
      FROM finds f
      WHERE f.webview_verified = true
        AND EXISTS (
          SELECT 1
          FROM unnest(v_user_interests) AS ui(interest)
          JOIN interests i ON i.id = ui.interest
          WHERE f.category::text = i.category::text
        )
        AND NOT EXISTS (
          SELECT 1 FROM personal_find_deliveries pfd
          WHERE pfd.user_id = v_user_id AND pfd.find_id = f.id
        )
      ORDER BY f.created_at DESC
    LOOP
      IF v_rec.category    = ANY(v_used_categories) THEN CONTINUE; END IF;
      IF v_rec.source_name = ANY(v_used_sources)    THEN CONTINUE; END IF;

      INSERT INTO personal_find_deliveries (user_id, find_id, delivered_at)
      VALUES (v_user_id, v_rec.id, now())
      ON CONFLICT DO NOTHING;

      v_delivered       := v_delivered + 1;
      v_used_categories := array_append(v_used_categories, v_rec.category);
      v_used_sources    := array_append(v_used_sources, v_rec.source_name);
      EXIT WHEN v_delivered >= 3;
    END LOOP;
  END IF;

  -- Pass 3: any verified finds (no interest filter), distinct category + source
  IF v_delivered < 3 THEN
    FOR v_rec IN
      SELECT f.id, f.category::text AS category, f.source_name
      FROM finds f
      WHERE f.webview_verified = true
        AND NOT EXISTS (
          SELECT 1 FROM personal_find_deliveries pfd
          WHERE pfd.user_id = v_user_id AND pfd.find_id = f.id
        )
      ORDER BY f.created_at DESC
    LOOP
      IF v_rec.category    = ANY(v_used_categories) THEN CONTINUE; END IF;
      IF v_rec.source_name = ANY(v_used_sources)    THEN CONTINUE; END IF;

      INSERT INTO personal_find_deliveries (user_id, find_id, delivered_at)
      VALUES (v_user_id, v_rec.id, now())
      ON CONFLICT DO NOTHING;

      v_delivered       := v_delivered + 1;
      v_used_categories := array_append(v_used_categories, v_rec.category);
      v_used_sources    := array_append(v_used_sources, v_rec.source_name);
      EXIT WHEN v_delivered >= 3;
    END LOOP;
  END IF;

  -- Pass 4: any verified finds, no diversity constraints
  IF v_delivered < 3 THEN
    FOR v_rec IN
      SELECT f.id
      FROM finds f
      WHERE f.webview_verified = true
        AND NOT EXISTS (
          SELECT 1 FROM personal_find_deliveries pfd
          WHERE pfd.user_id = v_user_id AND pfd.find_id = f.id
        )
      ORDER BY f.created_at DESC
      LIMIT (3 - v_delivered)
    LOOP
      INSERT INTO personal_find_deliveries (user_id, find_id, delivered_at)
      VALUES (v_user_id, v_rec.id, now())
      ON CONFLICT DO NOTHING;

      v_delivered := v_delivered + 1;
    END LOOP;
  END IF;
END;
$$;

-- 5c. deliver_bonus_find → references personal_find_deliveries
CREATE OR REPLACE FUNCTION deliver_bonus_find()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id  uuid := auth.uid();
  v_today    timestamptz;
  v_count    int;
  v_find_id  uuid;
  v_interests text[];
BEGIN
  v_today := (current_date AT TIME ZONE 'America/New_York');

  SELECT count(*) INTO v_count
  FROM personal_find_deliveries
  WHERE user_id = v_user_id
    AND delivered_at >= v_today;

  IF v_count >= 4 THEN
    RAISE EXCEPTION 'Bonus find already claimed today';
  END IF;

  SELECT interests INTO v_interests
  FROM profiles
  WHERE id = v_user_id;

  SELECT f.id INTO v_find_id
  FROM finds f
  WHERE f.webview_verified = true
    AND NOT EXISTS (
      SELECT 1 FROM personal_find_deliveries pfd
      WHERE pfd.user_id = v_user_id AND pfd.find_id = f.id
    )
    AND EXISTS (
      SELECT 1
      FROM unnest(v_interests) AS ui(interest)
      JOIN interests i ON i.id = ui.interest
      WHERE f.category::text = i.category::text
    )
  ORDER BY random()
  LIMIT 1;

  IF v_find_id IS NULL THEN
    SELECT f.id INTO v_find_id
    FROM finds f
    WHERE f.webview_verified = true
      AND NOT EXISTS (
        SELECT 1 FROM personal_find_deliveries pfd
        WHERE pfd.user_id = v_user_id AND pfd.find_id = f.id
      )
    ORDER BY random()
    LIMIT 1;
  END IF;

  IF v_find_id IS NULL THEN
    RAISE EXCEPTION 'No bonus finds available';
  END IF;

  INSERT INTO personal_find_deliveries (user_id, find_id, delivered_at)
  VALUES (v_user_id, v_find_id, now());

  RETURN v_find_id;
END;
$$;

-- 5d. share_find_with_friends → references personal_groups, personal_group_members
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
      '{"type":"find_shared"}'::jsonb
    );
  END IF;

  RETURN v_group_id;
END;
$$;

-- 5e. claim_pending_invites → references personal_group_members, personal_find_deliveries, personal_groups
CREATE OR REPLACE FUNCTION claim_pending_invites()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id     uuid := auth.uid();
  v_phone       text;
  v_invite      record;
  v_claimed     int := 0;
  v_inviter_ids uuid[] := '{}';
  v_inviter_name text;
  v_existing_status friendship_status;
BEGIN
  SELECT phone INTO v_phone
  FROM auth.users
  WHERE id = v_user_id;

  IF v_phone IS NULL OR v_phone = '' THEN
    RETURN jsonb_build_object('claimed', 0, 'inviter_ids', '[]'::jsonb);
  END IF;

  FOR v_invite IN
    SELECT fi.id, fi.friend_group_id, fi.invited_by
    FROM friend_invites fi
    WHERE fi.phone_number = v_phone
      AND fi.used_by IS NULL
      AND (fi.expires_at IS NULL OR fi.expires_at > now())
  LOOP
    UPDATE friend_invites
    SET used_by = v_user_id
    WHERE id = v_invite.id;

    IF v_invite.friend_group_id IS NOT NULL THEN
      INSERT INTO personal_group_members (group_id, user_id, invited_by, invite_status)
      VALUES (v_invite.friend_group_id, v_user_id, v_invite.invited_by, 'pending')
      ON CONFLICT (group_id, user_id) DO NOTHING;

      INSERT INTO personal_find_deliveries (user_id, find_id, delivered_at)
      SELECT v_user_id, pg.find_id, now()
      FROM personal_groups pg
      WHERE pg.id = v_invite.friend_group_id
      ON CONFLICT (user_id, find_id) DO NOTHING;
    END IF;

    SELECT status INTO v_existing_status
    FROM friendships
    WHERE (user_id = v_invite.invited_by AND friend_id = v_user_id)
       OR (user_id = v_user_id AND friend_id = v_invite.invited_by)
    LIMIT 1;

    IF v_existing_status IS NULL THEN
      INSERT INTO friendships (user_id, friend_id, status)
      VALUES (v_invite.invited_by, v_user_id, 'pending')
      ON CONFLICT (user_id, friend_id) DO NOTHING;
    END IF;

    IF v_existing_status = 'accepted' AND v_invite.friend_group_id IS NOT NULL THEN
      UPDATE personal_group_members
      SET invite_status = 'joined'
      WHERE group_id = v_invite.friend_group_id
        AND user_id = v_user_id;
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
        '{"type":"shared_find"}'::jsonb
      );
    ELSE
      PERFORM send_expo_push(
        array[v_user_id],
        'New finds shared with you 📖',
        v_inviter_name || ' and others shared finds with you!',
        '{"type":"shared_find"}'::jsonb
      );
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'claimed', v_claimed,
    'inviter_ids', to_jsonb(v_inviter_ids)
  );
END;
$$;

-- 5f. respond_to_friend_request → references personal_group_members, personal_find_deliveries, personal_groups
CREATE OR REPLACE FUNCTION respond_to_friend_request(
  p_friendship_id uuid,
  p_accept boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id    uuid := auth.uid();
  v_user_name  text;
  v_requester  uuid;
  v_friend_id  uuid;
  v_status     friendship_status;
  v_invite     record;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT user_id, friend_id, status
  INTO v_requester, v_friend_id, v_status
  FROM friendships
  WHERE id = p_friendship_id;

  IF v_friend_id IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  IF v_friend_id <> v_user_id THEN
    RETURN jsonb_build_object('error', 'not_authorized');
  END IF;

  IF v_status <> 'pending' THEN
    RETURN jsonb_build_object('error', 'not_pending');
  END IF;

  IF p_accept THEN
    UPDATE friendships SET status = 'accepted' WHERE id = p_friendship_id;

    INSERT INTO friendships (user_id, friend_id, status)
    VALUES (v_user_id, v_requester, 'accepted')
    ON CONFLICT (user_id, friend_id)
      DO UPDATE SET status = 'accepted';

    FOR v_invite IN
      SELECT fi.friend_group_id
      FROM friend_invites fi
      WHERE fi.invited_by = v_requester
        AND fi.used_by = v_user_id
        AND fi.friend_group_id IS NOT NULL
    LOOP
      UPDATE personal_group_members
      SET invite_status = 'joined'
      WHERE group_id = v_invite.friend_group_id
        AND user_id = v_user_id;
    END LOOP;

    SELECT first_name INTO v_user_name
    FROM profiles WHERE id = v_user_id;
    v_user_name := coalesce(v_user_name, 'A friend');

    PERFORM send_expo_push(
      array[v_requester],
      'Friend request accepted! 🎉',
      v_user_name || ' accepted your friend request!',
      '{"type":"friend_accepted"}'::jsonb
    );

    RETURN jsonb_build_object('accepted', true, 'requester_id', v_requester);
  ELSE
    DELETE FROM friendships WHERE id = p_friendship_id;

    FOR v_invite IN
      SELECT fi.friend_group_id, pg.find_id
      FROM friend_invites fi
      JOIN personal_groups pg ON pg.id = fi.friend_group_id
      WHERE fi.invited_by = v_requester
        AND fi.used_by = v_user_id
        AND fi.friend_group_id IS NOT NULL
    LOOP
      DELETE FROM personal_group_members
      WHERE group_id = v_invite.friend_group_id
        AND user_id = v_user_id;

      DELETE FROM personal_find_deliveries
      WHERE user_id = v_user_id
        AND find_id = v_invite.find_id;
    END LOOP;

    RETURN jsonb_build_object('rejected', true);
  END IF;
END;
$$;

-- 5g. notify_owner_on_friend_message → references personal_groups
CREATE OR REPLACE FUNCTION notify_owner_on_friend_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_creator_id  uuid;
  v_sender_name text;
BEGIN
  SELECT creator_id INTO v_creator_id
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
    '{"type":"friend_chat_reply","group_id":"' || NEW.group_id || '"}'::jsonb
  );

  RETURN NEW;
END;
$$;

-- ============================================================
-- 6. RECREATE TRIGGER on new table name
-- ============================================================

CREATE TRIGGER trg_notify_owner_on_friend_message
  AFTER INSERT ON personal_messages
  FOR EACH ROW
  EXECUTE FUNCTION notify_owner_on_friend_message();

-- ============================================================
-- 7. DROP AND RECREATE RLS POLICIES
--    Policies on renamed tables whose bodies reference old names
-- ============================================================

-- --- group_find_deliveries (was daily_find_deliveries) ---
DROP POLICY IF EXISTS "Users can read own deliveries" ON group_find_deliveries;
CREATE POLICY "Users can read own deliveries"
  ON group_find_deliveries FOR SELECT USING (auth.uid() = user_id);

-- --- find_groups (was groups) ---
DROP POLICY IF EXISTS "Members can read their groups" ON find_groups;
CREATE POLICY "Members can read their groups"
  ON find_groups FOR SELECT USING (
    EXISTS (SELECT 1 FROM find_group_members WHERE find_group_members.group_id = find_groups.id AND find_group_members.user_id = auth.uid())
  );

-- --- find_group_members (was group_members) ---
DROP POLICY IF EXISTS "Members can read group membership" ON find_group_members;
CREATE POLICY "Members can read group membership"
  ON find_group_members FOR SELECT USING (
    EXISTS (SELECT 1 FROM find_group_members gm WHERE gm.group_id = find_group_members.group_id AND gm.user_id = auth.uid())
  );

-- --- group_messages (was chat_messages) ---
DROP POLICY IF EXISTS "Group members can read messages" ON group_messages;
CREATE POLICY "Group members can read messages"
  ON group_messages FOR SELECT USING (
    EXISTS (SELECT 1 FROM find_group_members WHERE find_group_members.group_id = group_messages.group_id AND find_group_members.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Group members can insert messages" ON group_messages;
CREATE POLICY "Group members can insert messages"
  ON group_messages FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM find_group_members WHERE find_group_members.group_id = group_messages.group_id AND find_group_members.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM find_groups WHERE find_groups.id = group_messages.group_id AND find_groups.is_closed = false AND find_groups.closes_at > now())
  );

DROP POLICY IF EXISTS "Users can update own messages" ON group_messages;
CREATE POLICY "Users can update own messages"
  ON group_messages FOR UPDATE USING (
    auth.uid() = user_id
  ) WITH CHECK (
    auth.uid() = user_id
  );

-- --- group_message_reactions (was chat_message_reactions) ---
DROP POLICY IF EXISTS "Group members can view reactions" ON group_message_reactions;
CREATE POLICY "Group members can view reactions"
  ON group_message_reactions FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM group_messages cm
      JOIN find_group_members gm ON gm.group_id = cm.group_id
      WHERE cm.id = group_message_reactions.message_id
        AND gm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Group members can add reactions" ON group_message_reactions;
CREATE POLICY "Group members can add reactions"
  ON group_message_reactions FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM group_messages cm
      JOIN find_group_members gm ON gm.group_id = cm.group_id
      WHERE cm.id = group_message_reactions.message_id
        AND gm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can remove own reactions" ON group_message_reactions;
CREATE POLICY "Users can remove own reactions"
  ON group_message_reactions FOR DELETE USING (
    auth.uid() = user_id
  );

-- --- personal_find_deliveries (was friend_find_deliveries) ---
DROP POLICY IF EXISTS "Users can read own friend deliveries" ON personal_find_deliveries;
CREATE POLICY "Users can read own friend deliveries"
  ON personal_find_deliveries FOR SELECT USING (auth.uid() = user_id);

-- --- personal_groups (was friend_groups) ---
DROP POLICY IF EXISTS "Members can read their friend groups" ON personal_groups;
CREATE POLICY "Members can read their friend groups"
  ON personal_groups FOR SELECT USING (
    creator_id = auth.uid()
    OR id IN (SELECT auth_user_friend_group_ids())
  );

DROP POLICY IF EXISTS "Authenticated users can create friend groups" ON personal_groups;
CREATE POLICY "Authenticated users can create friend groups"
  ON personal_groups FOR INSERT WITH CHECK (auth.uid() = creator_id);

DROP POLICY IF EXISTS "Creator can update friend group" ON personal_groups;
CREATE POLICY "Creator can update friend group"
  ON personal_groups FOR UPDATE USING (auth.uid() = creator_id);

-- --- personal_group_members (was friend_group_members) ---
DROP POLICY IF EXISTS "Members can read friend group membership" ON personal_group_members;
CREATE POLICY "Members can read friend group membership"
  ON personal_group_members FOR SELECT USING (
    group_id IN (SELECT auth_user_friend_group_ids())
  );

DROP POLICY IF EXISTS "Creator can add friend group members" ON personal_group_members;
CREATE POLICY "Creator can add friend group members"
  ON personal_group_members FOR INSERT WITH CHECK (
    auth.uid() = personal_group_members.user_id
    OR EXISTS (
      SELECT 1 FROM personal_groups
      WHERE personal_groups.id = personal_group_members.group_id
        AND personal_groups.creator_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Creator can update friend group members" ON personal_group_members;
CREATE POLICY "Creator can update friend group members"
  ON personal_group_members FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM personal_groups
      WHERE personal_groups.id = personal_group_members.group_id
        AND personal_groups.creator_id = auth.uid()
    )
  );

-- --- personal_messages (was friend_chat_messages) ---
DROP POLICY IF EXISTS "Friend group members can read messages" ON personal_messages;
CREATE POLICY "Friend group members can read messages"
  ON personal_messages FOR SELECT USING (
    group_id IN (SELECT auth_user_friend_group_ids())
  );

DROP POLICY IF EXISTS "Friend group members can insert messages" ON personal_messages;
CREATE POLICY "Friend group members can insert messages"
  ON personal_messages FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND group_id IN (SELECT auth_user_friend_group_ids())
  );

DROP POLICY IF EXISTS "Users can update own friend messages" ON personal_messages;
CREATE POLICY "Users can update own friend messages"
  ON personal_messages FOR UPDATE USING (
    auth.uid() = user_id
  ) WITH CHECK (
    auth.uid() = user_id
  );

-- --- personal_message_reactions (was friend_chat_message_reactions) ---
DROP POLICY IF EXISTS "Friend group members can view reactions" ON personal_message_reactions;
CREATE POLICY "Friend group members can view reactions"
  ON personal_message_reactions FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM personal_messages fcm
      JOIN personal_group_members fgm ON fgm.group_id = fcm.group_id
      WHERE fcm.id = personal_message_reactions.message_id
        AND fgm.user_id = auth.uid()
        AND fgm.invite_status = 'joined'
    )
  );

DROP POLICY IF EXISTS "Friend group members can add reactions" ON personal_message_reactions;
CREATE POLICY "Friend group members can add reactions"
  ON personal_message_reactions FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM personal_messages fcm
      JOIN personal_group_members fgm ON fgm.group_id = fcm.group_id
      WHERE fcm.id = personal_message_reactions.message_id
        AND fgm.user_id = auth.uid()
        AND fgm.invite_status = 'joined'
    )
  );

DROP POLICY IF EXISTS "Users can remove own friend reactions" ON personal_message_reactions;
CREATE POLICY "Users can remove own friend reactions"
  ON personal_message_reactions FOR DELETE USING (
    auth.uid() = user_id
  );

-- ============================================================
-- 8. RLS POLICIES ON CHILD TABLES (not renamed, but reference renamed tables)
-- ============================================================

-- --- message_votes (references group_messages + find_group_members) ---
DROP POLICY IF EXISTS "Group members can vote on messages" ON message_votes;
CREATE POLICY "Group members can vote on messages"
  ON message_votes FOR ALL USING (
    EXISTS (
      SELECT 1 FROM group_messages cm
      JOIN find_group_members gm ON gm.group_id = cm.group_id
      WHERE cm.id = message_votes.message_id AND gm.user_id = auth.uid()
    )
  );

-- --- post_session_votes (references find_group_members) ---
DROP POLICY IF EXISTS "Group members can cast post-session votes" ON post_session_votes;
CREATE POLICY "Group members can cast post-session votes"
  ON post_session_votes FOR ALL USING (
    EXISTS (SELECT 1 FROM find_group_members WHERE find_group_members.group_id = post_session_votes.group_id AND find_group_members.user_id = auth.uid())
  );

-- --- chat_message_edits (references group_messages + find_group_members) ---
DROP POLICY IF EXISTS "Group members can view edit history" ON chat_message_edits;
CREATE POLICY "Group members can view edit history"
  ON chat_message_edits FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM group_messages cm
      JOIN find_group_members gm ON gm.group_id = cm.group_id
      WHERE cm.id = chat_message_edits.message_id
        AND gm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Message author can insert edit record" ON chat_message_edits;
CREATE POLICY "Message author can insert edit record"
  ON chat_message_edits FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM group_messages cm
      WHERE cm.id = chat_message_edits.message_id
        AND cm.user_id = auth.uid()
    )
  );

-- --- friend_message_votes (references personal_messages + personal_group_members) ---
DROP POLICY IF EXISTS "Friend group members can vote on messages" ON friend_message_votes;
CREATE POLICY "Friend group members can vote on messages"
  ON friend_message_votes FOR ALL USING (
    EXISTS (
      SELECT 1 FROM personal_messages fcm
      JOIN personal_group_members fgm ON fgm.group_id = fcm.group_id
      WHERE fcm.id = friend_message_votes.message_id AND fgm.user_id = auth.uid()
    )
  );

-- --- friend_chat_message_edits (references personal_messages + personal_group_members) ---
DROP POLICY IF EXISTS "Friend group members can view edit history" ON friend_chat_message_edits;
CREATE POLICY "Friend group members can view edit history"
  ON friend_chat_message_edits FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM personal_messages fcm
      JOIN personal_group_members fgm ON fgm.group_id = fcm.group_id
      WHERE fcm.id = friend_chat_message_edits.message_id
        AND fgm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Friend message author can insert edit record" ON friend_chat_message_edits;
CREATE POLICY "Friend message author can insert edit record"
  ON friend_chat_message_edits FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM personal_messages fcm
      WHERE fcm.id = friend_chat_message_edits.message_id
        AND fcm.user_id = auth.uid()
    )
  );

COMMIT;
