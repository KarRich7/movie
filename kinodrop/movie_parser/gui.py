"""Local browser panel. Run this file from VS Code to open the parser UI."""
import argparse
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
import threading
import time
import tempfile
from urllib.parse import quote, unquote, urlsplit, parse_qs
from uuid import uuid4
import webbrowser

try:
    from .pars import CATEGORIES, resolve_category_source
    from .render import DEFAULT_OUTPUT_DIR, PROJECT_DIR
except ImportError:
    from pars import CATEGORIES, resolve_category_source
    from render import DEFAULT_OUTPUT_DIR, PROJECT_DIR

UI_DIR = Path(__file__).resolve().parent / "ui"
ADMIN_UI_DIR = PROJECT_DIR / "admin_panel"
if str(PROJECT_DIR) not in sys.path:
    sys.path.insert(0, str(PROJECT_DIR))
from admin_panel.content import ContentStore
from movie_parser.category_preview import RESULT_PREFIX, movie_list_address
from movie_parser.series import SOURCES as SERIES_SOURCES, parse_reference
from movie_parser.hosting import WEB_EXTENSIONS, normalize_origin, route_access

VENV_PYTHON = PROJECT_DIR / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
PANEL_SERIES_SOURCES = [source for source in SERIES_SOURCES if source['id'] in {'imdb', 'series-top250'}]


class FormError(ValueError):
    def __init__(self, field, message):
        super().__init__(message)
        self.field = field


def positive_integer(value, field, label):
    if isinstance(value, bool) or not re.fullmatch(r"[0-9]+", str(value or "")) or int(value) < 1:
        raise FormError(field, f"{label}: введите целое число больше 0.")
    return int(value)


def build_job_args(data):
    if not isinstance(data, dict):
        raise FormError("form", "Проверьте параметры запуска.")
    kind = data.get('kind', 'movies')
    if kind not in {'movies', 'series'}:
        raise FormError('kind', 'Выберите фильмы или сериалы.')
    series = kind == 'series'
    mode = data.get("mode")
    if mode == "single":
        raw = str(data.get("movie", "")).strip()
        if series:
            try:
                requested_provider=str(data.get('provider','auto'))
                if requested_provider not in {'auto','kp','imdb'}:
                    raise FormError('movie','Для сериалов укажите ID или ссылку Кинопоиска либо IMDb.')
                provider, number = parse_reference(raw)
                if provider not in {'kp','imdb'}:
                    raise ValueError('Панель принимает сериалы только с Кинопоиска и IMDb.')
                if requested_provider!='auto' and provider!=requested_provider:
                    raise ValueError('Ссылка не соответствует выбранному источнику. Для IMDb укажите tt0944947; для Кинопоиска — ID или ссылку сериала.')
            except FormError:
                raise
            except ValueError as error:
                raise FormError('movie', str(error)) from None
            reference = f'{provider}:{number}' if provider != 'kp' else f'https://www.kinopoisk.ru/series/{number}/'
            args = ['--url', reference, '--count', '1']
        elif re.fullmatch(r"\d{1,10}", raw):
            film_id = raw
        else:
            parsed = urlsplit(raw)
            match = re.fullmatch(r"/film/(\d{1,10})/?", parsed.path)
            if parsed.scheme not in {"http", "https"} or parsed.hostname not in {"kinopoisk.ru", "www.kinopoisk.ru"} or not match:
                raise FormError("movie", "Укажите ID одного фильма или ссылку вида https://www.kinopoisk.ru/film/447301/.")
            film_id = match[1]
        if not series and int(film_id) < 1:
            raise FormError("movie", "ID фильма должен быть больше 0.")
        if not series:
            args = ["--url", f"https://www.kinopoisk.ru/film/{film_id}/", "--count", "1"]
    elif mode == "list":
        count = positive_integer(data.get("count"), "count", "Количество сериалов" if series else "Количество фильмов")
        page = positive_integer(data.get("page"), "page", "Начальная страница")
        source = str(data.get("source", "series-top250" if series else "top250")).strip()
        if source == "custom":
            source = str(data.get("list_url", "")).strip()
            reference = urlsplit(source)
            if series and reference.hostname in {'imdb.com', 'www.imdb.com'} and reference.path.rstrip('/') == '/chart/toptv':
                source = 'imdb'
        try:
            if source != 'imdb' or not series:
                resolve_category_source(source, page)
            if source in CATEGORIES and source.startswith('series-') != series:
                raise ValueError('Выберите список для выбранного типа: фильмы или сериалы.')
        except ValueError as error:
            raise FormError("list_url" if data.get("source") == "custom" else "source", str(error)) from None
        args = ["--category", source, "--start-page", str(page), "--count", str(count)]
    elif mode == "local":
        return ["--movies", "50", "--series", "10"]
    else:
        raise FormError("form", "Выберите список фильмов или один фильм.")
    if data.get("force") is True:
        args.append("--force")
    if series and data.get('enrich') is False:
        args.append('--no-enrich')
    return args


