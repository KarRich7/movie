"""Accounts, saved titles, personal collections and public reviews."""
import hashlib
import json
import re
import secrets
import sqlite3
import time
from urllib.parse import parse_qs, urlsplit

from .database import UserDatabase, public_user


ROOT = '/api/account/'
FLAGS = {'planned': 1, 'favorite': 2, 'watched': 4}
SCHEMA = """
CREATE TABLE IF NOT EXISTS account_sessions (
    token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS account_library (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, media_id TEXT NOT NULL,
    flags INTEGER NOT NULL, PRIMARY KEY(user_id, kind, media_id)
);
CREATE TABLE IF NOT EXISTS account_collections (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS account_collection_items (
    collection_id INTEGER NOT NULL REFERENCES account_collections(id) ON DELETE CASCADE,
    kind TEXT NOT NULL, media_id TEXT NOT NULL, PRIMARY KEY(collection_id, kind, media_id)
);
CREATE TABLE IF NOT EXISTS account_reviews (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL, media_id TEXT NOT NULL, body TEXT NOT NULL, rating REAL, spoiler INTEGER NOT NULL,
    created_at INTEGER NOT NULL, UNIQUE(user_id, kind, media_id)
);
CREATE INDEX IF NOT EXISTS account_reviews_media ON account_reviews(kind, media_id, created_at);
"""


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def limited(value, length, label):
    if not isinstance(value, str) or not value.strip() or len(value) > length:
        raise ValueError(f'{label}: проверьте длину и заполните поле.')
    return value.strip()


class AccountStore:
    def __init__(self, directory, output):
        self.users = UserDatabase(directory)
        self.output = output
        with self.users.connection() as db:
            db.executescript(SCHEMA)

    def title(self, data, *, require_record=True):
        kind, identifier = data.get('kind'), str(data.get('id', ''))
        if kind == 'film' and re.fullmatch(r'\d{1,10}', identifier):
            exists = self.output.joinpath(f'film_{identifier}.json').is_file()
        elif kind == 'series' and re.fullmatch(r'(?:kp|tvmaze|tmdb)_\d+|imdb_tt\d+', identifier):
            exists = self.output.joinpath(f'series_{identifier}.json').is_file()
        else:
            raise ValueError('Укажите фильм или сериал из каталога.')
        if require_record and not exists:
            raise ValueError('Карточка отсутствует в каталоге.')
        return kind, identifier

    def user(self, token):
        if not re.fullmatch(r'[A-Za-z0-9_-]{43}', token):
            return None
        with self.users.connection() as db:
            row = db.execute('SELECT users.* FROM users JOIN account_sessions ON users.id=user_id '
                             'WHERE token_hash=? AND expires>?', (digest(token), time.time())).fetchone()
            return public_user(row) if row else None

    def sign_in(self, user, previous):
        token = secrets.token_urlsafe(32)
        now = int(time.time())
        with self.users.connection() as db:
            db.execute('DELETE FROM account_sessions WHERE expires<=? OR token_hash=?', (now, digest(previous)))
            db.execute('INSERT INTO account_sessions VALUES (?,?,?)', (digest(token), user['id'], now + 30 * 86400))
        return {'token': token, 'user': user}

    def revoke(self, token):
        with self.users.connection() as db:
            db.execute('DELETE FROM account_sessions WHERE token_hash=?', (digest(token),))

    def library(self, user_id):
        with self.users.connection() as db:
            marks = [dict(row) for row in db.execute(
                'SELECT kind,media_id AS id,flags FROM account_library WHERE user_id=? AND flags>0', (user_id,))]
            collections = [dict(row) for row in db.execute(
                'SELECT id,name FROM account_collections WHERE user_id=? ORDER BY id DESC', (user_id,))]
            for collection in collections:
                collection['items'] = [dict(row) for row in db.execute(
                    'SELECT kind,media_id AS id FROM account_collection_items WHERE collection_id=? ORDER BY rowid DESC',
                    (collection['id'],))]
        return {'marks': marks, 'collections': collections}

    def mark(self, user_id, data):
        kind, identifier = self.title(data)
        flag = data.get('flag')
        value = data.get('value')
        if flag not in FLAGS or not isinstance(value, bool):
            raise ValueError('Выберите действие с карточкой.')
        with self.users.connection() as db:
            bits = FLAGS[flag]
            db.execute('INSERT INTO account_library VALUES (?,?,?,?) ON CONFLICT(user_id,kind,media_id) '
                       'DO UPDATE SET flags=CASE WHEN ? THEN flags | ? ELSE flags & ~? END',
                       (user_id, kind, identifier, bits if value else 0, value, bits, bits))
            db.execute('DELETE FROM account_library WHERE user_id=? AND kind=? AND media_id=? AND flags=0', (user_id,kind,identifier))

    def collection(self, user_id, data):
        action = data.get('action')
        with self.users.connection() as db:
            if action == 'create':
                name = limited(data.get('name'), 60, 'Название подборки')
                db.execute('INSERT INTO account_collections(user_id,name) VALUES (?,?)', (user_id,name))
                return
            identifier = data.get('collection')
            if type(identifier) is not int or not db.execute(
                    'SELECT 1 FROM account_collections WHERE id=? AND user_id=?', (identifier,user_id)).fetchone():
                raise ValueError('Подборка недоступна.')
            if action == 'rename':
                db.execute('UPDATE account_collections SET name=? WHERE id=?', (
                    limited(data.get('name'),60,'Название подборки'),identifier))
            elif action == 'delete':
                db.execute('DELETE FROM account_collections WHERE id=?', (identifier,))
            elif action in {'add','remove'}:
                kind, media_id = self.title(data, require_record=action == 'add')
                if action == 'add':
                    db.execute('INSERT OR IGNORE INTO account_collection_items VALUES (?,?,?)', (identifier,kind,media_id))
                else:
                    db.execute('DELETE FROM account_collection_items WHERE collection_id=? AND kind=? AND media_id=?',
                               (identifier,kind,media_id))
            else:
                raise ValueError('Выберите действие с подборкой.')

    def reviews(self, kind, identifier, viewer):
        with self.users.connection() as db:
            rows = db.execute('SELECT account_reviews.id, user_id, body, rating, spoiler, account_reviews.created_at, '
                              'COALESCE(NULLIF(users.display_name,\'\'),users.username) AS author '
                              'FROM account_reviews JOIN users ON user_id=users.id WHERE kind=? AND media_id=? '
                              'ORDER BY account_reviews.created_at DESC LIMIT 100', (kind,identifier))
            return {'reviews': [{key: row[key] for key in ('id','body','rating','spoiler','created_at','author')}
                                | {'mine': row['user_id'] == viewer} for row in rows]}

    def review(self, user_id, data):
        kind, identifier = self.title(data)
        with self.users.connection() as db:
            if data.get('action') == 'remove':
                db.execute('DELETE FROM account_reviews WHERE user_id=? AND kind=? AND media_id=?', (user_id,kind,identifier))
            else:
                body = limited(data.get('body'), 2000, 'Отзыв')
                rating = data.get('rating')
                if rating is not None and (type(rating) not in {int,float} or not .5 <= rating <= 5 or not (rating*2)%1 == 0):
                    raise ValueError('Оценка должна быть от 0,5 до 5 с шагом 0,5.')
                db.execute('INSERT INTO account_reviews(user_id,kind,media_id,body,rating,spoiler,created_at) VALUES (?,?,?,?,?,?,?) '
                           'ON CONFLICT(user_id,kind,media_id) DO UPDATE SET body=excluded.body,rating=excluded.rating,spoiler=excluded.spoiler',
                           (user_id,kind,identifier,body,rating,data.get('spoiler') is True,int(time.time())))
        return self.reviews(kind,identifier,user_id)


