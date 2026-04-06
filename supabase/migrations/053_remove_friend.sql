-- ============================================================
-- Migration 053: remove_friend RPC
-- Deletes both sides of an accepted (or pending) friendship atomically.
-- ============================================================

create or replace function remove_friend(p_friend_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if v_user_id = p_friend_id then
    return jsonb_build_object('error', 'cannot_remove_self');
  end if;

  -- Delete both directions of the friendship
  delete from friendships
  where (user_id = v_user_id and friend_id = p_friend_id)
     or (user_id = p_friend_id and friend_id = v_user_id);

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function remove_friend(uuid) to authenticated;
