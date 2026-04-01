-- Enable Supabase Realtime on chat message tables so clients
-- receive INSERT / UPDATE events via postgres_changes channels
-- instead of polling every 10 seconds.

alter publication supabase_realtime add table chat_messages;
alter publication supabase_realtime add table friend_chat_messages;
