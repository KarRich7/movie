"""Import TV series from IMDb, with Russian translations from TMDB.

python -m movie_parser.series --url tmdb:1399
python -m movie_parser.series --url tt0944947
"""
import argparse
from datetime import datetime, timezone
import html
import json
import os
from pathlib import Path
import re
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from movie_parser import pars, render
from movie_parser.cast import parse_cast_html
from movie_parser.series_render import build_series_pages
from movie_parser.catalog_media import cache_series_frames, cache_title_images
from movie_parser.series_store import load_series

SOURCES = [
    {'id': 'imdb', 'name': 'IMDb · лучшие сериалы', 'url': 'https://www.imdb.com/chart/toptv/'},
    {'id': 'series-top250', 'name': 'Кинопоиск · ТОП-250 сериалов', 'url': pars.CATEGORIES['series-top250']['url'].replace('{page}', '1')},
    {'id': 'tmdb', 'name': 'Сериалы TMDB', 'url': 'https://www.themoviedb.org/tv?language=ru-RU'},
]


def parse_reference(value):
    raw = str(value or '').strip()
    imdb = re.fullmatch(r'(?:imdb[:_])?(tt[0-9]{7,10})', raw, re.I)
    if imdb:
        return 'imdb', imdb[1].lower()
    match = re.fullmatch(r'(?:(kp|tvmaze|tmdb)[:_])?([1-9][0-9]{0,9})', raw)
    if match:
        return match[1] or 'kp', int(match[2])
    parsed = urlsplit(raw)
    if parsed.scheme in {'http', 'https'} and not parsed.username and not parsed.password:
        if parsed.hostname in {'imdb.com', 'www.imdb.com', 'm.imdb.com'}:
            match = re.fullmatch(r'/title/(tt[0-9]{7,10})(?:/(?:episodes|reference))?/?', parsed.path)
            if match:
                return 'imdb', match[1]
        if parsed.hostname in {'kinopoisk.ru', 'www.kinopoisk.ru'}:
            match = re.fullmatch(r'/(?:series|film)/([1-9][0-9]{0,9})/?', parsed.path)
            if match:
                return 'kp', int(match[1])
        if parsed.hostname in {'tvmaze.com', 'www.tvmaze.com'}:
            match = re.fullmatch(r'/shows/([1-9][0-9]{0,9})(?:/[^/]*)?/?', parsed.path)
            if match:
                return 'tvmaze', int(match[1])
        if parsed.hostname in {'themoviedb.org', 'www.themoviedb.org'}:
            match = re.fullmatch(r'/tv/([1-9][0-9]{0,9})(?:-[^/]*)?/?', parsed.path)
            if match:
                return 'tmdb', int(match[1])
    raise ValueError('Укажите ссылку IMDb или ID вида tt0944947. Также поддерживаются Кинопоиск и TMDB.')


def plain(value):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', str(value or '')))).strip()


def normalized(value):
    return re.sub(r'[^\w]+', '', plain(value).casefold().replace('ё', 'е'))


def api_json(path):
    """Only the public TVmaze host; bounded requests and retries for 429/5xx."""
    request = Request('https://api.tvmaze.com' + path, headers={'User-Agent': 'KinoDrop/1.0 (local series catalog)', 'Accept': 'application/json'})
    for attempt in range(3):
        try:
            with urlopen(request, timeout=15) as response:
                return json.load(response)
        except HTTPError as error:
            code = error.code
            error.close()
            if code == 404:
                return None
            if code not in {429, 500, 502, 503, 504} or attempt == 2:
                raise RuntimeError(f'TVmaze вернул HTTP {code}. Повторите запуск позже.') from error
            time.sleep(2 * (attempt + 1))
        except (URLError, TimeoutError, OSError) as error:
            if attempt == 2:
                raise RuntimeError('Не удалось связаться с TVmaze. Проверьте подключение и повторите запуск.') from error
            time.sleep(attempt + 1)
    raise RuntimeError('TVmaze недоступен.')


