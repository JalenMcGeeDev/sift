-- Fix infinite recursion in friend_group_members / friend_groups RLS policies.
-- The SELECT policies on these two tables reference each other, causing a cycle.
-- Solution: use a security definer function to bypass RLS when resolving membership.

-- Helper function: returns group IDs the current user belongs to.
-- Security definer = bypasses RLS on friend_group_members, breaking the cycle.
create or replace function auth_user_friend_group_ids()
returns setof uuid
language sql
security definer
stable
as $$
  select group_id from friend_group_members where user_id = auth.uid();
$$;

-- 1. friend_groups SELECT — no longer queries friend_group_members directly
drop policy if exists "Members can read their friend groups" on friend_groups;
create policy "Members can read their friend groups"
  on friend_groups for select using (
    creator_id = auth.uid()
    or id in (select auth_user_friend_group_ids())
  );

-- 2. friend_group_members SELECT — no longer queries friend_groups
drop policy if exists "Members can read friend group membership" on friend_group_members;
create policy "Members can read friend group membership"
  on friend_group_members for select using (
    group_id in (select auth_user_friend_group_ids())
  );

-- 3. friend_group_members INSERT — simplified, no cross-table reference needed
drop policy if exists "Creator can add friend group members" on friend_group_members;
create policy "Creator can add friend group members"
  on friend_group_members for insert with check (
    -- You're adding yourself
    auth.uid() = friend_group_members.user_id
    -- Or you're the group creator
    or exists (
      select 1 from friend_groups
      where friend_groups.id = friend_group_members.group_id
        and friend_groups.creator_id = auth.uid()
    )
  );

-- 4. Fix friend_chat_messages policies to use the security definer function
--    instead of querying friend_group_members directly (avoids RLS chain)
drop policy if exists "Friend group members can read messages" on friend_chat_messages;
create policy "Friend group members can read messages"
  on friend_chat_messages for select using (
    group_id in (select auth_user_friend_group_ids())
  );

drop policy if exists "Friend group members can insert messages" on friend_chat_messages;
create policy "Friend group members can insert messages"
  on friend_chat_messages for insert with check (
    auth.uid() = user_id
    and group_id in (select auth_user_friend_group_ids())
  );
