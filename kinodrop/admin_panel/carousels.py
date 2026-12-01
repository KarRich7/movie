"""Curated collections for the movie, series and game discovery pages."""
import copy
from datetime import date
import hashlib
import json
import math
from pathlib import Path
import re
from urllib.parse import unquote, urljoin, urlsplit

from movie_parser import render
from admin_panel.episodes import catalog_episodes, flatten_seasons, validate_seasons


PAGES = {'movies': 'Фильмы', 'series': 'Сериалы', 'games': 'Игры'}
TITLES = {
    'movies': ('Новинки', 'Скоро в кино', 'Фильм дня'),
    'series': ('Новинки', 'Скоро выйдут', 'Сериал дня'),
    'games': ('Новинки', 'Скоро выйдут', 'Игра дня'),
}
SLOTS = ('new', 'soon', 'day')
DISCOVER_DATA = re.compile(r'<script\b[^>]*\bid="discover-data"[^>]*>(.*?)</script>', re.S)


def site_media(value, output):
    value = render.media_url(value, output)
    prefix = Path(output).relative_to(render.PROJECT_DIR).as_posix() + '/'
    return urljoin(prefix, value) if value else ''


def discovery_data(page):
    paths = [render.PROJECT_DIR / f'{page}.html']
    if page == 'games':
        # The public games route can be disabled while the editor keeps its saved references.
        paths.append(render.PROJECT_DIR / 'tools' / 'archived-pages' / 'games.html.in')
    for path in paths:
        if path.is_file():
            match = DISCOVER_DATA.search(path.read_text(encoding='utf-8-sig'))
            if match:
                return json.loads(match.group(1))
    raise ValueError(f'Не найдены данные каталога «{PAGES[page]}».')


def library(output):
    """Stable references use film IDs, TVmaze IDs or Steam application IDs."""
    output = Path(output)
    prefix = output.relative_to(render.PROJECT_DIR).as_posix() + '/'
    result = {page: [] for page in PAGES}
    for movie in render.load_movies(output):
        title = render.clean_movie_title(movie.get('title'))
        if not title or title.casefold() in {'не найдено', '404. страница не найдена', 'страница не найдена'}:
            continue
        result['movies'].append({
            'sourceId': 'movie:' + str(movie['id']), 'title': title, 'year': str(movie.get('year') or ''),
            'genres': str(movie.get('genre') or ''), 'rating': render.movie_rating(movie)[0],
            'image': site_media(next(iter(movie.get('gallery') or []), '') or movie.get('poster'), output),
            'poster': site_media(movie.get('poster'), output), 'href': prefix + f"film_{movie['id']}.html",
            'trailer': site_media(movie.get('trailer'), output),
        })
    for page in ('series', 'games'):
        data = discovery_data(page)
        hub = {entry['item']: entry for entry in data.get('episodeHub', {}).get('shows', [])}
        games = {entry['item']: entry for entry in data.get('gameHub', {}).get('games', [])}
        for index, item in enumerate(data['items']):
            title, year, genres, rating, href, poster = item[:6]
            info = hub.get(index, {}) if page == 'series' else games.get(index, {})
            if page == 'games':
                appid = re.search(r'/apps/(\d+)/', poster)
                key = str(info.get('appid') or (appid.group(1) if appid else hashlib.sha1(title.encode()).hexdigest()[:12]))
                image = info.get('backdrop') or poster.replace('library_600x900', 'header')
                href = info.get('detailHref') or (href if href != '#' else 'game.html?id=' + key)
                source_id = 'game:' + key
            else:
                source_id = 'series:' + str(info.get('id') or hashlib.sha1(title.encode()).hexdigest()[:12])
                image = info.get('art') or poster
                href = info.get('url') or (href if href != '#' else '')
            result[page].append({'sourceId': source_id, 'title': title, 'year': str(year), 'genres': genres,
                                 'rating': render.rating_number(rating), 'image': image, 'poster': poster, 'href': href,
                                 'catalogIndex': index, 'trailer': info.get('trailer', '')})
            if page == 'series':
                result[page][-1].update({'episodes': catalog_episodes(info.get('episodes', []), source_id, lambda value: value),
                                         'episodeSource': 'TVmaze', 'episodeSourceUrl': info.get('url', '')})
    from movie_parser.series_store import catalog_entries, load_series
    saved_series = {item['id']: item for item in load_series(output)}
    for entry in catalog_entries(output):
        item = saved_series[entry['id']]
        existing = next((row for row in result['series'] if entry.get('tvmazeId') and row['sourceId'] == 'series:' + str(entry['tvmazeId'])), None)
        parsed = {'sourceId': 'parsed-series:' + entry['id'], 'title': entry['title'], 'year': entry['year'],
                  'genres': ', '.join(entry['genres']), 'rating': entry['rating'], 'poster': entry['poster'],
                  'image': site_media(item.get('backdrop'), output) or entry['poster'], 'href': entry['href'], 'trailer': '',
                  'tvmazeId': entry.get('tvmazeId')}
        episodes = item.get('episodes', [])
        sources = item.get('sources', {})
        episode_source = (sources.get('episodeRatings') or sources.get('episodes')
                          or next((episode['ratingSource'] for episode in episodes if episode.get('ratingSource')), 'TVmaze'))
        episode_source_url = next((episode['url'] for episode in episodes
                                   if episode.get('url') and (episode_source != 'IMDb' or 'imdb.com/' in episode['url'])), '')
        parsed.update({'episodes': catalog_episodes(episodes, parsed['sourceId'], lambda value: site_media(value, output)),
                       'episodeSource': episode_source, 'episodeSourceUrl': episode_source_url, 'network': item.get('network', '')})
        if existing:
            # Preserve references already saved in curated collections.
            existing.update({**parsed, 'sourceId': existing['sourceId']})
        else:
            result['series'].append(parsed)
    return result


