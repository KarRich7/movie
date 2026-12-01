PRAGMA user_version = 1;
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tier_lists (
    id TEXT PRIMARY KEY,
    user_id INTEGER,
    author TEXT NOT NULL,
    editorial INTEGER NOT NULL DEFAULT 0 CHECK(editorial IN (0,1)),
    status TEXT NOT NULL CHECK(status IN ('draft','published')),
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    topic TEXT NOT NULL,
    subject TEXT NOT NULL,
    description TEXT NOT NULL,
    board_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    published_at TEXT,
    revision INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS tier_likes (
    list_id TEXT NOT NULL REFERENCES tier_lists(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    PRIMARY KEY(list_id,user_id)
);
CREATE INDEX IF NOT EXISTS tier_feed ON tier_lists(status, published_at DESC);
CREATE INDEX IF NOT EXISTS tier_author ON tier_lists(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires_at);
