-- Remove the handle_new_user trigger entirely.
-- Profile creation is handled by the app during onboarding (upsert).
-- The trigger was failing due to RLS/ownership issues after repeated replacements.
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists handle_new_user();
