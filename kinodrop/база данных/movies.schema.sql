PRAGMA user_version = 1;

CREATE TABLE IF NOT EXISTS movies (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    title_key TEXT NOT NULL,
    original_title TEXT NOT NULL DEFAULT '',
    year INTEGER,
    description TEXT NOT NULL DEFAULT '',
    duration_minutes INTEGER,
    age_rating TEXT NOT NULL DEFAULT '',
    director TEXT NOT NULL DEFAULT '',
    director_key TEXT NOT NULL DEFAULT '',
    director_id TEXT NOT NULL DEFAULT '',
    rating_kp REAL CHECK (rating_kp BETWEEN 0 AND 10),
    rating_site REAL CHECK (rating_site BETWEEN 0 AND 10),
    poster TEXT NOT NULL DEFAULT '',
    search_text TEXT NOT NULL,
    data_json TEXT NOT NULL,
    source_path TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS movies_title_idx ON movies(title_key);
CREATE INDEX IF NOT EXISTS movies_year_idx ON movies(year);
CREATE INDEX IF NOT EXISTS movies_rating_idx ON movies(rating_kp);
CREATE INDEX IF NOT EXISTS movies_director_idx ON movies(director_key);

CREATE TABLE IF NOT EXISTS genres (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS movie_genres (
    movie_id TEXT NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
    genre_id INTEGER NOT NULL REFERENCES genres(id),
    PRIMARY KEY (movie_id, genre_id)
);
CREATE INDEX IF NOT EXISTS movie_genres_filter_idx ON movie_genres(genre_id, movie_id);

CREATE TABLE IF NOT EXISTS countries (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS movie_countries (
    movie_id TEXT NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
    country_id INTEGER NOT NULL REFERENCES countries(id),
    PRIMARY KEY (movie_id, country_id)
);
CREATE INDEX IF NOT EXISTS movie_countries_filter_idx ON movie_countries(country_id, movie_id);

CREATE TABLE IF NOT EXISTS topics (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS movie_topics (
    movie_id TEXT NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
    topic_id INTEGER NOT NULL REFERENCES topics(id),
    PRIMARY KEY (movie_id, topic_id)
);
CREATE INDEX IF NOT EXISTS movie_topics_filter_idx ON movie_topics(topic_id, movie_id);

CREATE TABLE IF NOT EXISTS actors (
    id INTEGER PRIMARY KEY,
    identity_key TEXT NOT NULL UNIQUE,
    kinopoisk_id TEXT NOT NULL DEFAULT '',
    name TEXT NOT NULL,
    name_key TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS actors_name_idx ON actors(name_key);
CREATE TABLE IF NOT EXISTS movie_actors (
    movie_id TEXT NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
    actor_id INTEGER NOT NULL REFERENCES actors(id),
    position INTEGER NOT NULL,
    PRIMARY KEY (movie_id, actor_id)
);
CREATE INDEX IF NOT EXISTS movie_actors_filter_idx ON movie_actors(actor_id, movie_id);
