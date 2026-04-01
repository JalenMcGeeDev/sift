-- Fix deliver_first_find: deliver up to 3 finds, preferring different content
-- types but falling back to whatever is available when types are limited.

create or replace function deliver_first_find()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_user_interests text[];
  v_rec record;
  v_delivered int := 0;
begin
  -- Get the user's interests
  select interests into v_user_interests
  from profiles
  where id = v_user_id;

  if v_user_interests is null or array_length(v_user_interests, 1) is null then
    return;
  end if;

  -- Deliver up to 3 finds, preferring different content types.
  -- First pass: interest-matched, one per content type
  for v_rec in
    select distinct on (f.content_type) f.id
    from finds f
    where f.webview_verified = true
      and exists (
        select 1 from unnest(v_user_interests) as ui(interest)
        where f.category::text = split_part(ui.interest, '-', 1)
      )
      and not exists (
        select 1 from friend_find_deliveries ffd
        where ffd.user_id = v_user_id and ffd.find_id = f.id
      )
    order by f.content_type, f.created_at desc
  loop
    insert into friend_find_deliveries (user_id, find_id, delivered_at)
    values (v_user_id, v_rec.id, now())
    on conflict do nothing;
    v_delivered := v_delivered + 1;
    exit when v_delivered >= 3;
  end loop;

  -- Second pass: fill remaining slots with any verified finds not yet delivered
  if v_delivered < 3 then
    for v_rec in
      select f.id
      from finds f
      where f.webview_verified = true
        and not exists (
          select 1 from friend_find_deliveries ffd
          where ffd.user_id = v_user_id and ffd.find_id = f.id
        )
      order by f.created_at desc
      limit (3 - v_delivered)
    loop
      insert into friend_find_deliveries (user_id, find_id, delivered_at)
      values (v_user_id, v_rec.id, now())
      on conflict do nothing;
      v_delivered := v_delivered + 1;
    end loop;
  end if;
end;
$$;
