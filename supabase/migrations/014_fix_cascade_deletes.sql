-- Fix FK constraints on profiles: add ON DELETE CASCADE where missing
-- This allows profile deletion without violating foreign key constraints.

-- chat_messages.user_id
ALTER TABLE chat_messages DROP CONSTRAINT IF EXISTS chat_messages_user_id_fkey;
ALTER TABLE chat_messages ADD CONSTRAINT chat_messages_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- message_votes.voter_id
ALTER TABLE message_votes DROP CONSTRAINT IF EXISTS message_votes_voter_id_fkey;
ALTER TABLE message_votes ADD CONSTRAINT message_votes_voter_id_fkey
  FOREIGN KEY (voter_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- post_session_votes.voter_id
ALTER TABLE post_session_votes DROP CONSTRAINT IF EXISTS post_session_votes_voter_id_fkey;
ALTER TABLE post_session_votes ADD CONSTRAINT post_session_votes_voter_id_fkey
  FOREIGN KEY (voter_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- post_session_votes.target_id
ALTER TABLE post_session_votes DROP CONSTRAINT IF EXISTS post_session_votes_target_id_fkey;
ALTER TABLE post_session_votes ADD CONSTRAINT post_session_votes_target_id_fkey
  FOREIGN KEY (target_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- invites.invited_by
ALTER TABLE invites DROP CONSTRAINT IF EXISTS invites_invited_by_fkey;
ALTER TABLE invites ADD CONSTRAINT invites_invited_by_fkey
  FOREIGN KEY (invited_by) REFERENCES profiles(id) ON DELETE SET NULL;

-- invites.used_by
ALTER TABLE invites DROP CONSTRAINT IF EXISTS invites_used_by_fkey;
ALTER TABLE invites ADD CONSTRAINT invites_used_by_fkey
  FOREIGN KEY (used_by) REFERENCES profiles(id) ON DELETE SET NULL;

-- friend_groups.creator_id
ALTER TABLE friend_groups DROP CONSTRAINT IF EXISTS friend_groups_creator_id_fkey;
ALTER TABLE friend_groups ADD CONSTRAINT friend_groups_creator_id_fkey
  FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- friend_chat_messages.user_id
ALTER TABLE friend_chat_messages DROP CONSTRAINT IF EXISTS friend_chat_messages_user_id_fkey;
ALTER TABLE friend_chat_messages ADD CONSTRAINT friend_chat_messages_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- friend_message_votes.voter_id
ALTER TABLE friend_message_votes DROP CONSTRAINT IF EXISTS friend_message_votes_voter_id_fkey;
ALTER TABLE friend_message_votes ADD CONSTRAINT friend_message_votes_voter_id_fkey
  FOREIGN KEY (voter_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- friend_invites.invited_by
ALTER TABLE friend_invites DROP CONSTRAINT IF EXISTS friend_invites_invited_by_fkey;
ALTER TABLE friend_invites ADD CONSTRAINT friend_invites_invited_by_fkey
  FOREIGN KEY (invited_by) REFERENCES profiles(id) ON DELETE SET NULL;

-- friend_invites.used_by
ALTER TABLE friend_invites DROP CONSTRAINT IF EXISTS friend_invites_used_by_fkey;
ALTER TABLE friend_invites ADD CONSTRAINT friend_invites_used_by_fkey
  FOREIGN KEY (used_by) REFERENCES profiles(id) ON DELETE SET NULL;

-- friend_group_members.invited_by
ALTER TABLE friend_group_members DROP CONSTRAINT IF EXISTS friend_group_members_invited_by_fkey;
ALTER TABLE friend_group_members ADD CONSTRAINT friend_group_members_invited_by_fkey
  FOREIGN KEY (invited_by) REFERENCES profiles(id) ON DELETE SET NULL;
