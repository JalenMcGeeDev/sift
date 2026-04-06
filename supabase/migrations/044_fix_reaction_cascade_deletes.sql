-- Fix FK constraints on reaction tables: add ON DELETE CASCADE
-- These were added in 041 without cascade, which blocks profile deletion.

-- chat_message_reactions.user_id
ALTER TABLE chat_message_reactions DROP CONSTRAINT IF EXISTS chat_message_reactions_user_id_fkey;
ALTER TABLE chat_message_reactions ADD CONSTRAINT chat_message_reactions_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- friend_chat_message_reactions.user_id
ALTER TABLE friend_chat_message_reactions DROP CONSTRAINT IF EXISTS friend_chat_message_reactions_user_id_fkey;
ALTER TABLE friend_chat_message_reactions ADD CONSTRAINT friend_chat_message_reactions_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