class ParserJob:
    def __init__(self, output_dir=DEFAULT_OUTPUT_DIR):
        self.output_dir = Path(output_dir).resolve()
        self.lock = threading.RLock()
        self.process = None
        self.status = "idle"
        self.message = "Готов к запуску"
        self.logs = deque(maxlen=400)
        self.pages = []
        self.progress = None
        self.had_errors = False
        self.thread = None
        self.kind = 'movies'
        self.category = None

    def snapshot(self):
        with self.lock:
            category = self.category
            return {"status": self.status, "message": self.message, "logs": list(self.logs),
                    "pages": list(self.pages), "progress": self.progress, 'kind': self.kind,
                    'category': ({'id': category['id'], 'count': len(category['films'])} if category else None)}

    def start(self, data):
        with self.lock:
            if self.status in {"running", "stopping"}:
                raise RuntimeError("Парсер уже работает. Дождитесь завершения или остановите его.")
            mode = data.get('mode') if isinstance(data, dict) else None
            preview = mode == 'category-preview'
            category_import = mode == 'list' and data.get('kind', 'movies') == 'movies' and data.get('category_id')
            local = mode == 'local'
            kind = 'catalog' if local else (data.get('kind', 'movies') if isinstance(data, dict) else 'movies')
            module = 'import_catalog' if local else 'series' if kind == 'series' else 'pars'
            film_ids = []
            if preview or category_import:
                try:
                    address = movie_list_address(str(data.get('list_url') or 'top250').strip())
                except ValueError as error:
                    raise FormError('list_url', str(error)) from None
                if preview:
                    module, args = 'category_preview', [address]
                else:
                    count = positive_integer(data.get('count'), 'count', 'Количество фильмов')
                    if not self.category or self.category['id'] != data['category_id'] or self.category['address'] != address:
                        raise FormError('list_url', 'Проверьте список перед импортом.')
                    if count > len(self.category['films']):
                        raise FormError('count', f'Найдено фильмов: {len(self.category["films"])}. Укажите число в этом диапазоне.')
                    film_ids = self.category['films'][:count]
                    args = ['--urls-stdin', '--count', str(count)]
                    if data.get('force') is True:
                        args.append('--force')
            else:
                args = build_job_args(data)
            if not preview:
                args += ['--output-dir', str(self.output_dir)]
            else:
                self.category = None
            self.status, self.message = "running", "Запускаем парсер…"
            self.kind = 'category' if preview else kind
            self.logs.clear()
            self.pages.clear()
            self.progress = None
            self.had_errors = False
            env = dict(os.environ, PYTHONIOENCODING="utf-8", PYTHONUNBUFFERED="1")
            executable = str(VENV_PYTHON) if VENV_PYTHON.is_file() else sys.executable
            command = [executable, "-X", "utf8", "-u", "-m", "movie_parser." + module, *args]
            try:
                with tempfile.TemporaryFile() as batch:
                    batch.write('\n'.join(f'https://www.kinopoisk.ru/film/{number}/' for number in film_ids).encode('ascii'))
                    batch.seek(0)
                    self.process = subprocess.Popen(command, cwd=PROJECT_DIR, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                                    stdin=batch if film_ids else subprocess.DEVNULL,
                                                    text=True, encoding="utf-8", errors="replace", env=env,
                                                    start_new_session=os.name != "nt",
                                                    creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0)
            except OSError:
                self.status, self.message = "failed", "Не удалось запустить Python. Проверьте выбранный интерпретатор."
                raise
            self.thread = threading.Thread(target=self._read_output, args=(self.process, address if preview else None), daemon=True)
            self.thread.start()
        return self.snapshot()

    def _read_output(self, process, category_address=None):
        film_ids = []
        try:
            for raw_line in process.stdout:
                line = raw_line.strip()
                if not line:
                    continue
                if category_address and line.startswith(RESULT_PREFIX):
                    try:
                        film_ids = json.loads(line[len(RESULT_PREFIX):])
                    except json.JSONDecodeError:
                        pass
                    continue
                with self.lock:
                    self.logs.append(line)
                    if line.startswith("❌"):
                        self.had_errors = True
                    stage = re.search(r"\[(\d+)/(\d+)\]", line)
                    if stage:
                        self.progress = {"current": int(stage[1]), "total": int(stage[2])}
                    if line.startswith(("🎬", "🔍", "📦", "⏳", "🎯", "⚡")):
                        self.message = re.sub(r"^[^\w]+", "", line)
                    page = re.search(r"((?:film_\d+|series_(?:(?:kp|tvmaze|tmdb)_\d+|imdb_tt\d{7,10}))\.html)$", line)
                    if page and (self.output_dir / page[1]).is_file():
                        name = page[1]
                        relative = self.output_dir.relative_to(PROJECT_DIR).as_posix()
                        entry = {"name": name, "url": "/site/" + quote(relative + "/" + name, safe="/")}
                        if entry not in self.pages:
                            self.pages.append(entry)
            code = process.wait()
            with self.lock:
                if self.status == "stopping":
                    self.status, self.message = "stopped", "Парсинг остановлен. Уже сохранённые данные остались в папке."
                elif category_address:
                    if code == 0 and film_ids:
                        self.category = {'id': uuid4().hex, 'address': category_address, 'films': film_ids}
                        self.status, self.message = 'completed', f'Найдено фильмов: {len(film_ids)}. Выберите количество для импорта.'
                    else:
                        self.status = 'failed'
                        self.message = next((line[2:] for line in reversed(self.logs) if line.startswith('❌ ')),
                                            'Не удалось прочитать список. Подробности в журнале.')
                elif code == 0 and self.had_errors:
                    self.status, self.message = "partial", f"Часть записей не удалось получить. Страниц обновлено: {len(self.pages)}. Подробности — в журнале."
                elif code == 0:
                    self.status, self.message = "completed", f"Готово. Страниц создано или обновлено: {len(self.pages)}."
                else:
                    self.status = "failed"
                    if any("установите зависимости" in line.lower() for line in self.logs):
                        self.message = "Установите зависимости: в VS Code выберите Tasks: Run Task → KinoDrop: установить зависимости парсера."
                    elif any("кинопоиск запросил подтверждение" in line.lower() for line in self.logs):
                        self.message = "Кинопоиск запросил подтверждение доступа. Для сохранённой карточки используйте запуск с выключенным обновлением."
                    else:
                        self.message = "Парсинг не завершён. Подробности — в журнале ниже."
                self.process = None
        finally:
            process.stdout.close()

    def stop(self):
        with self.lock:
            process = self.process
            if not process or process.poll() is not None:
                return self.snapshot()
            self.status, self.message = "stopping", "Останавливаем парсер…"
            # Only terminate this job and its child Chrome processes.
            try:
                if os.name == "nt":
                    result = subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"], capture_output=True, creationflags=subprocess.CREATE_NO_WINDOW)
                    if result.returncode and process.poll() is None:
                        process.terminate()
                else:
                    os.killpg(process.pid, signal.SIGTERM)
            except ProcessLookupError:
                pass
            except OSError:
                self.status, self.message = "running", "Не удалось остановить процесс. Остановите запуск в VS Code."
                raise RuntimeError(self.message) from None
        return self.snapshot()


