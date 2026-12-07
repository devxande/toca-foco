-- Phase 4C: Online presence tracking + Study Rooms linked to Host

ALTER TABLE users ADD COLUMN last_seen_at TEXT;
ALTER TABLE users ADD COLUMN is_focusing INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS study_rooms (
  code TEXT PRIMARY KEY,
  host_user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (host_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_study_rooms_host ON study_rooms(host_user_id);
