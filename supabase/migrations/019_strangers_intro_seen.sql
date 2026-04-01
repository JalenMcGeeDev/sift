-- Track whether a user has seen the strangers simulation intro.
-- Default false so all existing users see it on next visit.
alter table profiles
  add column if not exists strangers_intro_seen boolean not null default false;