def defaults(pool):
    pages = {}
    for page in PAGES:
        recent = sorted(pool[page], key=lambda item: item['year'], reverse=True)[:8]
        if page == 'series':
            # New seasons already featured on the episode page come first.
            spotlight = {'series:44776', 'series:44458', 'series:44778'}
            recent = [item for item in pool[page] if item['sourceId'] in spotlight]
        elif page == 'games':
            recent = [next(item for item in pool[page] if item['sourceId'] == 'game:' + key) for key in ('1245620', '1086940', '1174180')]
        pages[page] = {slot: {'title': TITLES[page][index], 'description': '',
                             'enabled': slot != 'day', 'interval': 0, 'items': [{'sourceId': item['sourceId']} for item in (recent if slot == 'new' else [])]}
                       for index, slot in enumerate(SLOTS)}
    return {'version': 1, 'pages': pages, 'catalogPages': {
        key: {'title': PAGES[key], 'intro': '', 'showcase': True} for key in ('movies', 'series')
    }}


def read_settings(output, pool=None):
    settings = defaults(pool if pool is not None else library(output))
    path = Path(output) / 'carousel-settings.json'
    if path.exists():
        saved = json.loads(path.read_text(encoding='utf-8'))
        for page in PAGES:
            for slot in SLOTS:
                if slot in saved.get('pages', {}).get(page, {}):
                    settings['pages'][page][slot] = saved['pages'][page][slot]
        for page, defaults_for_page in settings['catalogPages'].items():
            defaults_for_page.update(saved.get('catalogPages', {}).get(page, {}))
    return settings


def text_field(value, limit, label, required=False):
    if not isinstance(value, str) or len(value) > limit or required and not value.strip():
        raise ValueError(f'{label}: ' + (f'от 1 до {limit} символов.' if required else f'до {limit} символов.'))
    return value.strip()


