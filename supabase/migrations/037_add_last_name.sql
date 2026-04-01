-- Add last_name column to profiles
alter table profiles add column last_name text not null default '';
