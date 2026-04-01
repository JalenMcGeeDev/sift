-- Fix trigger ownership so it can insert through RLS
-- The repeated CREATE OR REPLACE changed the function owner to a role
-- that doesn't have BYPASSRLS. Re-owning to postgres fixes this.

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

alter function handle_new_user() owner to postgres;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();
