"""Series persistence, separate from the film database and manual collections."""
from datetime import datetime, timezone
import json
from pathlib import Path
import re
from urllib.parse import quote, urljoin

from .database import SQLiteDatabase, database_dir_for_output
from .detail_sections import catalog_filters
from .render import PROJECT_DIR, EMPTY_IMAGE, media_url, rating_number, write_atomic

SERIES_ID = re.compile(r'(?:(?:kp|tvmaze|tmdb)_[1-9][0-9]{0,9}|imdb_tt[0-9]{7,10})')


def load_series(output_dir):
    output = Path(output_dir)
    merged = {}
    catalog = output / 'series.json'
    if catalog.is_file():
        for item in json.loads(catalog.read_text(encoding='utf-8-sig')):
            if SERIES_ID.fullmatch(str(item.get('id', ''))):
                merged[item['id']] = item
    for source in sorted(output.glob('series_*.json')):
        item = json.loads(source.read_text(encoding='utf-8-sig'))
        if SERIES_ID.fullmatch(str(item.get('id', ''))):
            merged[item['id']] = item
    from .editorial import apply_series_overrides
    return apply_series_overrides(list(merged.values()), output)


class SeriesDatabase(SQLiteDatabase):
    def __init__(self, output_dir):
        super().__init__(database_dir_for_output(output_dir), 'series')
        with self.connection() as db:
            if 'tmdb_id' not in {row['name'] for row in db.execute('PRAGMA table_info(series)')}:
                db.execute('ALTER TABLE series ADD COLUMN tmdb_id INTEGER')
            db.execute('CREATE UNIQUE INDEX IF NOT EXISTS series_tmdb_idx ON series(tmdb_id)')
            if 'imdb_id' not in {row['name'] for row in db.execute('PRAGMA table_info(series)')}:
                db.execute('ALTER TABLE series ADD COLUMN imdb_id TEXT')
            db.execute('CREATE UNIQUE INDEX IF NOT EXISTS series_imdb_idx ON series(imdb_id)')

    def save(self, items):
        with self.connection() as db:
            for item in items:
                # The same show loaded by KP and TVmaze shares one stable local ID.
                db.execute('''INSERT INTO series (id,title,kinopoisk_id,tvmaze_id,data_json,updated_at,tmdb_id,imdb_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET title=excluded.title,
                    kinopoisk_id=excluded.kinopoisk_id, tvmaze_id=excluded.tvmaze_id,
                    data_json=excluded.data_json, updated_at=excluded.updated_at, tmdb_id=excluded.tmdb_id, imdb_id=excluded.imdb_id''',
                    (item['id'], item['title'], item.get('kinopoisk_id'), item.get('tvmaze_id'),
                     json.dumps(item, ensure_ascii=False), item.get('updated_at') or datetime.now(timezone.utc).isoformat(),item.get('tmdb_id'),item.get('imdb_id')))
                db.execute('DELETE FROM seasons WHERE series_id=?', (item['id'],))
                seasons = {season['number']: season for season in item.get('seasons', [])}
                for episode in item.get('episodes', []):
                    seasons.setdefault(episode['season'], {'number': episode['season']})
                for number, season in seasons.items():
                    db.execute('INSERT INTO seasons VALUES (?, ?, ?)', (item['id'], number, json.dumps(season, ensure_ascii=False)))
                for episode in item.get('episodes', []):
                    db.execute('INSERT INTO episodes VALUES (?, ?, ?, ?, ?, ?, ?)',
                        (item['id'], episode['season'], str(episode['id']), episode.get('number'),
                         episode.get('name') or '', episode.get('airdate') or None, json.dumps(episode, ensure_ascii=False)))


def save_series(items, output_dir):
    output = Path(output_dir)
    output.mkdir(parents=True, exist_ok=True)
    for item in items:
        if not SERIES_ID.fullmatch(item['id']):
            raise ValueError('Некорректный ID сериала')
    SeriesDatabase(output).save(items)
    for item in items:
        write_atomic(output / f"series_{item['id']}.json", json.dumps(item, ensure_ascii=False, indent=2))
    write_atomic(output / 'series.json', json.dumps(items, ensure_ascii=False, indent=2))


def catalog_entries(output_dir):
    output = Path(output_dir)
    prefix = quote(output.resolve().relative_to(PROJECT_DIR).as_posix(), safe='/') + '/'
    entries = []
    for item in load_series(output):
        page = output / f"series_{item['id']}.html"
        if not item.get('title') or not page.is_file():
            continue
        image = item.get('poster') or ''
        entries.append({'id': item['id'], 'kind': 'series', 'title': item['title'],
            'originalTitle': item.get('original_title') or '', 'year': str(item.get('year') or ''),
            'genres': [value.strip().lower() for value in str(item.get('genre') or '').split(',') if value.strip()],
            'rating': rating_number(next((item.get(field) for field in ('ratingIMDb','ratingKP','ratingTMDB','ratingTVmaze') if item.get(field) is not None),None)),
            'ratingSource': 'IMDb' if item.get('ratingIMDb') is not None else (item.get('rating_label') or 'Кинопоиск') if item.get('ratingKP') is not None else 'TMDB' if item.get('ratingTMDB') is not None else 'TVmaze',
            'poster': urljoin(prefix, media_url(image, output)) if image else EMPTY_IMAGE,
            'href': prefix + page.name, 'addedAt': item.get('parsed_at') or '', **catalog_filters(item, 'series'),
            'seasonCount': len([s for s in item.get('seasons', []) if s['number'] > 0]),
            'episodeCount': len(item.get('episodes', [])), 'status': item.get('status') or '',
            'kinopoiskId': item.get('kinopoisk_id'), 'tvmazeId': item.get('tvmaze_id'), 'tmdbId':item.get('tmdb_id'), 'imdbId':item.get('imdb_id')})
    return entries
