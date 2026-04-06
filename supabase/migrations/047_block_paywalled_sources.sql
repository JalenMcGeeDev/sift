-- 047: Block paywalled sources
--
-- 1. Disable content sources behind known paywalls (they get fetched then
--    rejected every curation cycle, wasting HTTP + OpenAI calls).
-- 2. Remove any finds / candidates from blocked domains that slipped through.

-- ── Disable paywalled content sources ────────────────────────

UPDATE content_sources SET enabled = false
WHERE feed_url ILIKE '%hbr.org%'
   OR feed_url ILIKE '%technologyreview.com%';

-- ── Purge existing finds from blocked domains ────────────────
-- Several FKs on finds(id) lack ON DELETE CASCADE, so we must
-- delete from child tables first.

-- Collect blocked find IDs into a temp table for efficient joins
CREATE TEMP TABLE _blocked_finds AS
  SELECT id FROM finds
  WHERE url ILIKE '%technologyreview.com%'
     OR url ILIKE '%nytimes.com%'
     OR url ILIKE '%wsj.com%'
     OR url ILIKE '%ft.com%'
     OR url ILIKE '%economist.com%'
     OR url ILIKE '%theathletic.com%'
     OR url ILIKE '%bloomberg.com%'
     OR url ILIKE '%washingtonpost.com%'
     OR url ILIKE '%newyorker.com%'
     OR url ILIKE '%wired.com%'
     OR url ILIKE '%theatlantic.com%'
     OR url ILIKE '%hbr.org%'
     OR url ILIKE '%foreignpolicy.com%'
     OR url ILIKE '%barrons.com%'
     OR url ILIKE '%thetimes.co.uk%'
     OR url ILIKE '%telegraph.co.uk%';

-- Child tables without ON DELETE CASCADE
DELETE FROM friend_find_deliveries WHERE find_id IN (SELECT id FROM _blocked_finds);
DELETE FROM daily_find_deliveries  WHERE find_id IN (SELECT id FROM _blocked_finds);

-- groups → group_members (cascade), chat_messages (cascade), but groups.find_id has no cascade
-- connections.session_group_id also references groups(id) without cascade
DELETE FROM connections WHERE session_group_id IN (
  SELECT id FROM groups WHERE find_id IN (SELECT id FROM _blocked_finds)
);
DELETE FROM group_members WHERE group_id IN (
  SELECT id FROM groups WHERE find_id IN (SELECT id FROM _blocked_finds)
);
DELETE FROM groups WHERE find_id IN (SELECT id FROM _blocked_finds);

-- friend_groups → friend_group_members (cascade), but friend_groups.find_id has no cascade
DELETE FROM friend_group_members WHERE group_id IN (
  SELECT id FROM friend_groups WHERE find_id IN (SELECT id FROM _blocked_finds)
);
DELETE FROM friend_groups WHERE find_id IN (SELECT id FROM _blocked_finds);

-- These have ON DELETE CASCADE but delete explicitly to be safe
DELETE FROM find_ratings WHERE find_id IN (SELECT id FROM _blocked_finds);
DELETE FROM find_reads  WHERE find_id IN (SELECT id FROM _blocked_finds);

-- Now safe to delete the finds themselves
DELETE FROM finds WHERE id IN (SELECT id FROM _blocked_finds);

DROP TABLE _blocked_finds;

-- Also purge from the candidates staging table (no child FKs)
DELETE FROM find_candidates
WHERE url ILIKE '%technologyreview.com%'
   OR url ILIKE '%nytimes.com%'
   OR url ILIKE '%wsj.com%'
   OR url ILIKE '%ft.com%'
   OR url ILIKE '%economist.com%'
   OR url ILIKE '%theathletic.com%'
   OR url ILIKE '%bloomberg.com%'
   OR url ILIKE '%washingtonpost.com%'
   OR url ILIKE '%newyorker.com%'
   OR url ILIKE '%wired.com%'
   OR url ILIKE '%theatlantic.com%'
   OR url ILIKE '%hbr.org%'
   OR url ILIKE '%foreignpolicy.com%'
   OR url ILIKE '%barrons.com%'
   OR url ILIKE '%thetimes.co.uk%'
   OR url ILIKE '%telegraph.co.uk%';