class PanelServer(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 128

    def __init__(self, address, output_dir=DEFAULT_OUTPUT_DIR, *, public_origin=None, frontend_origin=None, devtunnel_port=None):
        output_dir = Path(output_dir).resolve()
        if not output_dir.is_relative_to(PROJECT_DIR):
            raise ValueError("Папка вывода панели должна находиться внутри Movie 2.")
        self.job = ParserJob(output_dir)
        if public_origin and address[0] != "127.0.0.1":
            raise ValueError("Публичный режим должен принимать запросы через прокси по адресу 127.0.0.1.")
        self.public_origin = normalize_origin(public_origin) if public_origin else None
        self.frontend_origin = normalize_origin(frontend_origin) if frontend_origin else None
        self.devtunnel_origin = f'http://localhost:{devtunnel_port}' if devtunnel_port else None
        self._accounts = None
        self._account_attempts = {}
        self.content = ContentStore(output_dir)
        self._tiers = None
        self._tiers_lock = threading.Lock()
        self._series_ratings = None
        super().__init__(address, PanelHandler)

    @property
    def accounts(self):
        from movie_parser.account import AccountStore
        from movie_parser.database import database_dir_for_output
        with self._tiers_lock:
            if self._accounts is None:
                self._accounts = AccountStore(database_dir_for_output(self.job.output_dir), self.job.output_dir)
            return self._accounts

    def allow_account_attempt(self, address, forwarded):
        if self.public_origin and forwarded:
            address = forwarded.rsplit(',', 1)[-1].strip()
        now = time.monotonic()
        with self._tiers_lock:
            attempts = self._account_attempts
            if len(attempts) >= 3000:
                self._account_attempts = attempts = {key: value for key, value in attempts.items() if now - value[0] < 60}
            start, count = attempts.get(address, (now, 0))
            if now - start >= 60:
                start, count = now, 0
            if count >= 12 or (address not in attempts and len(attempts) >= 3000):
                return False
            attempts[address] = (start, count + 1)
            return True

    @property
    def tiers(self):
        from movie_parser.tiers import TierStore, database_dir_for_output
        with self._tiers_lock:
            if self._tiers is None:
                self._tiers = TierStore(database_dir_for_output(self.job.output_dir))
            return self._tiers

    @property
    def series_ratings(self):
        from movie_parser.series_ratings import SeriesRatings
        with self._tiers_lock:
            if self._series_ratings is None:
                self._series_ratings = SeriesRatings(self.job.output_dir)
            return self._series_ratings


class PanelHandler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def request_path(self):
        path = urlsplit(getattr(self, 'path', '')).path
        return path.removeprefix('/admin') if path.startswith('/admin/api/') else path

    def cross_origin_api(self):
        path = self.request_path()
        return path.startswith('/api/account/') or path == '/api/series/ratings'

    def end_headers(self):
        if self.server.frontend_origin and self.cross_origin_api():
            self.send_header('Vary', 'Origin')
            if getattr(self, 'headers', {}).get('Origin') == self.server.frontend_origin:
                self.send_header('Access-Control-Allow-Origin', self.server.frontend_origin)
        super().end_headers()

    def do_OPTIONS(self):
        if not (self.server.public_origin and self.server.frontend_origin and self.cross_origin_api()
                and self.headers.get('Origin') == self.server.frontend_origin
                and self.headers.get('Host') == urlsplit(self.server.public_origin).netloc
                and self.headers.get('X-Forwarded-Proto') == 'https'):
            self.send_error(403)
            return
        self.send_response(204)
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Authorization, Content-Type')
        self.send_header('Access-Control-Max-Age', '300')
        self.end_headers()

    def local_request(self):
        host = self.headers.get("Host", "")
        origin = self.headers.get("Origin")
        public_origin = self.server.public_origin
        if public_origin:
            path = self.request_path()
            access = route_access(path, self.command)
            origins = {public_origin}
            if self.server.frontend_origin and self.cross_origin_api():
                origins.add(self.server.frontend_origin)
            # Dev Tunnels replaces the same-site browser Origin with its local forwarding address.
            if (self.server.devtunnel_origin and access == 'operator'
                    and urlsplit(self.path).path.startswith('/admin/api/')
                    and self.headers.get('Sec-Fetch-Site') == 'same-origin'):
                origins.add(self.server.devtunnel_origin)
            if (self.client_address[0] != "127.0.0.1" or host != urlsplit(public_origin).netloc
                    or self.headers.get("X-Forwarded-Proto") != "https"
                    or (origin is not None and origin not in origins)
                    or (self.command not in {"GET", "HEAD"} and origin not in origins)):
                self.send_error(403)
                return False
            if access == 'unavailable':
                self.send_error(404)
                return False
            if (access == 'operator' or urlsplit(self.path).path.startswith('/admin/api/')) and self.headers.get('X-KinoDrop-Operator') != '1':
                self.send_error(403)
                return False
            return True
        allowed_hosts = {f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}"}
        if host not in allowed_hosts or (origin and origin not in {"http://" + item for item in allowed_hosts}):
            self.send_error(403)
            return False
        return True

    def send_json(self, data, status=200, *, cookie=None):
        payload = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(payload)))
        if cookie:
            if self.server.public_origin:
                cookie += '; Secure'
            self.send_header('Set-Cookie', cookie)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(payload)

    def redirect(self, destination):
        self.send_response(302)
        self.send_header('Location', destination)
        self.send_header('Content-Length', '0')
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()

    def send_file(self, root, relative):
        candidate = (root / unquote(relative)).resolve()
        if not candidate.is_relative_to(root) or any(part.startswith(".") for part in candidate.relative_to(root).parts) or not candidate.is_file():
            self.send_error(404)
            return
        extension = candidate.suffix.lower()
        if extension not in WEB_EXTENSIONS:
            self.send_error(404)
            return
        size = candidate.stat().st_size
        media = extension in {".mp4", ".webm"}
        start, end = 0, size - 1
        range_header = self.headers.get('Range') if media else None
        if range_header:
            match = re.fullmatch(r'bytes=(\d{0,16})-(\d{0,16})', range_header)
            if match and (match[1] or match[2]):
                start = int(match[1]) if match[1] else max(0, size - int(match[2]))
                end = min(int(match[2]), end) if match[1] and match[2] else end
            if not match or not (match[1] or match[2]) or not 0 <= start <= end:
                self.send_response(416)
                self.send_header('Content-Range', f'bytes */{size}')
                self.send_header('Content-Length', '0')
                self.end_headers()
                return
        length = max(0, end - start + 1)
        self.send_response(206 if range_header else 200)
        self.send_header("Content-Type", mimetypes.guess_type(str(candidate))[0] or "application/octet-stream")
        self.send_header("Content-Length", str(length))
        if media:
            self.send_header('Accept-Ranges', 'bytes')
        if range_header:
            self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if self.command == "HEAD":
            return
        try:
            with candidate.open("rb") as source:
                source.seek(start)
                while length and (chunk := source.read(min(length, 128 * 1024))):
                    self.wfile.write(chunk)
                    length -= len(chunk)
        except ConnectionError:
            pass

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        if not self.local_request():
            return
        from movie_parser.account import handle_account
        if handle_account(self):
            return
        path = self.request_path()
        if path == '/healthz':
            self.send_json({'status': 'ok'})
            return
        from movie_parser.series_ratings import handle_series_ratings
        if handle_series_ratings(self):
            return
        from movie_parser.tiers import handle_tiers
        if handle_tiers(self):
            return
        if path == '/site/' or (path == '/' and self.server.public_origin):
            self.redirect('/site/index.html')
        elif path == "/api/config":
            relative = self.server.job.output_dir.relative_to(PROJECT_DIR).as_posix()
            self.send_json({"sources": [{"id": key, "name": value["name"], "url": value["url"].replace("{page}", "1")} for key, value in CATEGORIES.items() if not key.startswith("series-")],
                            'series_sources': PANEL_SERIES_SOURCES, 'series_catalog_url': '/site/series.html',
                            "output_name": relative, "local_folders": not self.server.public_origin,
                            "catalog_url": "/site/" + quote(relative + "/index.html", safe="/")})
        elif path == "/api/status":
            self.send_json(self.server.job.snapshot())
        elif path == "/api/admin/state":
            self.send_json(self.server.content.state())
        elif path in {'/admin', '/admin.html'}:
            self.redirect('/admin/')
        elif path.startswith('/admin/parser/'):
            self.send_file(UI_DIR, path.removeprefix('/admin/parser/') or 'index.html')
        elif path.startswith('/admin/'):
            self.send_file(ADMIN_UI_DIR, path.removeprefix('/admin/') or 'index.html')
        elif path.startswith("/site/"):
            self.send_file(PROJECT_DIR, path.removeprefix("/site/"))
        else:
            self.send_file(UI_DIR, "index.html" if path == "/" else path.lstrip("/"))

    def do_POST(self):
        if not self.local_request():
            return
        from movie_parser.account import handle_account
        if handle_account(self):
            return
        from movie_parser.series_ratings import handle_series_ratings
        if handle_series_ratings(self):
            return
        from movie_parser.tiers import handle_tiers
        if handle_tiers(self):
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            path = self.request_path()
            if path.startswith('/api/admin/'):
                with self.server.job.lock:
                    if self.server.job.status in {'running', 'stopping'}:
                        raise RuntimeError('Дождитесь завершения парсинга перед сохранением правок.')
                    if path == '/api/admin/upload':
                        query = parse_qs(urlsplit(self.path).query)
                        self.send_json(self.server.content.upload(self.rfile, length, query.get('kind', [''])[0], query.get('filename', [''])[0]), 201)
                        return
            max_length = 8 * 1024 * 1024 if path == '/api/admin/save' else 65536
            if length < 0 or length > max_length or self.headers.get("Content-Type", "").split(";")[0] != "application/json":
                self.send_json({"message": "Подборка слишком большая или имеет неверный формат (до 8 МБ)." if path == '/api/admin/save' else "Не удалось прочитать параметры запуска."}, 400)
                return
            data = json.loads(self.rfile.read(length) or b"{}")
            if path == '/api/admin/save':
                with self.server.job.lock:
                    if self.server.job.status in {'running', 'stopping'}:
                        raise RuntimeError('Дождитесь завершения парсинга перед сохранением правок.')
                    self.send_json(self.server.content.save(data))
            elif path == "/api/start":
                self.send_json(self.server.job.start(data), 202)
            elif path == "/api/stop":
                self.send_json(self.server.job.stop())
            elif path == "/api/open-folder":
                self.server.job.output_dir.mkdir(parents=True, exist_ok=True)
                if os.name == "nt":
                    os.startfile(self.server.job.output_dir)
                else:
                    webbrowser.open(self.server.job.output_dir.as_uri())
                self.send_json({"message": "Папка результатов открыта."})
            else:
                self.send_error(404)
        except FormError as error:
            self.send_json({"field": error.field, "message": str(error)}, 400)
        except (ValueError, json.JSONDecodeError) as error:
            self.send_json({"message": str(error) if self.request_path().startswith('/api/admin/') else "Не удалось прочитать параметры запуска."}, 400)
        except RuntimeError as error:
            self.send_json({"message": str(error)}, 409)
        except OSError:
            self.send_json({"message": "Не удалось выполнить действие. Проверьте доступ к Python и папке проекта."}, 500)


