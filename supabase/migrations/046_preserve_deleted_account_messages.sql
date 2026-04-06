-- Preserve messages from deleted accounts instead of deleting them.
-- Make user_id nullable on message tables and change FK to ON DELETE SET NULL.

-- chat_messages.user_id: nullable + SET NULL
ALTER TABLE chat_messages ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE chat_messages DROP CONSTRAINT IF EXISTS chat_messages_user_id_fkey;
ALTER TABLE chat_messages ADD CONSTRAINT chat_messages_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE SET NULL;

-- friend_chat_messages.user_id: nullable + SET NULL
ALTER TABLE friend_chat_messages ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE friend_chat_messages DROP CONSTRAINT IF EXISTS friend_chat_messages_user_id_fkey;
ALTER TABLE friend_chat_messages ADD CONSTRAINT friend_chat_messages_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE SET NULL;

-- Reactions and votes on those messages should still be cleaned up via CASCADE,
-- but if the user_id on the reaction/vote row becomes NULL we can't attribute them.
-- Keep ON DELETE CASCADE for reaction/vote user_id FKs (set in 044).
