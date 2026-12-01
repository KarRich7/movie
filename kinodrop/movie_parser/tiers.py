"""Community tier lists, backed by SQLite; served by the existing local panel."""
import hashlib
from http.cookies import SimpleCookie
import json
from pathlib import Path
import re
import secrets
import sqlite3
import time
from urllib.parse import parse_qs, unquote, urlsplit

from .database import SQLiteDatabase, UserDatabase, database_dir_for_output

PROJECT = Path(__file__).resolve().parent.parent
RANKS = ('S', 'A', 'B', 'C', 'D', 'pool')
CATEGORIES = ('movies', 'series', 'games', 'mixed')
TOPICS = ('actor', 'director', 'studio', 'franchise', 'genre', 'theme')
COOKIE = 'kinodrop_tier_session'


class TierError(ValueError):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def text(value, maximum, label, required=False):
    if not isinstance(value, str) or len(value.strip()) > maximum:
        raise TierError(f'{label}: допустимо до {maximum} символов.')
    value = value.strip()
    if required and not value:
        raise TierError(f'Заполните поле «{label}».')
    return value


def validate_board(data):
    if not isinstance(data, dict):
        raise TierError('Не удалось прочитать тир-лист.')
    title = text(data.get('title', ''), 100, 'Название', True)
    category, topic = data.get('category'), data.get('topic')
    if category not in CATEGORIES or topic not in TOPICS:
        raise TierError('Выберите категорию и тему.')
    subject = text(data.get('subject', ''), 80, 'Тема')
    description = text(data.get('description', ''), 600, 'Описание')
    status = data.get('status', 'draft')
    items, ranks = data.get('items'), data.get('ranks')
    if status not in ('draft', 'published') or not isinstance(items, list) or not 0 <= len(items) <= 60 or not isinstance(ranks, dict) or set(ranks) != set(RANKS):
        raise TierError('Добавьте до 60 карточек и распределите их по уровням.')
    cleaned, ids = [], set()
    for item in items:
        if not isinstance(item, dict):
            raise TierError('Некорректная карточка.')
        item_id = text(item.get('id', ''), 100, 'ID карточки', True)
        if not re.fullmatch(r'[\w:.-]+', item_id) or item_id in ids:
            raise TierError('Карточки не должны повторяться.')
        ids.add(item_id)
        poster = text(item.get('poster', ''), 1500, 'Ссылка на постер')
        url = urlsplit(poster)
        decoded = unquote(poster).replace('\\', '/')
        if poster and (url.scheme not in ('', 'https', 'http') or (not url.scheme and (url.netloc or decoded.startswith('/') or '..' in decoded.split('/') or ':' in decoded))):
            raise TierError('Используйте ссылку http/https или путь к постеру в проекте.')
        cleaned.append({'id': item_id, 'title': text(item.get('title', ''), 150, 'Название карточки', True), 'poster': poster})
    placed = []
    for rank in RANKS:
        if not isinstance(ranks[rank], list) or any(not isinstance(value, str) for value in ranks[rank]):
            raise TierError('Некорректный уровень.')
        placed.extend(ranks[rank])
    if len(placed) != len(set(placed)) or set(placed) != ids:
        raise TierError('Каждая карточка должна находиться ровно в одном уровне.')
    if status == 'published' and (len(items) < 2 or ranks['pool']):
        raise TierError('Для публикации добавьте хотя бы две карточки и распределите все по уровням.')
    return dict(title=title, category=category, topic=topic, subject=subject, description=description,
                status=status, items=cleaned, ranks={rank: ranks[rank] for rank in RANKS})


