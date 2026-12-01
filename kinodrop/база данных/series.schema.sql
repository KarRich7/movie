PRAGMA user_version = 1;
CREATE TABLE IF NOT EXISTS series (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    kinopoisk_id TEXT,
    tvmaze_id INTEGER,
    data_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS series_kp_idx ON series(kinopoisk_id);
CREATE UNIQUE INDEX IF NOT EXISTS series_tvmaze_idx ON series(tvmaze_id);
CREATE TABLE IF NOT EXISTS seasons (
    series_id TEXT NOT NULL REFERENCES series(id) ON DELETE CASCADE,
    number INTEGER NOT NULL,
    data_json TEXT NOT NULL,
    PRIMARY KEY (series_id, number)
);
CREATE TABLE IF NOT EXISTS episodes (
    series_id TEXT NOT NULL,
    season INTEGER NOT NULL,
    id TEXT NOT NULL,
    number INTEGER,
    name TEXT NOT NULL,
    airdate TEXT,
    data_json TEXT NOT NULL,
    PRIMARY KEY (series_id, id),
    FOREIGN KEY (series_id, season) REFERENCES seasons(series_id, number) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS episodes_date_idx ON episodes(airdate);
