-- Migration 055: Adjust delivery cadence
--
-- Changes:
--   1. Personal stream: 1 find/day (edge function already enforces this).
--      Lower deliver_bonus_find() threshold from >= 4 to >= 2 so users
--      get at most 1 daily + 1 bonus = 2.  First-onboarding (3 finds)
--      is exempt because those are delivered before any daily run.
--   2. Group stream: every-other-day logic is handled in the deliver-finds
--      edge function (no SQL change needed for scheduling).

-- ── Lower bonus find threshold ──────────────────────────────

CREATE OR REPLACE FUNCTION deliver_bonus_find()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id  uuid := auth.uid();
  v_today    timestamptz;
  v_count    int;
  v_find_id  uuid;
  v_interests text[];
BEGIN
  v_today := (current_date AT TIME ZONE 'America/New_York');

  SELECT count(*) INTO v_count
  FROM personal_find_deliveries
  WHERE user_id = v_user_id
    AND delivered_at >= v_today;

  IF v_count >= 2 THEN
    RAISE EXCEPTION 'Bonus find already claimed today';
  END IF;

  SELECT interests INTO v_interests
  FROM profiles
  WHERE id = v_user_id;

  SELECT f.id INTO v_find_id
  FROM finds f
  WHERE f.webview_verified = true
    AND NOT EXISTS (
      SELECT 1 FROM personal_find_deliveries pfd
      WHERE pfd.user_id = v_user_id AND pfd.find_id = f.id
    )
    AND EXISTS (
      SELECT 1
      FROM unnest(v_interests) AS ui(interest)
      JOIN interests i ON i.id = ui.interest
      WHERE f.category::text = i.category::text
    )
  ORDER BY random()
  LIMIT 1;

  IF v_find_id IS NULL THEN
    SELECT f.id INTO v_find_id
    FROM finds f
    WHERE f.webview_verified = true
      AND NOT EXISTS (
        SELECT 1 FROM personal_find_deliveries pfd
        WHERE pfd.user_id = v_user_id AND pfd.find_id = f.id
      )
    ORDER BY random()
    LIMIT 1;
  END IF;

  IF v_find_id IS NULL THEN
    RAISE EXCEPTION 'No bonus finds available';
  END IF;

  INSERT INTO personal_find_deliveries (user_id, find_id, delivered_at)
  VALUES (v_user_id, v_find_id, now());

  RETURN v_find_id;
END;
$$;
