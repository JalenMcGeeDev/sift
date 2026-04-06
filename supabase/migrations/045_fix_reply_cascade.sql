-- Fix self-referencing reply_to_id FKs: add ON DELETE SET NULL
-- These block message deletion when other messages reply to a deleted user's messages.

-- chat_messages.reply_to_id
ALTER TABLE chat_messages DROP CONSTRAINT IF EXISTS chat_messages_reply_to_id_fkey;
ALTER TABLE chat_messages ADD CONSTRAINT chat_messages_reply_to_id_fkey
  FOREIGN KEY (reply_to_id) REFERENCES chat_messages(id) ON DELETE SET NULL;

-- friend_chat_messages.reply_to_id
ALTER TABLE friend_chat_messages DROP CONSTRAINT IF EXISTS friend_chat_messages_reply_to_id_fkey;
ALTER TABLE friend_chat_messages ADD CONSTRAINT friend_chat_messages_reply_to_id_fkey
  FOREIGN KEY (reply_to_id) REFERENCES friend_chat_messages(id) ON DELETE SET NULL;