def validate_url(value):
    value = text_field(value, 2000, 'Адрес')
    if not value:
        return ''
    parsed = urlsplit(value)
    if parsed.scheme in {'http', 'https'} and parsed.netloc and not re.search(r'[\x00-\x20\\]', value):
        return value
    decoded = unquote(value).replace('\\', '/')
    if parsed.scheme or parsed.netloc or decoded.startswith('/') or ':' in decoded or any(part in {'.', '..'} for part in decoded.split('/')) or re.search(r'[\x00-\x1f]', decoded):
        raise ValueError('Используйте ссылку http/https или путь относительно корня сайта без ../.')
    return value


def validate_collection(value, entries):
    if not isinstance(value, dict):
        raise ValueError('Проверьте настройки карусели.')
    title = text_field(value.get('title'), 60, 'Название карусели', True)
    description = text_field(value.get('description', ''), 180, 'Подпись')
    enabled = value.get('enabled')
    interval = value.get('interval', 0)
    if not isinstance(enabled, bool) or isinstance(interval, bool) or not isinstance(interval, int) or interval != 0 and not 3 <= interval <= 60:
        raise ValueError('Автопрокрутка: 0 или от 3 до 60 секунд. Проверьте переключатель видимости.')
    raw = value.get('items')
    if not isinstance(raw, list) or len(raw) > 24:
        raise ValueError('В карусель можно добавить до 24 карточек.')
    items, seen = [], set()
    known = {entry['sourceId'] for entry in entries}
    for item in raw:
        if not isinstance(item, dict):
            raise ValueError('Проверьте карточки карусели.')
        source_id = text_field(item.get('sourceId', ''), 100, 'ID карточки')
        if source_id and (source_id not in known or source_id in seen):
            raise ValueError('Выберите карточку из каталога этой страницы без повторов.')
        seen.add(source_id) if source_id else None
        fields = {key: text_field(item.get(key, ''), limit, label, key == 'title' and not source_id)
                  for key, limit, label in [('title', 140, 'Заголовок'), ('year', 4, 'Год'), ('genres', 200, 'Жанры'), ('note', 300, 'Текст') , ('releaseDate', 10, 'Дата выхода')]}
        if fields['year'] and not re.fullmatch(r'[0-9]{4}', fields['year']):
            raise ValueError('Укажите год четырьмя цифрами.')
        if fields['releaseDate']:
            try:
                if date.fromisoformat(fields['releaseDate']).isoformat() != fields['releaseDate']:
                    raise ValueError
            except ValueError:
                raise ValueError('Укажите дату выхода в формате ГГГГ-ММ-ДД.') from None
        rating = item.get('rating')
        if rating is None or rating == '':
            rating = None
        else:
            try:
                if isinstance(rating, bool):
                    raise ValueError
                rating = float(str(rating).replace(',', '.'))
            except (TypeError, ValueError):
                raise ValueError('Оценка должна быть от 0 до 10.') from None
            if not math.isfinite(rating) or not 0 <= rating <= 10:
                raise ValueError('Оценка должна быть от 0 до 10.')
        trailers = None
        if 'trailers' in item:
            if not isinstance(item['trailers'], list) or len(item['trailers']) > 8:
                raise ValueError('Можно добавить до 8 трейлеров к одной карточке.')
            trailers = []
            for clip in item['trailers']:
                if not isinstance(clip, dict):
                    raise ValueError('Проверьте список трейлеров.')
                src = validate_url(clip.get('src', ''))
                if not src:
                    raise ValueError('Загрузите файл или укажите ссылку для каждого трейлера.')
                trailers.append({'src': src, 'title': text_field(clip.get('title', ''), 100, 'Название трейлера')})
        items.append({'sourceId': source_id, **fields, 'rating': rating,
                      'image': validate_url(item.get('image', '')), 'href': validate_url(item.get('href', '')),
                      'poster': validate_url(item.get('poster', '')), 'trailer': validate_url(item.get('trailer', '')),
                      **({'trailers': trailers} if trailers is not None else {}),
                      **(validate_seasons(item, text_field, validate_url) if 'seasons' in item else {})})
    return {'title': title, 'description': description, 'enabled': enabled, 'interval': interval, 'items': items}


