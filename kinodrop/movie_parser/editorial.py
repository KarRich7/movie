"""Manual content overrides kept separate from scraped movie metadata."""
import copy
import hashlib
import json
import math
import re
from pathlib import Path
from urllib.parse import urlsplit


def read_settings(output_dir):
    path = Path(output_dir) / 'editorial.json'
    if not path.exists():
        return {'movies': {}, 'series': {}, 'featured': None}
    data = json.loads(path.read_text(encoding='utf-8'))
    return {'movies': data.get('movies', {}), 'series': data.get('series', {}), 'featured': data.get('featured')}


def apply_series_overrides(items, output_dir):
    settings = read_settings(output_dir)
    return [{**item, **copy.deepcopy(settings['series'].get(str(item['id']), {}))} for item in items]


def series_topics(item):
    if 'topics' in item:
        return item['topics']
    return validate_tags([part.strip().lower() for part in str(item.get('genre') or '').split(',') if part.strip()])


def apply_overrides(movies, output_dir):
    settings = read_settings(output_dir)
    return [{**movie, **copy.deepcopy(settings['movies'].get(str(movie['id']), {}))} for movie in movies]


def validate_tags(value):
    if not isinstance(value, list) or len(value) > 30:
        raise ValueError('Можно добавить до 30 тегов.')
    tags, seen = [], set()
    for label in value:
        if not isinstance(label, str) or not 1 <= len(label.strip()) <= 60:
            raise ValueError('Тег должен содержать от 1 до 60 символов.')
        label = ' '.join(label.split())
        key = label.casefold().replace('ё', 'е')
        if key not in seen:
            seen.add(key)
            tags.append({'id': 'tag-' + hashlib.sha1(key.encode()).hexdigest()[:12], 'label': label})
    return tags


def validate_media(value):
    if not isinstance(value, str) or len(value) > 2000:
        raise ValueError('Проверьте адрес изображения или трейлера.')
    value = value.strip()
    parsed = urlsplit(value)
    if not value:
        return ''
    if parsed.scheme in {'http', 'https'} and parsed.netloc:
        return value
    path = Path(value.replace('\\', '/'))
    if parsed.scheme or parsed.netloc or path.is_absolute() or any(part in {'..', '.'} for part in path.parts) or value.startswith('/'):
        raise ValueError('Используйте загруженный файл или ссылку http/https.')
    if not value.startswith(('assets/', 'trailers/')):
        raise ValueError('Файл должен находиться в assets или trailers.')
    return value


def validate_watch_links(value):
    if not isinstance(value, list) or len(value) > 12:
        raise ValueError('Добавьте до 12 ресурсов для просмотра.')
    result = []
    for item in value:
        if not isinstance(item, dict):
            raise ValueError('Проверьте карточку ресурса.')
        name, address = item.get('name', ''), item.get('url', '')
        if not isinstance(name, str) or not 1 <= len(name.strip()) <= 80 or not isinstance(address, str) or len(address) > 2000:
            raise ValueError('Название ресурса: до 80 символов. Ссылка: до 2000 символов.')
        parsed = urlsplit(address.strip())
        if parsed.scheme not in {'http', 'https'} or not parsed.hostname or parsed.username or parsed.password or any(c.isspace() for c in address.strip()):
            raise ValueError('Укажите прямую ссылку http/https без логина и пароля.')
        result.append({'name': name.strip(), 'url': address.strip(), 'image': validate_media(item.get('image', ''))})
    return result


def validate_featured(value, movie_ids):
    if not isinstance(value, list) or len(value) > 12:
        raise ValueError('В витрине может быть до 12 фильмов.')
    entries, seen = [], set()
    for item in value:
        if not isinstance(item, dict) or str(item.get('film_id')) not in movie_ids:
            raise ValueError('Выберите сохранённый фильм.')
        film_id = str(item['film_id'])
        if film_id in seen:
            raise ValueError('Один фильм можно добавить в витрину только один раз.')
        headline, text = item.get('headline', ''), item.get('text', '')
        if not isinstance(headline, str) or len(headline) > 140 or not isinstance(text, str) or len(text) > 600:
            raise ValueError('Заголовок: до 140 символов. Текст: до 600 символов.')
        year, genres, rating = item.get('year', ''), item.get('genres', ''), item.get('rating')
        if not isinstance(year, str) or year.strip() and not re.fullmatch(r'[0-9]{4}', year.strip()):
            raise ValueError('Укажите год четырьмя цифрами или оставьте поле пустым.')
        if not isinstance(genres, str) or len(genres) > 200:
            raise ValueError('Жанр: до 200 символов.')
        if rating is None or isinstance(rating, str) and not rating.strip():
            rating = None
        else:
            try:
                if isinstance(rating, bool):
                    raise ValueError
                rating = float(str(rating).strip().replace(',', '.'))
            except (ValueError, TypeError):
                raise ValueError('Укажите оценку от 0 до 10, например 8,7.') from None
            if not math.isfinite(rating) or not 0 <= rating <= 10:
                raise ValueError('Оценка должна быть от 0 до 10.')
        entries.append({'film_id': film_id, 'headline': headline.strip(), 'text': text.strip(),
                        'year': year.strip(), 'genres': genres.strip(), 'rating': rating,
                        'poster': validate_media(item.get('poster', '')), 'trailer': validate_media(item.get('trailer', ''))})
        seen.add(film_id)
    return entries