def main(admin_default=False):
    parser = argparse.ArgumentParser(description="Панель парсера KinoDrop")
    parser.add_argument("--port", type=int, default=0, help="Порт панели; по умолчанию свободный")
    parser.add_argument("--no-browser", action="store_true", help="Не открывать браузер автоматически")
    parser.add_argument("--admin", action="store_true", default=admin_default, help="Открыть редактор тегов и витрины фильмов")
    parser.add_argument('--series', action='store_true', help='Открыть панель сразу в режиме сериалов')
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT_DIR)
    parser.add_argument("--public-origin", help="HTTPS-адрес за локальным прокси Caddy")
    parser.add_argument("--frontend-origin", help="Разрешённый HTTPS-адрес GitHub Pages для API аккаунтов")
    parser.add_argument('--devtunnel-port', type=int, help=argparse.SUPPRESS)
    args = parser.parse_args()
    with PanelServer(("127.0.0.1", args.port), args.output_dir, public_origin=args.public_origin,
                     frontend_origin=args.frontend_origin, devtunnel_port=args.devtunnel_port) as server:
        address = (server.public_origin or f"http://127.0.0.1:{server.server_port}") + '/' + ('?kind=series' if args.series else 'admin/' if args.admin else '')
        print(f"{'Админ-панель' if args.admin else 'Панель парсера'}: {address}", flush=True)
        print("Чтобы закрыть панель, остановите запуск в VS Code или нажмите Ctrl+C в терминале.", flush=True)
        if not args.no_browser and not server.public_origin:
            webbrowser.open(address)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.job.stop()


if __name__ == "__main__":
    main()