def match_tvmaze(item, search=api_json):
    """Never silently select a fuzzy match or a remake with the same name."""
    if item.get('imdb_id'):
        found = search('/lookup/shows?imdb=' + quote(item['imdb_id']))
        if found:
            return found['id']
    title = item.get('original_title') or item['title']
    candidates = [entry['show'] for entry in (search('/search/shows?q=' + quote(title)) or [])
                  if normalized(entry['show'].get('name')) == normalized(title)]
    if item.get('year'):
        candidates = [show for show in candidates if str(show.get('premiered') or '')[:4] == str(item['year'])[:4]]
    return candidates[0]['id'] if len(candidates) == 1 else None


def fetch_tvmaze(show_id, fetch=api_json):
    show = fetch(f'/shows/{show_id}?embed=cast')
    if not show:
        raise ValueError(f'Сериал TVmaze {show_id} не найден.')
    episodes = fetch(f'/shows/{show_id}/episodes?specials=1')
    seasons = fetch(f'/shows/{show_id}/seasons')
    if episodes is None or seasons is None:
        raise RuntimeError('TVmaze не вернул сезоны или эпизоды. Прежние данные сохранены.')
    country = (show.get('network') or show.get('webChannel') or {}).get('country') or {}
    image = show.get('image') or {}
    cast = []
    for entry in show.get('_embedded', {}).get('cast', []):
        person = entry.get('person') or {}
        cast.append({'name': person.get('name') or '', 'image': (person.get('image') or {}).get('medium') or ''})
    result = {'id': f'tvmaze_{show_id}', 'tvmaze_id': int(show_id), 'title': show['name'],
        'original_title': show['name'], 'year': str(show.get('premiered') or '')[:4],
        'description': plain(show.get('summary')), 'genre': ', '.join(show.get('genres') or []),
        'country': country.get('name') or '', 'network': (show.get('network') or show.get('webChannel') or {}).get('name') or '',
        'status': {'Running': 'Выходит', 'Ended': 'Завершён', 'To Be Determined': 'Статус уточняется', 'In Development': 'В разработке'}.get(show.get('status'), show.get('status') or ''),
        'poster': image.get('original') or image.get('medium') or '', 'cast': cast,
        'ratingTVmaze': render.rating_number((show.get('rating') or {}).get('average')),
        'tvmaze_url': show.get('url') or f'https://www.tvmaze.com/shows/{show_id}',
        'imdb_id': (show.get('externals') or {}).get('imdb'),
        'seasons': [{'number': int(season['number']), 'premiere': season.get('premiereDate'),
                     'end': season.get('endDate'), 'episode_count': season.get('episodeOrder')} for season in seasons],
        'episodes': [], 'sources': {'metadata': 'TVmaze', 'episodes': 'TVmaze', 'license': 'CC BY-SA'}}
    for episode in episodes:
        if not isinstance(episode.get('season'), int) or not episode.get('id'):
            continue
        result['episodes'].append({'id': episode['id'], 'season': episode['season'], 'number': episode.get('number'),
            'name': episode.get('name') or 'Без названия', 'airdate': episode.get('airdate') or '',
            'airstamp': episode.get('airstamp'), 'runtime': episode.get('runtime'),
            'image': episode.get('image'), 'rating': episode.get('rating') or {},
            'summary': plain(episode.get('summary')), 'url': episode.get('url') or f"https://www.tvmaze.com/episodes/{episode['id']}"})
    for episode in result['episodes']:
        if episode.get('image'):
            result['backdrop'] = episode['image'].get('original') or episode['image'].get('medium') or ''
            break
    return result


def open_browser():
    if os.environ.get('KINODROP_HOST_CHROMIUM') == '1':
        from movie_parser.hosting import open_published_browser
        return open_published_browser()
    try:
        import undetected_chromedriver as uc
    except ImportError as error:
        raise RuntimeError('Для Кинопоиска установите зависимости: python -m pip install -r movie_parser/requirements.txt') from error
    options = uc.ChromeOptions()
    options.add_argument('--no-first-run')
    version = pars.get_installed_chrome_version()
    class SeriesChrome(uc.Chrome):
        def __del__(self):
            # uc may close the same Windows handle again during shutdown.
            try:
                super().__del__()
            except OSError:
                pass
    driver = SeriesChrome(options=options, **({'version_main': version} if version else {}))
    driver.set_page_load_timeout(45)
    return driver


