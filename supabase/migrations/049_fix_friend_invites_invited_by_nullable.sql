-- Fix account deletion crash: friend_invites.invited_by has ON DELETE SET NULL
-- on its FK but also a NOT NULL constraint, causing a conflict when the inviter
-- deletes their account. Drop the NOT NULL constraint so SET NULL can succeed.

ALTER TABLE friend_invites ALTER COLUMN invited_by DROP NOT NULL;
