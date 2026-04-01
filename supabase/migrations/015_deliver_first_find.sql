-- deliver_first_find: delivers the most recent published find to the calling
-- user for both stranger and friend feeds.
-- Called from the client after onboarding completes.

create or replace function deliver_first_find()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_latest_find_id uuid;
begin
  -- Find the most recently created published find
  select id into v_latest_find_id
  from finds
  order by created_at desc
  limit 1;

  if v_latest_find_id is null then
    return; -- no finds exist yet
  end if;

  -- Deliver to friend feed (if not already delivered today)
  insert into friend_find_deliveries (user_id, find_id, delivered_at)
  values (v_user_id, v_latest_find_id, now())
  on conflict do nothing;

  -- Deliver to stranger feed (if not already delivered today)
  insert into daily_find_deliveries (user_id, find_id, delivered_at, chat_closes_at)
  values (v_user_id, v_latest_find_id, now(), now() + interval '48 hours')
  on conflict do nothing;
end;
$$;
