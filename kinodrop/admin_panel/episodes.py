"""Episode data for manually curated series on the discovery page."""
from datetime import date
import hashlib
import math
import re
import uuid


def episode_id(key, season, number):
    # Stay inside JavaScript's exact integer range and outside provider IDs.
    return -int(hashlib.sha256(f'{key}:{season}:{number}'.encode()).hexdigest()[:12], 16) - 1


def validate_seasons(item, text_field, validate_url):
    raw = item['seasons']
    if not isinstance(raw, list) or len(raw) > 30:
        raise ValueError('Можно добавить до 30 сезонов к одной карточке.')
    key = item.get('episodeKey') or uuid.uuid4().hex
    if not isinstance(key, str) or not re.fullmatch(r'[a-zA-Z0-9_-]{1,64}', key):
        raise ValueError('Некорректный ключ эпизодов.')

    def integer(value, maximum, label, optional=False):
        if optional and value in (None, ''):
            return None
        if isinstance(value, bool) or not isinstance(value, int) or not 1 <= value <= maximum:
            raise ValueError(f'{label}: целое число от 1 до {maximum}.')
        return value

    result, seen, count = [], set(), 0
    for season in raw:
        if not isinstance(season, dict):
            raise ValueError('Проверьте сезоны.')
        number = integer(season.get('number'), 999, 'Номер сезона')
        if number in seen:
            raise ValueError('Номера сезонов не должны повторяться.')
        seen.add(number)
        rows = season.get('episodes')
        if not isinstance(rows, list) or len(rows) > 200:
            raise ValueError('В одном сезоне может быть до 200 серий.')
        count += len(rows)
        if count > 1000:
            raise ValueError('В одной карточке может быть до 1000 серий.')
        episodes, numbers = [], set()
        for row in rows:
            if not isinstance(row, dict):
                raise ValueError('Проверьте данные серий.')
            episode_number = integer(row.get('number'), 9999, 'Номер серии')
            if episode_number in numbers:
                raise ValueError(f'Сезон {number}: номера серий не должны повторяться.')
            numbers.add(episode_number)
            airdate = text_field(row.get('airdate', ''), 10, 'Дата серии')
            if airdate:
                try:
                    if date.fromisoformat(airdate).isoformat() != airdate:
                        raise ValueError
                except ValueError:
                    raise ValueError('Укажите дату серии в формате ГГГГ-ММ-ДД.') from None
            rating = row.get('rating')
            if rating is None or rating == '':
                rating = None
            else:
                try:
                    if isinstance(rating, bool):
                        raise ValueError
                    rating = float(str(rating).replace(',', '.'))
                    if not math.isfinite(rating) or not 0 <= rating <= 10:
                        raise ValueError
                except (ValueError, TypeError):
                    raise ValueError('Оценка серии должна быть от 0 до 10. Пустое поле — без оценки.') from None
            episodes.append({'number': episode_number,
                             'name': text_field(row.get('name', ''), 160, 'Название серии'),
                             'airdate': airdate, 'rating': rating,
                             'runtime': integer(row.get('runtime'), 600, 'Длительность серии', optional=True),
                             'image': validate_url(row.get('image', '')),
                             'url': validate_url(row.get('url', '')),
                             'synopsis': text_field(row.get('synopsis', ''), 2000, 'Описание серии')})
        result.append({'number': number, 'episodes': sorted(episodes, key=lambda row: row['number'])})
    return {'episodeKey': key, 'seasons': sorted(result, key=lambda season: season['number']),
            'episodeSource': text_field(item.get('episodeSource', ''), 80, 'Источник оценок') or 'Оценки редакции'}


def flatten_seasons(item):
    return [{**row, 'season': season['number'],
             'name': row.get('name') or f"Серия {row['number']}",
             'id': episode_id(item['episodeKey'], season['number'], row['number'])}
            for season in item['seasons'] for row in season['episodes']]


def catalog_episodes(rows, key, media_url):
    """Unify cached homepage and imported provider episode formats."""
    result = []
    for row in rows:
        season, number = row.get('season'), row.get('number')
        if not isinstance(season, int) or not isinstance(number, int) or season < 1 or number < 1:
            continue
        image = row.get('image') or ''
        if isinstance(image, dict):
            image = image.get('original') or image.get('medium') or ''
        rating = row.get('rating')
        if isinstance(rating, dict):
            rating = rating.get('average')
        try:
            rating = float(str(rating).replace(',', '.')) if rating is not None else None
            if rating is not None and (not math.isfinite(rating) or not 0 <= rating <= 10):
                rating = None
        except (TypeError, ValueError):
            rating = None
        ident = row.get('id')
        result.append({'id': ident if isinstance(ident, int) and 0 < ident < 2**53 else episode_id(key, season, number),
                       'season': season, 'number': number, 'name': row.get('name') or f'Серия {number}',
                       'airdate': row.get('airdate') or '', 'airstamp': row.get('airstamp') or '',
                       'rating': rating, 'runtime': row.get('runtime'), 'image': media_url(image),
                       'url': row.get('url') or '', 'synopsis': row.get('synopsis') or row.get('summary') or ''})
    return sorted(result, key=lambda row: (row['season'], row['number']))