def publish(output, settings=None, pool=None):
    output = Path(output)
    pool = pool if pool is not None else library(output)
    settings = settings if settings is not None else read_settings(output, pool)
    public = copy.deepcopy(settings)
    for page in PAGES:
        by_id = {entry['sourceId']: entry for entry in pool[page]}
        for slot in SLOTS:
            resolved = []
            for item in settings['pages'][page][slot]['items']:
                original = by_id.get(item.get('sourceId'), {})
                merged = {**original, **{key: value for key, value in item.items() if value is not None and value != ''}}
                if 'trailers' in item:
                    # The ordered list is authoritative, including an empty list.
                    merged['trailer'] = item['trailers'][0]['src'] if item['trailers'] else ''
                if page == 'series' and 'seasons' in item:
                    merged.update({'episodes': flatten_seasons(item), 'manualEpisodes': True,
                                   'episodeSource': item.get('episodeSource') or 'Оценки редакции', 'episodeSourceUrl': ''})
                if slot == 'soon':
                    # A catalog reference may have a rating for an older title
                    # or season. Upcoming collections never inherit that score.
                    merged['rating'] = None
                    merged['year'] = item.get('year') or item.get('releaseDate', '')[:4]
                if merged.get('title'):
                    if page == 'movies' and merged.get('trailer'):
                        trailer = urlsplit(merged['trailer'])
                        path = (render.PROJECT_DIR / unquote(trailer.path)).resolve()
                        if not trailer.scheme and path.is_relative_to(render.PROJECT_DIR):
                            merged['trailerDuration'] = render.mp4_duration(path)
                    resolved.append(merged)
            public['pages'][page][slot]['items'] = resolved
    output.mkdir(parents=True, exist_ok=True)
    render.write_atomic(output / 'carousels.json', json.dumps(public, ensure_ascii=False, allow_nan=False, indent=2))
    render.write_atomic(output / 'carousels-data.js', 'window.KinoDropSavedCarousels = ' + render.script_json(public) + ';\n')


def save(output, data):
    page, slot = data.get('page'), data.get('slot')
    if page not in PAGES or slot not in SLOTS:
        raise ValueError('Выберите страницу и карусель.')
    pool = library(output)
    collection = validate_collection(data.get('carousel'), pool[page])
    settings = read_settings(output, pool)
    settings['pages'][page][slot] = collection
    path = Path(output) / 'carousel-settings.json'
    # Keep defaults dynamic until that particular collection is edited.
    saved = json.loads(path.read_text(encoding='utf-8')) if path.exists() else {'version': 1, 'pages': {}}
    saved['pages'].setdefault(page, {})[slot] = collection
    render.write_atomic(path, json.dumps(saved, ensure_ascii=False, allow_nan=False, indent=2))
    publish(output, settings, pool)


def save_catalog_page(output, data):
    page, fields = data.get('page'), data.get('settings')
    if page not in ('movies', 'series') or not isinstance(fields, dict) or type(fields.get('showcase')) is not bool:
        raise ValueError('Проверьте настройки страницы каталога.')
    saved_settings = {
        'title': text_field(fields.get('title'), 60, 'Заголовок', required=True),
        'intro': text_field(fields.get('intro'), 220, 'Описание'),
        'showcase': fields['showcase'],
    }
    path = Path(output) / 'carousel-settings.json'
    saved = json.loads(path.read_text(encoding='utf-8')) if path.exists() else {'version': 1, 'pages': {}}
    saved.setdefault('catalogPages', {})[page] = saved_settings
    render.write_atomic(path, json.dumps(saved, ensure_ascii=False, allow_nan=False, indent=2))
    publish(output)
