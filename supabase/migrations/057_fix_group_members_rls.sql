-- Fix infinite recursion in find_group_members RLS policy.
-- The old policy self-references find_group_members inside its own SELECT check,
-- causing "infinite recursion detected in policy" errors.
-- Fix: use a SECURITY DEFINER helper that bypasses RLS to check membership.

-- 1. Create a helper function that checks membership without triggering RLS
CREATE OR REPLACE FUNCTION is_find_group_member(p_group_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM find_group_members
    WHERE group_id = p_group_id AND user_id = p_user_id
  );
$$;

-- 2. Drop the broken policy and recreate with the helper
DROP POLICY IF EXISTS "Members can read group membership" ON find_group_members;

CREATE POLICY "Members can read group membership"
  ON find_group_members FOR SELECT
  USING (is_find_group_member(group_id, auth.uid()));
