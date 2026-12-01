"""Published routes and the browser setup used by the Linux service."""
import os
from pathlib import PurePosixPath
import re
from urllib.parse import unquote, urlsplit


SITE_PAGES = {
    'index.html', 'landing.html', 'movies.html', 'series.html', 'oscars.html',
    'oscar.html', 'award-collections.html', 'awards.html', 'collection.html',
    'title.html', 'rate-series.html', 'profile.html',
}
SITE_ROOT_FILES = SITE_PAGES | {
    'styles.css', 'script.js', 'oscars.css', 'home-refinement.css',
}
CATALOG_FOLDER = 'страница с оцениванием фильмов'
CATALOG_FILES = {
    'index.html', 'oscar.html', 'catalog.json', 'catalog-data.js', 'carousels.json', 'carousels-data.js',
}
WEB_EXTENSIONS = {
    '.html', '.css', '.js', '.json', '.png', '.jpg', '.jpeg', '.webp', '.avif',
    '.svg', '.ico', '.mp4', '.webm', '.woff', '.woff2', '.glb',
}
MEDIA_FOLDERS = {'assets', 'awards', 'catalog-media', 'trailers'}


def public_file(path):
    if not path.startswith('/site/'):
        return False
    decoded = unquote(path[len('/site/'):])
    parts = decoded.split('/')
    if '\\' in decoded or any(not part or part.startswith('.') for part in parts):
        return False
    name = parts[-1]
    ext = PurePosixPath(name).suffix.lower()
    if len(parts) == 1:
        return name in SITE_ROOT_FILES or bool(re.fullmatch(r'kinodrop-[\w-]+\.(?:css|js)', name))
    if parts[0] in {'assets', 'components'}:
        return ext in WEB_EXTENSIONS - {'.html'}
    if parts[0] != CATALOG_FOLDER:
        return False
    if len(parts) > 2:
        return parts[1] in MEDIA_FOLDERS and ext in WEB_EXTENSIONS - {'.html', '.js', '.json', '.css'}
    return name in CATALOG_FILES or bool(re.fullmatch(
        r'(?:film_\d+|series_(?:(?:kp|tvmaze|tmdb)_\d+|imdb_tt\d+))\.(?:html|mp4)', name))


def route_access(path, method):
    """Classify requests after the edge proxy has authenticated an operator."""
    readable = method in {'GET', 'HEAD'}
    if readable and (path in {'/', '/site/', '/healthz'} or public_file(path)):
        return 'public'
    if path == '/api/series/ratings' and (readable or method == 'POST'):
        return 'public'
    if path.startswith('/api/account/') and method in {'GET', 'POST'}:
        return 'public'
    if readable and (path in {'/admin', '/admin.html'} or path.startswith('/admin/')):
        return 'operator'
    if (method, path) in {
        ('GET', '/api/config'), ('GET', '/api/status'), ('GET', '/api/admin/state'),
        ('POST', '/api/start'), ('POST', '/api/stop'),
        ('POST', '/api/admin/save'), ('POST', '/api/admin/upload'),
    }:
        return 'operator'
    return 'unavailable'


def normalize_origin(origin):
    parsed = urlsplit(origin)
    domain = parsed.hostname or ''
    authority = f'{domain}:{parsed.port}' if parsed.port is not None else domain
    if (parsed.scheme != 'https' or not re.fullmatch(r'[a-z0-9][a-z0-9.-]*', domain)
            or parsed.netloc != authority or parsed.path or parsed.query or parsed.fragment):
        raise ValueError('Укажите HTTPS-адрес публичного сайта без пути, например https://kino.example.org')
    return parsed.geturl()


def open_published_browser():
    from selenium import webdriver
    from selenium.common.exceptions import WebDriverException
    from selenium.webdriver.chrome.service import Service
    options = webdriver.ChromeOptions()
    options.binary_location = os.environ.get('KINODROP_CHROMIUM', '/usr/bin/chromium')
    options.add_argument('--headless=new')
    options.add_argument('--window-size=1280,900')
    service = Service(os.environ.get('KINODROP_CHROMEDRIVER', '/usr/bin/chromedriver'))
    try:
        driver = webdriver.Chrome(options=options, service=service)
        driver.set_page_load_timeout(45)
        return driver
    except WebDriverException as error:
        raise RuntimeError('Chromium не запустился. Проверьте Chromium и ChromeDriver на сервере.') from error