KP_SNAPSHOT = r"""
const schemas = [];
for (const node of document.querySelectorAll('script[type="application/ld+json"]')) {
  try { const parsed = JSON.parse(node.textContent); for (const item of (Array.isArray(parsed) ? parsed : [parsed])) schemas.push(...(item['@graph'] || [item])); } catch {}
}
const series = schemas.find(item => [].concat(item['@type'] || []).includes('TVSeries'));
const movie = schemas.find(item => [].concat(item['@type'] || []).includes('Movie'));
const meta = name => document.querySelector(`meta[property="${name}"]`)?.content || '';
const fact = label => {
  const node = [...document.querySelectorAll('div')].find(el => el.children.length === 0 && el.textContent.trim() === label);
  return node?.nextElementSibling?.textContent?.trim() || '';
};
const factPeople = label => {const node=[...document.querySelectorAll('div')].find(el=>el.children.length===0&&el.textContent.trim().replaceAll('ё','е')===label);return [...(node?.nextElementSibling?.querySelectorAll('a[href*="/name/"]')||[])].map(a=>({name:a.textContent.trim(),url:a.href,kinopoisk_id:a.href.match(/\/name\/(\d+)/)?.[1]}));};
return {title: document.querySelector('h1')?.textContent || '', schema: series || {}, isMovie: !!movie && !series,
  original: document.querySelector('[data-tid="original-title"], [class*="originalTitle"]')?.textContent || '',
  description: meta('og:description'), poster: meta('og:image'),
  year: fact('Год производства'), genre: fact('Жанр'), country: fact('Страна'), age: fact('Возраст'), runtime: fact('Время серии'), directors:factPeople('Режиссер'),
  rating: document.querySelector('[class*="film-rating-value"]')?.textContent || '',
  imdb: [...document.querySelectorAll('a[href]')].map(a => a.href).find(url => /imdb\.com\/title\/tt\d+/.test(url)) || ''};
"""


def fetch_kinopoisk(driver, kp_id):
    from selenium.webdriver.support.ui import WebDriverWait
    driver.get(f'https://www.kinopoisk.ru/series/{kp_id}/')
    pars.check_kinopoisk_verification(driver)
    try:
        WebDriverWait(driver, 20).until(lambda current: current.execute_script('return !!document.querySelector("h1")'))
    except Exception as error:
        pars.check_kinopoisk_verification(driver)
        raise RuntimeError('Кинопоиск не открыл карточку. Проверьте окно Chrome и повторите запуск.') from error
    snapshot = driver.execute_script(KP_SNAPSHOT)
    schema = snapshot.get('schema') or {}
    if snapshot.get('isMovie'):
        raise ValueError('Этот ID относится к фильму. Выберите «Фильмы» или укажите ID сериала.')
    title = plain(schema.get('name') or snapshot.get('title'))
    if not title or re.search(r'капч|доступ ограничен|подтвердите|страница не найдена|^ой[!,. ]|^404', title, re.I):
        raise RuntimeError('Кинопоиск показал проверку или ошибку. Проверьте страницу в Chrome и повторите запуск.')
    title = re.sub(r'\s*\((?:сериал|мини-сериал|мультсериал|\d{4})[^)]*\).*$', '', title, flags=re.I).strip()
    year = re.search(r'(?:19|20)\d{2}', str(snapshot.get('year') or schema.get('datePublished') or snapshot.get('title')))
    genres = schema.get('genre') or snapshot.get('genre') or ''
    if isinstance(genres, list):
        genres = ', '.join(genres)
    poster = schema.get('image') or snapshot.get('poster') or ''
    if isinstance(poster, dict):
        poster = poster.get('url') or ''
    rating = (schema.get('aggregateRating') or {}).get('ratingValue') or snapshot.get('rating')
    from movie_parser.series_metadata import parse_runtime
    low,high=parse_runtime(snapshot.get('runtime') or schema.get('timeRequired') or schema.get('duration'))
    end_year=re.search(r'(?:19|20)\d{2}\s*[–—-]\s*((?:19|20)\d{2})',snapshot.get('title') or '')
    imdb = re.search(r'tt\d+', snapshot.get('imdb') or '')
    cast = [{'name': name, 'kinopoisk_id': person_id, 'image': pars.get_actor_image_url(name, person_id) if person_id else ''}
            for name, person_id in parse_cast_html(driver.page_source)]
    return {'id': f'kp_{kp_id}', 'kinopoisk_id': str(kp_id), 'title': title,
        'original_title': plain(snapshot.get('original') or schema.get('alternateName')),
        'description': plain(schema.get('description') or snapshot.get('description')),
        'year': year[0] if year else '', 'genre': plain(genres), 'country': plain(snapshot.get('country')),
        'age': plain(snapshot.get('age') or schema.get('contentRating')),
        'runtime':low if low==high else None,'runtime_min':low,'runtime_max':high,
        'runtime_range':f'{low}–{high} мин' if low and low!=high else f'{low} мин' if low else '',
        'end_year':end_year[1] if end_year else '', 'status':'Завершён' if end_year else '',
        'episode_count':schema.get('numberOfEpisodes'),
        'poster': pars.make_highres_url(poster), 'ratingKP': render.rating_number(rating),
        'cast': cast, 'directors':snapshot.get('directors') or [], 'kinopoisk_url': f'https://www.kinopoisk.ru/series/{kp_id}/',
        'imdb_id': imdb[0] if imdb else None, 'sources': {'metadata': 'Кинопоиск'}}