def handle_account(handler):
    route = urlsplit(handler.path)
    if not route.path.startswith(ROOT):
        return False
    action = route.path.removeprefix(ROOT)
    token = handler.headers.get('Authorization','').removeprefix('Bearer ')
    store = handler.server.accounts
    try:
        user = store.user(token)
        if handler.command == 'GET':
            if action == 'session':
                handler.send_json({'user': user})
            elif action == 'reviews':
                query = {key: values[0] for key, values in parse_qs(route.query).items()}
                handler.send_json(store.reviews(*store.title(query), user['id'] if user else None))
            elif action == 'library':
                handler.send_json(store.library(user['id']) if user else {'message':'Войдите в аккаунт.'}, 200 if user else 401)
            else:
                handler.send_error(404)
            return True
        if handler.command != 'POST':
            handler.send_error(405)
            return True
        length = int(handler.headers.get('Content-Length', '0'))
        if not 0 < length <= 8192 or handler.headers.get('Content-Type','').split(';')[0] != 'application/json':
            raise ValueError('Некорректный запрос.')
        data = json.loads(handler.rfile.read(length))
        if not isinstance(data, dict):
            raise ValueError('Некорректный запрос.')
        if action in {'login','register'}:
            if not handler.server.allow_account_attempt(handler.client_address[0], handler.headers.get('X-Forwarded-For','')):
                handler.send_json({'message':'Слишком много попыток. Попробуйте через минуту.'}, 429)
                return True
            password = data.get('password')
            if not isinstance(password,str) or not 8 <= len(password) <= 200:
                raise ValueError('Пароль должен содержать от 8 до 200 символов.')
            if action == 'register':
                name = limited(data.get('username'),50,'Имя')
                email = limited(data.get('email'),200,'Почта')
                if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+',email):
                    raise ValueError('Укажите адрес электронной почты.')
                user = store.users.create_user(name,email,password)
            else:
                user = store.users.authenticate(limited(data.get('login'),200,'Имя пользователя или почта'),password)
            handler.send_json(store.sign_in(user,token) if user else {'message':'Имя пользователя или пароль не подошли.'}, 200 if user else 401)
        elif action == 'logout':
            store.revoke(token)
            handler.send_json({'user':None})
        elif not user:
            handler.send_json({'message':'Войдите в аккаунт.'},401)
        elif action == 'review':
            handler.send_json(store.review(user['id'],data))
        elif action in {'mark','collection'}:
            (store.mark if action == 'mark' else store.collection)(user['id'],data)
            handler.send_json(store.library(user['id']))
        else:
            handler.send_error(404)
    except sqlite3.IntegrityError:
        handler.send_json({'message':'Имя пользователя или почта уже заняты.'}, 409)
    except (ValueError,TypeError) as error:
        handler.send_json({'message':str(error) if isinstance(error,ValueError) else 'Некорректные данные.'},400)
    return True
