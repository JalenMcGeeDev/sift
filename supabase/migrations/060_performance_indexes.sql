-- Performance indexes to speed up common query patterns
-- These address full table scans on frequently queried columns

-- find_reads: useReadFinds() queries by user_id, now bounded with ORDER BY read_at
CREATE INDEX IF NOT EXISTS idx_find_reads_user_date
  ON find_reads (user_id, read_at DESC);

-- find_ratings: useUserRatings() queries by user_id, now bounded with ORDER BY created_at
CREATE INDEX IF NOT EXISTS idx_find_ratings_user
  ON find_ratings (user_id, created_at DESC);

-- personal_group_members: batch member lookups by group_id (N+1 fix uses .in('group_id', ...))
CREATE INDEX IF NOT EXISTS idx_personal_group_members_group
  ON personal_group_members (group_id);

-- personal_group_members: membership lookups by user_id
CREATE INDEX IF NOT EXISTS idx_personal_group_members_user
  ON personal_group_members (user_id);

-- find_groups: group-by-find lookups in useTodayGroup
CREATE INDEX IF NOT EXISTS idx_find_groups_find
  ON find_groups (find_id);

-- find_groups: open group queries (is_closed = false, recent)
CREATE INDEX IF NOT EXISTS idx_find_groups_open
  ON find_groups (is_closed, created_at DESC);

-- content_sources: curation polling (enabled sources not recently polled)
CREATE INDEX IF NOT EXISTS idx_content_sources_enabled
  ON content_sources (enabled, last_polled DESC);

-- find_candidates: URL deduplication during curation
CREATE INDEX IF NOT EXISTS idx_find_candidates_url
  ON find_candidates (url);

-- profiles: deliver-finds queries for eligible users
CREATE INDEX IF NOT EXISTS idx_profiles_eligible
  ON profiles (onboarding_completed, is_access_gated);
