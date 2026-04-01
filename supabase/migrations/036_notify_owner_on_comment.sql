-- Notify the find owner when someone comments in their friend group chat.
-- Uses a trigger on friend_chat_messages INSERT that calls send_expo_push().

create or replace function notify_owner_on_friend_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_creator_id  uuid;
  v_sender_name text;
begin
  -- Look up the group creator
  select creator_id into v_creator_id
  from friend_groups
  where id = NEW.group_id;

  -- Only notify if the sender is NOT the creator
  if v_creator_id is null or v_creator_id = NEW.user_id then
    return NEW;
  end if;

  -- Get sender's display name
  select first_name into v_sender_name
  from profiles
  where id = NEW.user_id;
  v_sender_name := coalesce(v_sender_name, 'Someone');

  perform send_expo_push(
    array[v_creator_id],
    'New comment on your find',
    v_sender_name || ' replied in your discussion!',
    '{"type":"friend_chat_reply","group_id":"' || NEW.group_id || '"}'::jsonb
  );

  return NEW;
end;
$$;

create trigger trg_notify_owner_on_friend_message
  after insert on friend_chat_messages
  for each row
  execute function notify_owner_on_friend_message();
