-- Fix deliver_first_find: diversify by source_name so users don't get
-- multiple finds from the same publication (e.g. 2x MIT Technology Review).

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
  v_used_sources text[] := '{}';
begin
  -- Get the user's interests
  select interests into v_user_interests
  from profiles
  where id = v_user_id;

  if v_user_interests is null or array_length(v_user_interests, 1) is null then
    return;
  end if;

  -- First pass: interest-matched, one per content type, distinct sources
  for v_rec in
    select distinct on (f.content_type) f.id, f.source_name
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
    -- Skip if we already used this source
    if v_rec.source_name = any(v_used_sources) then
      continue;
    end if;

    insert into friend_find_deliveries (user_id, find_id, delivered_at)
    values (v_user_id, v_rec.id, now())
    on conflict do nothing;
    v_delivered := v_delivered + 1;
    v_used_sources := array_append(v_used_sources, v_rec.source_name);
    exit when v_delivered >= 3;
  end loop;

  -- Second pass: fill remaining slots with any verified finds, distinct sources
  if v_delivered < 3 then
    for v_rec in
      select f.id, f.source_name
      from finds f
      where f.webview_verified = true
        and not exists (
          select 1 from friend_find_deliveries ffd
          where ffd.user_id = v_user_id and ffd.find_id = f.id
        )
      order by f.created_at desc
    loop
      if v_rec.source_name = any(v_used_sources) then
        continue;
      end if;

      insert into friend_find_deliveries (user_id, find_id, delivered_at)
      values (v_user_id, v_rec.id, now())
      on conflict do nothing;
      v_delivered := v_delivered + 1;
      v_used_sources := array_append(v_used_sources, v_rec.source_name);
      exit when v_delivered >= 3;
    end loop;
  end if;

  -- Third pass: if still short, allow duplicate sources as last resort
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
