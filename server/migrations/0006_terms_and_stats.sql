ALTER TABLE users ADD COLUMN terms_accepted_at TEXT;
ALTER TABLE study_rooms ADD COLUMN last_active_at TEXT;
UPDATE study_rooms SET last_active_at = created_at WHERE last_active_at IS NULL;

CREATE TABLE IF NOT EXISTS community_stats_cache (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  members INTEGER NOT NULL DEFAULT 0,
  total_focus_minutes INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
