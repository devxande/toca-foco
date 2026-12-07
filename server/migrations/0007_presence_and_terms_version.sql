CREATE TABLE IF NOT EXISTS room_presence (
  user_id TEXT NOT NULL,
  room_code TEXT NOT NULL,
  connected_at TEXT NOT NULL,
  PRIMARY KEY (user_id, room_code)
);
CREATE INDEX IF NOT EXISTS idx_room_presence_room ON room_presence (room_code);

ALTER TABLE users ADD COLUMN terms_version TEXT;
UPDATE users SET terms_version = '2026-12' WHERE terms_accepted_at IS NOT NULL AND terms_version IS NULL;