class TierStore(SQLiteDatabase):
    def __init__(self, directory, *, seed=True):
        super().__init__(directory, 'tiers')
        self.users = UserDatabase(directory)
        if seed:
            source = (PROJECT / 'assets/tier-lists/seeds.js').read_text(encoding='utf-8')
            seeds = json.loads(source.removeprefix('window.KinoDropTierSeeds = ').strip().removesuffix(';'))
            with self.connection() as db:
                for entry in seeds['lists']:
                    entry['items'] = [item for item in seeds['catalog'] if item['id'] in sum(entry['ranks'].values(), [])]
                    board = validate_board(entry)
                    db.execute('''INSERT OR IGNORE INTO tier_lists
                        (id,author,editorial,status,title,category,topic,subject,description,board_json,published_at)
                        VALUES (?, 'Редакция KinoDrop', 1, 'published', ?,?,?,?,?,?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))''',
                        (entry['id'], board['title'], board['category'], board['topic'], board['subject'], board['description'], json.dumps({'items': board['items'], 'ranks': board['ranks']}, ensure_ascii=False)))

    def session(self, token):
        if not token:
            return None
        digest = hashlib.sha256(token.encode()).hexdigest()
        with self.connection() as db:
            row = db.execute('SELECT user_id FROM sessions WHERE token_hash=? AND expires_at>?', (digest, int(time.time()))).fetchone()
        if row:
            with self.users.connection() as db:
                user = db.execute('SELECT id, username, display_name FROM users WHERE id=?', (row['user_id'],)).fetchone()
                return dict(user) if user else None
        return None

    def start_session(self, user):
        token = secrets.token_urlsafe(32)
        with self.connection() as db:
            db.execute('DELETE FROM sessions WHERE expires_at<=?', (int(time.time()),))
            db.execute('INSERT INTO sessions VALUES (?,?,?)', (hashlib.sha256(token.encode()).hexdigest(), user['id'], int(time.time()) + 30 * 86400))
        return token

    def end_session(self, token):
        with self.connection() as db:
            db.execute('DELETE FROM sessions WHERE token_hash=?', (hashlib.sha256(token.encode()).hexdigest(),))

    def _entry(self, db, row, user=None, admin=False):
        entry = dict(row)
        entry.update(json.loads(entry.pop('board_json')))
        owner = entry.pop('user_id')
        entry['editorial'] = bool(entry['editorial'])
        entry['can_edit'] = admin or bool(user and owner == user['id'] and not entry['editorial'])
        entry['likes'] = db.execute('SELECT count(*) FROM tier_likes WHERE list_id=?', (entry['id'],)).fetchone()[0]
        entry['liked'] = bool(user and db.execute('SELECT 1 FROM tier_likes WHERE list_id=? AND user_id=?', (entry['id'], user['id'])).fetchone())
        return entry

    def feed(self, user=None, *, mine=False, admin=False, sort='latest', editorial=False):
        with self.connection() as db:
            if admin:
                rows = db.execute('SELECT * FROM tier_lists ORDER BY updated_at DESC LIMIT 500').fetchall()
            elif mine:
                rows = db.execute('SELECT * FROM tier_lists WHERE user_id=? ORDER BY updated_at DESC LIMIT 500', ((user or {}).get('id', -1),)).fetchall()
            else:
                order = '(SELECT count(*) FROM tier_likes WHERE list_id=tier_lists.id) DESC, published_at DESC' if sort == 'popular' else 'published_at DESC'
                condition = ' AND editorial=1' if editorial else ''
                rows = db.execute(f"SELECT * FROM tier_lists WHERE status='published'{condition} ORDER BY {order} LIMIT 500").fetchall()
            return [self._entry(db, row, user, admin) for row in rows]

    def get(self, list_id, user=None, *, admin=False):
        with self.connection() as db:
            row = db.execute('SELECT * FROM tier_lists WHERE id=?', (list_id,)).fetchone()
            if not row or (row['status'] != 'published' and not admin and (not user or row['user_id'] != user['id'])):
                raise TierError('Тир-лист не найден или ещё не опубликован.', 404)
            return self._entry(db, row, user, admin)

    def save(self, data, user=None, *, admin=False):
        if not admin and not user:
            raise TierError('Войдите, чтобы опубликовать тир-лист.', 401)
        board = validate_board(data)
        list_id = data.get('id') or secrets.token_urlsafe(12)
        if not isinstance(list_id, str) or len(list_id) > 100:
            raise TierError('Некорректный ID тир-листа.')
        with self.connection() as db:
            db.execute('BEGIN IMMEDIATE')
            previous = db.execute('SELECT * FROM tier_lists WHERE id=?', (list_id,)).fetchone()
            if previous:
                if not admin and (previous['editorial'] or previous['user_id'] != user['id']):
                    raise TierError('Изменять тир-лист может только его автор.', 403)
                if data.get('revision') != previous['revision']:
                    raise TierError('Тир-лист изменён в другой вкладке. Откройте его заново перед сохранением.', 409)
            elif data.get('id'):
                raise TierError('Тир-лист не найден.', 404)
            if not previous:
                author = 'Редакция KinoDrop' if admin else user.get('display_name') or user['username']
                db.execute('''INSERT INTO tier_lists (id,user_id,author,editorial,status,title,category,topic,subject,description,board_json)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?)''', (list_id, None if admin else user['id'], author, int(admin), board['status'], board['title'], board['category'], board['topic'], board['subject'], board['description'], '{}'))
            db.execute('''UPDATE tier_lists SET status=?,title=?,category=?,topic=?,subject=?,description=?,board_json=?,
                updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
                published_at=CASE WHEN ?='published' AND published_at IS NULL THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE published_at END,
                revision=revision+? WHERE id=?''',
                (board['status'], board['title'], board['category'], board['topic'], board['subject'], board['description'], json.dumps({'items': board['items'], 'ranks': board['ranks']}, ensure_ascii=False), board['status'], int(previous is not None), list_id))
        return self.get(list_id, user, admin=admin)

    def like(self, list_id, user):
        if not user:
            raise TierError('Войдите, чтобы поставить лайк.', 401)
        with self.connection() as db:
            db.execute('BEGIN IMMEDIATE')
            row = db.execute("SELECT id FROM tier_lists WHERE id=? AND status='published'", (list_id,)).fetchone()
            if not row:
                raise TierError('Тир-лист не найден.', 404)
            removed = db.execute('DELETE FROM tier_likes WHERE list_id=? AND user_id=?', (list_id, user['id'])).rowcount
            if not removed:
                db.execute('INSERT INTO tier_likes VALUES (?,?)', (list_id, user['id']))
            return {'liked': not bool(removed), 'likes': db.execute('SELECT count(*) FROM tier_likes WHERE list_id=?', (list_id,)).fetchone()[0]}


