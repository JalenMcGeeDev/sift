-- Notify other group members when someone posts a message in a group find discussion.
-- Uses a trigger on group_messages INSERT that calls send_expo_push().

CREATE OR REPLACE FUNCTION notify_group_on_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_other_ids   uuid[];
  v_sender_name text;
BEGIN
  -- Collect all group members except the sender
  SELECT array_agg(user_id)
  INTO v_other_ids
  FROM find_group_members
  WHERE group_id = NEW.group_id
    AND user_id <> NEW.user_id;

  -- Nobody else in the group → skip
  IF v_other_ids IS NULL OR array_length(v_other_ids, 1) IS NULL THEN
    RETURN NEW;
  END IF;

  -- Sender's display name
  SELECT first_name INTO v_sender_name
  FROM profiles
  WHERE id = NEW.user_id;
  v_sender_name := coalesce(v_sender_name, 'Someone');

  PERFORM send_expo_push(
    v_other_ids,
    'New comment in your group',
    v_sender_name || ' left a comment in your group discussion!',
    jsonb_build_object('type', 'group_chat_reply', 'group_id', NEW.group_id)
  );

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_group_on_message
  AFTER INSERT ON group_messages
  FOR EACH ROW
  EXECUTE FUNCTION notify_group_on_message();
