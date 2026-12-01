PRAGMA user_version = 1;
CREATE TABLE viewers (token_hash TEXT PRIMARY KEY);
CREATE TABLE votes (
    series_id TEXT NOT NULL,
    episode_id TEXT NOT NULL,
    viewer TEXT NOT NULL REFERENCES viewers(token_hash),
    score REAL NOT NULL CHECK(score >= 0.5 AND score <= 5 AND score * 2 = CAST(score * 2 AS INTEGER)),
    PRIMARY KEY (series_id, episode_id, viewer)
);
