-- Fix handle_new_user trigger for phone auth
-- 1. Use nullif to convert empty phone strings to NULL
-- 2. Handle conflict if profile already exists  
-- 3. Set owner to postgres (has BYPASSRLS) so insert works through RLS

-- Drop existing trigger first
drop trigger if exists on_auth_user_created on auth.users;

create or replace function handle_new_user()
returns trigger as $$
begin
  insert into profiles (id, first_name, phone_number)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'first_name', 'User'),
    nullif(new.phone, '')
  )
  on conflict (id) do update set
    phone_number = coalesce(nullif(excluded.phone_number, ''), profiles.phone_number);
  return new;
end;
$$ language plpgsql security definer;

-- Ensure the function is owned by postgres which has BYPASSRLS
alter function handle_new_user() owner to postgres;

-- Recreate trigger
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();