def handle_tiers(handler):
    """Return False for unrelated routes. Existing loopback Host/Origin checks apply."""
    route = urlsplit(handler.path)
    admin = route.path.startswith('/api/admin/tiers')
    if not (route.path == '/api/tiers' or route.path.startswith('/api/tiers/') or admin):
        return False
    try:
        store = handler.server.tiers
        cookies = SimpleCookie()
        try:
            cookies.load(handler.headers.get('Cookie', ''))
        except Exception:
            pass
        token = cookies[COOKIE].value if COOKIE in cookies else ''
        user = store.session(token)
        data, cookie = {}, None
        if handler.command == 'POST':
            try:
                length = int(handler.headers.get('Content-Length', '0'))
            except ValueError:
                raise TierError('Некорректный размер запроса.')
            if not 0 < length <= 196608 or handler.headers.get('Content-Type', '').split(';')[0] != 'application/json':
                raise TierError('Отправьте JSON размером до 192 КБ.')
            data = json.loads(handler.rfile.read(length))
            if not isinstance(data, dict):
                raise TierError('Ожидается объект JSON.')
        path = route.path.removeprefix('/api/admin/tiers' if admin else '/api/tiers')
        if handler.command == 'GET' and path == '/session' and not admin:
            result = {'user': user}
        elif handler.command == 'GET' and path in ('', '/'):
            query = parse_qs(route.query)
            result = {'items': store.feed(user, mine=query.get('mine') == ['1'], admin=admin,
                                         sort=query.get('sort', ['latest'])[0], editorial=query.get('editorial') == ['1'])}
        elif handler.command == 'GET' and path.startswith('/list/'):
            result = store.get(unquote(path[6:]), user, admin=admin)
        elif handler.command == 'POST' and path in ('/login', '/register') and not admin:
            password = text(data.get('password', ''), 200, 'Пароль', True)
            if path == '/register':
                user = store.users.create_user(text(data.get('username', ''), 50, 'Имя пользователя', True), text(data.get('email', ''), 200, 'Email', True), password)
            else:
                user = store.users.authenticate(text(data.get('login', ''), 200, 'Логин', True), password)
                if not user:
                    raise TierError('Неверный логин или пароль.', 401)
            if token:
                store.end_session(token)
            token = store.start_session(user)
            cookie = f'{COOKIE}={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000'
            result = {'user': {'id': user['id'], 'username': user['username'], 'display_name': user['display_name']}}
        elif handler.command == 'POST' and path == '/logout' and not admin:
            store.end_session(token)
            cookie = f'{COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'
            result = {'user': None}
        elif handler.command == 'POST' and path == '/save':
            result = store.save(data, user, admin=admin)
        elif handler.command == 'POST' and path == '/like' and not admin:
            result = store.like(text(data.get('id', ''), 100, 'ID', True), user)
        else:
            raise TierError('Страница не найдена.', 404)
        payload = json.dumps(result, ensure_ascii=False).encode('utf-8')
        handler.send_response(200)
        handler.send_header('Content-Type', 'application/json; charset=utf-8')
        handler.send_header('Cache-Control', 'no-store')
        handler.send_header('Content-Length', str(len(payload)))
        if cookie:
            handler.send_header('Set-Cookie', cookie)
        handler.end_headers()
        handler.wfile.write(payload)
    except (TierError, ValueError, sqlite3.IntegrityError) as error:
        handler.send_json({'message': str(error)}, getattr(error, 'status', 400))
    return True