def merge_show(fresh, saved):
    """Keep local IDs and fields edited by the user when either source refreshes."""
    existing = next((item for item in saved if item['id'] == fresh['id']
        or fresh.get('kinopoisk_id') and item.get('kinopoisk_id') == fresh['kinopoisk_id']
        or fresh.get('tvmaze_id') and item.get('tvmaze_id') == fresh['tvmaze_id']
        or fresh.get('tmdb_id') and item.get('tmdb_id') == fresh['tmdb_id']
        or fresh.get('imdb_id') and item.get('imdb_id') == fresh['imdb_id']), {})
    result = {**existing, **fresh}
    result['sources'] = {**existing.get('sources', {}), **fresh.get('sources', {})}
    if existing:
        result['id'] = existing['id']
        for field in ('directors','credits_source','studios','studio_related','network','network_url',
                      'poster','gallery','backdrop','trailer_local','trailer_url','trailer_page'):
            if not result.get(field) and existing.get(field):result[field]=existing[field]
        prior_episodes = {(e.get('season'), e.get('number')):e for e in existing.get('episodes',[]) if e.get('number') is not None}
        for episode in result.get('episodes',[]):
            previous = prior_episodes.get((episode.get('season'),episode.get('number')))
            if previous:
                episode['id'] = previous['id']
                for field in ('image', 'stills'):
                    if not episode.get(field) and previous.get(field):
                        episode[field] = previous[field]
                if (episode.get('rating') or {}).get('average') is None and (previous.get('rating') or {}).get('average') is not None:
                    episode.update(rating=previous['rating'], ratingSource=previous.get('ratingSource'),
                                   rating_url=previous.get('rating_url'))
        if fresh.get('sources', {}).get('metadata') == 'TVmaze' and existing.get('kinopoisk_id'):
            result['sources']['metadata'] = 'Кинопоиск'
            for field in ('title', 'description', 'genre', 'country', 'age', 'poster', 'cast'):
                if existing.get(field):
                    result[field] = existing[field]
    now = datetime.now(timezone.utc).isoformat()
    result['parsed_at'] = existing.get('parsed_at') or now
    result['updated_at'] = now
    return result


def fetch_kinopoisk_extras(driver, item):
    from movie_parser.awards import parse_awards_text
    kp_id = item.get('kinopoisk_id')
    if not kp_id:
        return
    for suffix in ('awards', 'stills'):
        print(f'🔍 Кинопоиск: {"награды" if suffix == "awards" else "кадры"}', flush=True)
        try:
            driver.get(f'https://www.kinopoisk.ru/film/{kp_id}/{suffix}/')
            from selenium.webdriver.support.ui import WebDriverWait
            WebDriverWait(driver,10).until(lambda d: d.execute_script('return document.readyState !== "loading"'))
            if suffix == 'awards':
                awards = parse_awards_text(driver.find_element('tag name','body').text, (item['title'],item.get('original_title')))
                if awards:
                    item['awards'] = awards
            else:
                images = driver.execute_script('return [...document.querySelectorAll(\'a[href*="/picture/"] img\')].map(img=>img.src||img.dataset.src).filter(Boolean)')
                images = list(dict.fromkeys(pars.make_highres_url(image.split(' ')[0]) for image in images if 'kinopoisk-image' in image))[:24]
                if images:
                    item['gallery'] = images
        except Exception as error:
            print(f'⚠️ Не удалось дополнить {suffix}: {type(error).__name__}', flush=True)


