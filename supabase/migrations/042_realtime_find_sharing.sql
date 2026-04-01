-- Enable Supabase Realtime on friend_group_members so the app can
-- detect when someone shares a find in real time (via INSERT).
alter publication supabase_realtime add table friend_group_members;
