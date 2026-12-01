"""Import locally captured public Kinopoisk lists and episode indexes."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen

from . import render
from .catalog_media import enrich
from .series_metadata import parse_runtime
from .series_render import build_series_pages
from .series_store import load_series

DATA = Path(__file__).with_name('kinopoisk-catalog-snapshot.json')
EPISODES = Path(__file__).with_name('kinopoisk-episodes-snapshot.json')


def local_poster(row, output):
    kp_id = row['id']
    cover = row.get('cover')
    if cover and ((output / cover).is_file() or (render.PROJECT_DIR / cover).is_file()):
        return cover
    relative = Path('catalog-media') / f'kp-{kp_id}.jpg'
    destination = output / relative
    if destination.is_file():
        return relative.as_posix()
    for route in (f'film_iphone/iphone360_{kp_id}.jpg', f'film_big/{kp_id}.jpg'):
        request = Request('https://st.kp.yandex.net/images/' + route, headers={'User-Agent': 'KinoDrop/1.0 (catalog poster)'})
        try:
            with urlopen(request, timeout=12) as response:
                data = response.read(3_000_001)
        except (URLError, OSError):
            continue
        if data.startswith(b'\xff\xd8\xff') and 8_000 < len(data) <= 3_000_000:
            destination.write_bytes(data)
            return relative.as_posix()
    return ''


def film_record(row, poster):
    return {
        'id': row['id'], 'title': row['title'], 'original_title': row['original'],
        'year': row['year'], 'duration': row['duration'], 'genre': row['genre'], 'country': row['country'],
        'director': row['director'], 'actors': [{'name': name} for name in row['actors']],
        'description': row['description'], 'ratingKP': row['rating'],
        'rating_label': 'Кинопоиск · топ-250' if row['ratingList'] else 'Кинопоиск',
        'poster': poster, 'posters': [poster], 'source_name': 'Кинопоиск',
        'source_url': row['source'], 'watch_kp': row['source'],
    }


def series_record(row, poster, episode_data):
    low, high = parse_runtime(row['duration'])
    return {
        'id': 'kp_' + row['id'], 'kinopoisk_id': row['id'],
        'title': row['title'], 'original_title': row['original'], 'year': row['year'], 'end_year': row['end'],
        'genre': row['genre'], 'country': row['country'], 'description': row['description'],
        'directors': [{'name': name.strip()} for name in row['director'].split(',') if name.strip()],
        'cast': [{'name': name} for name in row['actors']], 'ratingKP': row['rating'],
        'runtime': low if low == high else None, 'runtime_min': low, 'runtime_max': high,
        'rating_label': 'Кинопоиск · топ-250' if row['ratingList'] else 'Кинопоиск',
        'poster': poster, 'backdrop': row.get('backdrop') or poster, 'kinopoisk_url': row['source'],
        'imdb_id': episode_data.get('imdb_id'), 'imdb_url': episode_data.get('imdb_url'),
        'seasons': episode_data['seasons'], 'episodes': episode_data['episodes'],
        'sources': {'metadata': 'Кинопоиск', 'episodes': episode_data.get('provider', 'Кинопоиск'),
                    **({'episodeRatings': 'IMDb'} if episode_data.get('imdb_url') else {})},
    }


def collect(rows, existing, target, make_record, output):
    if len(existing) >= target:
        return
    known = {str(item.get('kinopoisk_id') or item['id']) for item in existing}
    pending = [row for row in rows if row['id'] not in known]
    with ThreadPoolExecutor(max_workers=6) as pool:
        while pending and len(existing) < target:
            remaining = target - len(existing)
            batch, pending = pending[:remaining], pending[remaining:]
            posters = pool.map(lambda row: local_poster(row, output), batch)
            for row, poster in zip(batch, posters):
                if not poster:
                    print(f'Постер недоступен: {row["title"]}', flush=True)
                    continue
                record = make_record(row, poster)
                print(f'Подготовлено: {record["title"]}', flush=True)
                existing.append(record)


def run(movies_count, series_count, output, download_media=False):
    if not output.is_relative_to(render.PROJECT_DIR) or min(movies_count, series_count) < 1:
        raise ValueError('Укажите положительное число и папку вывода внутри проекта.')
    (output / 'catalog-media').mkdir(parents=True, exist_ok=True)
    snapshot = json.loads(DATA.read_text(encoding='utf-8'))
    rows = snapshot['items']
    episode_data = json.loads(EPISODES.read_text(encoding='utf-8'))
    movies, series = render.load_movies(output), load_series(output)
    collect([row for row in rows if row['kind'] == 'film'], movies, movies_count, film_record, output)
    collect([row for row in rows if row['kind'] == 'series'], series, series_count,
            lambda row, poster: series_record(row, poster, episode_data[row['id']]), output)
    if len(movies) < movies_count or len(series) < series_count:
        raise RuntimeError(f'Подготовлено {len(movies)} фильмов и {len(series)} сериалов. Проверьте доступность официальных постеров.')
    for kind, items, make_record in (
        ('film', movies, film_record),
        ('series', series, lambda row, poster: series_record(row, poster, episode_data[row['id']])),
    ):
        covered = [row for row in snapshot.get('coverItems', []) if row['kind'] == kind]
        known = {str(item.get('kinopoisk_id') or item['id']) for item in items}
        pending = [row for row in covered if row['id'] not in known]
        collect(pending, items, len(items) + len(pending), make_record, output)
        known.update(str(item.get('kinopoisk_id') or item['id']) for item in items)
        missing = [row['title'] for row in pending if row['id'] not in known]
        if missing:
            raise RuntimeError('Недоступны постеры: ' + ', '.join(missing))
    enrich(movies, series, output, download=download_media)
    for item in movies:
        render.write_atomic(output / f'film_{item["id"]}.json', json.dumps(item, ensure_ascii=False, indent=2))
    build_series_pages(series, output)
    render.build_pages(movies, render.DEFAULT_TEMPLATE.read_text(encoding='utf-8-sig'), output)
    print(f'В каталоге {len(movies)} фильмов и {len(series)} сериалов.', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--movies', type=int, default=50)
    parser.add_argument('--series', type=int, default=10)
    parser.add_argument('--output-dir', type=Path, default=render.DEFAULT_OUTPUT_DIR)
    parser.add_argument('--download-media', action='store_true', help='Сохранить доступные фото и кадры из опубликованных источников')
    args = parser.parse_args()
    run(args.movies, args.series, args.output_dir.resolve(), args.download_media)


if __name__ == '__main__':
    main()
