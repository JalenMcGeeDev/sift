-- Fix: push notifications were sent via Expo but never persisted
-- to the notifications table. Add missing enum values and update
-- send_expo_push() to also insert notification rows.

-- 1. Add missing notification_type enum values
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'daily_find';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'friend_request';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'friend_accepted';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'new_friend';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'group_chat_reply';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'friend_chat_reply';

-- 2. Update send_expo_push() to also persist to notifications table
CREATE OR REPLACE FUNCTION send_expo_push(
  p_user_ids  uuid[],
  p_title     text,
  p_body      text,
  p_data      jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tokens   text[];
  v_messages jsonb;
  v_type     notification_type;
  v_uid      uuid;
BEGIN
  -- Collect push tokens for the target users
  SELECT array_agg(pt.token)
  INTO v_tokens
  FROM push_tokens pt
  WHERE pt.user_id = ANY(p_user_ids);

  IF v_tokens IS NULL OR array_length(v_tokens, 1) IS NULL THEN
    -- Still persist the notification even without tokens
    NULL;
  ELSE
    -- Build Expo push messages array
    SELECT jsonb_agg(jsonb_build_object(
      'to',    tok,
      'sound', 'default',
      'title', p_title,
      'body',  p_body,
      'data',  p_data
    ))
    INTO v_messages
    FROM unnest(v_tokens) AS tok;

    -- Fire async HTTP POST to the Expo Push API (runs after commit)
    PERFORM net.http_post(
      url     := 'https://exp.host/--/api/v2/push/send',
      headers := '{"Content-Type": "application/json"}'::jsonb,
      body    := v_messages
    );
  END IF;

  -- Persist to notifications table
  -- Resolve the notification type from the data payload
  BEGIN
    v_type := (p_data->>'type')::notification_type;
  EXCEPTION WHEN OTHERS THEN
    v_type := 'new_finds';  -- fallback
  END;

  FOREACH v_uid IN ARRAY p_user_ids LOOP
    INSERT INTO notifications (user_id, type, payload)
    VALUES (v_uid, v_type, jsonb_build_object(
      'title', p_title,
      'body',  p_body
    ) || p_data);
  END LOOP;
END;
$$;
