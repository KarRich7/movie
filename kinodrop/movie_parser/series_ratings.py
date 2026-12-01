"""Shared episode averages for signed-in accounts and first-party guests."""
import hashlib
from http.cookies import SimpleCookie
import json
import math
import re
import secrets
import sqlite3
from urllib.parse import parse_qs, urlsplit

from .database import SQLiteDatabase, database_dir_for_output
from .series_store import SERIES_ID, load_series

COOKIE = 'kinodrop_episode_voter'


class RatingError(ValueError):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


class SeriesRatings(SQLiteDatabase):
    def __init__(self, output):
        self.output = output
        super().__init__(database_dir_for_output(output), 'series_ratings')

    def viewer(self, token):
        token = token if re.fullmatch(r'[a-f0-9]{64}', token or '') else ''
        digest = hashlib.sha256(token.encode()).hexdigest()
        with self.connection() as db:
            if token and db.execute('SELECT 1 FROM viewers WHERE token_hash=?', (digest,)).fetchone():
                return digest, None
            token = secrets.token_hex(32)
            digest = hashlib.sha256(token.encode()).hexdigest()
            db.execute('INSERT INTO viewers VALUES (?)', (digest,))
        return digest, token

    def account_viewer(self, user_id):
        digest = hashlib.sha256(f'account:{user_id}'.encode()).hexdigest()
        with self.connection() as db:
            db.execute('INSERT OR IGNORE INTO viewers VALUES (?)', (digest,))
        return digest

    def episode_ids(self, series_id):
        if not isinstance(series_id, str) or not SERIES_ID.fullmatch(series_id):
            raise RatingError('Некорректный сериал.')
        show = next((show for show in load_series(self.output) if show['id'] == series_id), None)
        if not show:
            raise RatingError('Сериал не найден.', 404)
        return {str(episode['id']) for episode in show.get('episodes', [])}

    def snapshot(self, series_id, viewer):
        ids = self.episode_ids(series_id)
        with self.connection() as db:
            rows = db.execute('''SELECT episode_id, AVG(score) AS average, COUNT(*) AS count,
                MAX(CASE WHEN viewer=? THEN score END) AS own
                FROM votes WHERE series_id=? GROUP BY episode_id''', (viewer, series_id))
            return {'episodes': {row['episode_id']: {'average': row['average'], 'count': row['count'], 'own': row['own']}
                                 for row in rows if row['episode_id'] in ids}}

    def vote(self, series_id, episode_id, score, viewer):
        if str(episode_id) not in self.episode_ids(series_id):
            raise RatingError('Серия не найдена.', 404)
        if score is not None and (isinstance(score, bool) or not isinstance(score, (float, int))
                                 or not math.isfinite(score) or not .5 <= score <= 5 or score * 2 % 1):
            raise RatingError('Выберите оценку от 0,5 до 5 с шагом 0,5.')
        with self.connection() as db:
            if score is None:
                db.execute('DELETE FROM votes WHERE series_id=? AND episode_id=? AND viewer=?', (series_id, str(episode_id), viewer))
            else:
                db.execute('''INSERT INTO votes VALUES (?,?,?,?) ON CONFLICT(series_id,episode_id,viewer)
                    DO UPDATE SET score=excluded.score''', (series_id, str(episode_id), viewer, score))
        return self.snapshot(series_id, viewer)


def handle_series_ratings(handler):
    route = urlsplit(handler.path)
    if route.path != '/api/series/ratings':
        return False
    cookie = None
    try:
        store = handler.server.series_ratings
        auth = handler.headers.get('Authorization','')
        cross = bool(handler.server.frontend_origin and handler.headers.get('Origin') == handler.server.frontend_origin)
        if auth.startswith('Bearer '):
            user = handler.server.accounts.user(auth[7:])
            if not user:
                raise RatingError('Войдите в аккаунт снова.', 401)
            viewer = store.account_viewer(user['id'])
        elif cross:
            if handler.command == 'POST':
                raise RatingError('Войдите, чтобы сохранить голос KinoDrop.', 401)
            viewer = None
        else:
            cookies = SimpleCookie()
            try:
                cookies.load(handler.headers.get('Cookie', ''))
            except Exception:
                pass
            viewer, token = store.viewer(cookies[COOKIE].value if COOKIE in cookies else '')
            if token:
                cookie = f'{COOKIE}={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000'
        if handler.command == 'GET':
            result = store.snapshot(parse_qs(route.query).get('series', [''])[0], viewer)
        else:
            try:
                length = int(handler.headers.get('Content-Length', '0'))
            except ValueError:
                raise RatingError('Некорректный размер запроса.')
            if not 0 < length <= 4096 or handler.headers.get('Content-Type', '').split(';')[0] != 'application/json':
                raise RatingError('Ожидается JSON размером до 4 КБ.')
            data = json.loads(handler.rfile.read(length))
            if not isinstance(data, dict) or not {'series', 'episode', 'score'} <= data.keys():
                raise RatingError('Укажите сериал, серию и оценку.')
            result = store.vote(data['series'], data['episode'], data['score'], viewer)
        status = 200
    except (RatingError, json.JSONDecodeError) as error:
        result, status = {'message': str(error)}, getattr(error, 'status', 400)
    except (OSError, RuntimeError, sqlite3.Error):
        result, status = {'message': 'Не удалось сохранить оценку KinoDrop.'}, 500
    handler.send_json(result, status, cookie=cookie)
    return True
