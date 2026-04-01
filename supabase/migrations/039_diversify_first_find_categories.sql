-- Diversify first finds by category AND content type so new users see a mix
-- of topics (science, history, tech …) and formats (article, video, podcast).
-- Previous version only diversified by content_type + source_name, so a user
-- could get 3 science finds if that category dominated recent content.
--
-- Progressive relaxation strategy (4 passes):
--   1. Interest-matched, distinct category + content_type + source
--   2. Interest-matched, relax content_type, still distinct category + source
--   3. Any verified finds (no interest filter), distinct category + source
--   4. Any verified finds, no diversity constraints — just fill remaining slots

create or replace function deliver_first_find()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id          uuid   := auth.uid();
  v_user_interests   text[];
  v_rec              record;
  v_delivered        int    := 0;
  v_used_categories  text[] := '{}';
  v_used_types       text[] := '{}';
  v_used_sources     text[] := '{}';
begin
  -- Get the user's interests
  select interests into v_user_interests
  from profiles
  where id = v_user_id;

  if v_user_interests is null or array_length(v_user_interests, 1) is null then
    return;
  end if;

  --------------------------------------------------------------------------
  -- Pass 1: interest-matched, distinct category + content_type + source
  --------------------------------------------------------------------------
  for v_rec in
    select f.id, f.category::text as category, f.content_type::text as ctype, f.source_name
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
    order by f.created_at desc
  loop
    if v_rec.category   = any(v_used_categories) then continue; end if;
    if v_rec.ctype      = any(v_used_types)      then continue; end if;
    if v_rec.source_name = any(v_used_sources)    then continue; end if;

    insert into friend_find_deliveries (user_id, find_id, delivered_at)
    values (v_user_id, v_rec.id, now())
    on conflict do nothing;

    v_delivered       := v_delivered + 1;
    v_used_categories := array_append(v_used_categories, v_rec.category);
    v_used_types      := array_append(v_used_types, v_rec.ctype);
    v_used_sources    := array_append(v_used_sources, v_rec.source_name);
    exit when v_delivered >= 3;
  end loop;

  --------------------------------------------------------------------------
  -- Pass 2: interest-matched, relax content_type, distinct category + source
  --------------------------------------------------------------------------
  if v_delivered < 3 then
    for v_rec in
      select f.id, f.category::text as category, f.source_name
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
      order by f.created_at desc
    loop
      if v_rec.category    = any(v_used_categories) then continue; end if;
      if v_rec.source_name = any(v_used_sources)    then continue; end if;

      insert into friend_find_deliveries (user_id, find_id, delivered_at)
      values (v_user_id, v_rec.id, now())
      on conflict do nothing;

      v_delivered       := v_delivered + 1;
      v_used_categories := array_append(v_used_categories, v_rec.category);
      v_used_sources    := array_append(v_used_sources, v_rec.source_name);
      exit when v_delivered >= 3;
    end loop;
  end if;

  --------------------------------------------------------------------------
  -- Pass 3: any verified finds (no interest filter), distinct category + source
  --------------------------------------------------------------------------
  if v_delivered < 3 then
    for v_rec in
      select f.id, f.category::text as category, f.source_name
      from finds f
      where f.webview_verified = true
        and not exists (
          select 1 from friend_find_deliveries ffd
          where ffd.user_id = v_user_id and ffd.find_id = f.id
        )
      order by f.created_at desc
    loop
      if v_rec.category    = any(v_used_categories) then continue; end if;
      if v_rec.source_name = any(v_used_sources)    then continue; end if;

      insert into friend_find_deliveries (user_id, find_id, delivered_at)
      values (v_user_id, v_rec.id, now())
      on conflict do nothing;

      v_delivered       := v_delivered + 1;
      v_used_categories := array_append(v_used_categories, v_rec.category);
      v_used_sources    := array_append(v_used_sources, v_rec.source_name);
      exit when v_delivered >= 3;
    end loop;
  end if;

  --------------------------------------------------------------------------
  -- Pass 4: any verified finds, no diversity constraints — just fill slots
  --------------------------------------------------------------------------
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