def scrape_series(*, reference=None, source='imdb', count=10, start_page=1,
                  force=False, output_dir=render.DEFAULT_OUTPUT_DIR, enrich=True):
    if count < 1 or start_page < 1:
        raise ValueError('Количество и начальная страница должны быть больше 0.')
    output = Path(output_dir).resolve()
    saved = load_series(output)
    driver = None
    completed = []
    try:
        if reference:
            references = [parse_reference(reference)]
        elif source == 'imdb':
            from movie_parser.imdb_series import chart
            driver = open_browser()
            references = chart(driver, count, start_page)
        elif source == 'tmdb':
            from movie_parser.tmdb_series import visit
            driver = open_browser()
            references = []
            page = start_page
            while len(references) < count:
                visit(driver, f'/tv?language=ru-RU&page={page}')
                from selenium.webdriver.support.ui import WebDriverWait
                WebDriverWait(driver,12).until(lambda d:d.execute_script('return !!document.querySelector(".card.style_1 h2 a")'))
                numbers = driver.execute_script('return [...document.querySelectorAll(".card.style_1 h2 a")].map(a=>a.getAttribute("href").match(/\\/tv\\/(\\d+)/)?.[1]).filter(Boolean)')
                fresh_refs = [('tmdb',int(n)) for n in dict.fromkeys(numbers) if ('tmdb',int(n)) not in references]
                if not fresh_refs:
                    break
                references.extend(fresh_refs)
                page += 1
            references = references[:count]
        elif source == 'tvmaze':
            references = []
            page = start_page - 1
            while len(references) < count:
                print(f'🔍 Загружаем страницу каталога TVmaze: {page + 1}', flush=True)
                shows = api_json(f'/shows?page={page}')
                if not shows:
                    break
                references.extend(('tvmaze', show['id']) for show in shows)
                page += 1
            references = references[:count]
        else:
            print('⏳ Открываем Chrome для списка Кинопоиска…', flush=True)
            driver = open_browser()
            links = pars.collect_category_movie_urls(driver, source, count=count, start_page=start_page)
            references = [parse_reference(link) for link in links]
        if not references:
            raise RuntimeError('В выбранном источнике не найдено сериалов.')
        for index, (provider, number) in enumerate(references, 1):
            print(f'🎬 [{index}/{len(references)}] Сериал {provider}:{number}', flush=True)
            field = {'kp':'kinopoisk_id','tvmaze':'tvmaze_id','tmdb':'tmdb_id','imdb':'imdb_id'}[provider]
            old = next((item for item in saved if str(item.get(field)) == str(number)), None)
            try:
                if old and not force:
                    print('⚡ Данные найдены в JSON. Обновляем страницу без повторной загрузки.', flush=True)
                    item = old
                else:
                    from movie_parser.tmdb_series import fetch_show, match_show, enrich_best_stills
                    if driver is None:
                        print('⏳ Открываем Chrome…', flush=True)
                        driver = open_browser()
                    if provider == 'imdb':
                        from movie_parser import imdb_series
                        fresh = imdb_series.fetch_show(driver, number, output)
                        if not old:
                            matches = [entry for entry in saved if normalized(entry.get('original_title')) == normalized(fresh['original_title'])
                                       and str(entry.get('year')) == fresh['year']]
                            old = matches[0] if len(matches) == 1 else None
                        imdb_series.localize(fresh, old or {})
                        if old:
                            fresh['id'] = old['id']
                        tmdb_id = None
                    elif provider == 'kp':
                        from movie_parser import imdb_series, kp_series
                        fresh = fetch_kinopoisk(driver, number)
                        print('🔍 Кинопоиск: сезоны и серии',flush=True)
                        kp_series.fetch_episodes(driver,fresh)
                        tmdb_id = None
                        if enrich:
                            try:
                                imdb_id = imdb_series.match_show(driver, {**(old or {}), **fresh,
                                    'imdb_id': fresh.get('imdb_id') or (old or {}).get('imdb_id')})
                                if imdb_id:
                                    extra = imdb_series.fetch_show(driver, imdb_id, output)
                                    kp_series.merge_imdb(fresh, extra)
                            except RuntimeError as error:
                                print(f'⚠️ Дополнение IMDb недоступно: {error}. Сезоны Кинопоиска сохранены.', flush=True)
                    elif provider == 'tmdb':
                        fresh, tmdb_id = {}, number
                    else:
                        # Old TVmaze references remain valid for saved projects.
                        fresh = old or fetch_tvmaze(number)
                        tmdb_id = match_show(driver, fresh)
                    if tmdb_id and (enrich or provider == 'tmdb'):
                        try:
                            extra = fetch_show(driver, tmdb_id)
                            enrich_best_stills(driver, extra)
                        except RuntimeError as error:
                            if provider != 'kp':raise
                            print(f'⚠️ Дополнение TMDB недоступно: {error}. Данные Кинопоиска сохранены.',flush=True)
                            extra = None
                        if provider == 'kp' and extra:
                            fresh=kp_series.supplement(fresh,extra)
                        elif extra:
                            for name in ('title','original_title','description','year','genre','country','poster','cast'):
                                if fresh.get(name):extra[name] = fresh[name]
                            fresh = {**fresh, **extra, 'id':fresh.get('id') or extra['id']}
                    elif enrich and provider not in {'kp', 'imdb'}:
                        print('⚠️ Точное совпадение TMDB не найдено. Укажите прямую ссылку TMDB.', flush=True)
                    if provider != 'imdb' and fresh.get('kinopoisk_id'):
                        fetch_kinopoisk_extras(driver, fresh)
                    item = merge_show(fresh, saved)
                    if provider == 'kp':
                        from movie_parser.kp_trailers import cache_kinopoisk_trailer
                        print('🔍 Кинопоиск: трейлер сериала', flush=True)
                        page, trailer = cache_kinopoisk_trailer(driver, 'series', number, output, item.get('trailer_page'))
                        if page:
                            item['trailer_page'] = page
                        if trailer:
                            item['trailer_local'] = trailer
                    cache_title_images(item, output, 'cast')
                    cache_series_frames(item, output, download=True)
                saved = [entry for entry in saved if entry['id'] != item['id']] + [item]
                build_series_pages(saved, output, requested={item['id']})
                completed.append(item)
                print(f"✅ Сохранён сериал: {item['title']}", flush=True)
            except (ValueError, RuntimeError, OSError) as error:
                print(f'❌ Не удалось получить сериал {provider}:{number}: {error}', flush=True)
    finally:
        if driver:
            try:
                driver.quit()
            except OSError:
                pass
    if not completed:
        raise RuntimeError('Ни один сериал не сохранён. Подробности — в журнале.')
    return completed


def main():
    parser = argparse.ArgumentParser(description='KinoDrop: парсер сериалов, сезонов и эпизодов')
    parser.add_argument('--url', help='ID tt0944947 или ссылка IMDb / Кинопоиска / TMDB')
    parser.add_argument('--category', default='imdb')
    parser.add_argument('--count', type=int, default=1)
    parser.add_argument('--start-page', type=int, default=1)
    parser.add_argument('--force', action='store_true')
    parser.add_argument('--no-enrich', action='store_true')
    parser.add_argument('--refresh', action='store_true')
    parser.add_argument('--output-dir', type=Path, default=render.DEFAULT_OUTPUT_DIR)
    args = parser.parse_args()
    try:
        if args.refresh:
            build_series_pages(load_series(args.output_dir), args.output_dir)
        else:
            scrape_series(reference=args.url, source=args.category, count=args.count, start_page=args.start_page,
                          force=args.force, output_dir=args.output_dir, enrich=not args.no_enrich)
    except (ValueError, RuntimeError, OSError) as error:
        print(f'❌ {error}', flush=True)
        return 1
    return 0


if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.exit(main())
