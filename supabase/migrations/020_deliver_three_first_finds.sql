-- Update deliver_first_find to deliver 3 finds of different content types
-- (article, video, podcast) so new users see variety on their friends page.

create or replace function deliver_first_find()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_user_interests text[];
  v_find_id uuid;
  v_type text;
begin
  -- Get the user's interests
  select interests into v_user_interests
  from profiles
  where id = v_user_id;

  if v_user_interests is null or array_length(v_user_interests, 1) is null then
    return; -- no interests selected
  end if;

  -- Deliver one find per content type: article, video, podcast
  foreach v_type in array array['article', 'video', 'podcast']
  loop
    v_find_id := null;

    -- Try to find a matching find for this content type + user interests
    select f.id into v_find_id
    from finds f
    where f.webview_verified = true
      and f.content_type::text = v_type
      and exists (
        select 1 from unnest(v_user_interests) as ui(interest)
        where f.category::text = split_part(ui.interest, '-', 1)
      )
      and not exists (
        select 1 from friend_find_deliveries ffd
        where ffd.user_id = v_user_id and ffd.find_id = f.id
      )
    order by f.created_at desc
    limit 1;

    -- Fallback: any verified find of this content type
    if v_find_id is null then
      select f.id into v_find_id
      from finds f
      where f.webview_verified = true
        and f.content_type::text = v_type
        and not exists (
          select 1 from friend_find_deliveries ffd
          where ffd.user_id = v_user_id and ffd.find_id = f.id
        )
      order by f.created_at desc
      limit 1;
    end if;

    -- Insert if we found one (skip this type if no finds available)
    if v_find_id is not null then
      insert into friend_find_deliveries (user_id, find_id, delivered_at)
      values (v_user_id, v_find_id, now())
      on conflict do nothing;
    end if;
  end loop;
end;
$$;
