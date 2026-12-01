"""Use verified cast and media references when rebuilding the local catalog."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from .imdb_ratings_import import RATINGS
from .render import write_atomic

MEDIA = Path(__file__).with_name('kinopoisk-media-snapshot.json')
EPISODE_MEDIA = Path(__file__).with_name('episode-media-snapshot.json')
PORTRAIT = 'https://st.kp.yandex.net/images/actor_iphone/iphone360_{}.jpg'


def name_key(value):
    normalized = unicodedata.normalize('NFKC', str(value)).casefold().replace('ё', 'е')
    return ''.join(character for character in normalized if character.isalnum())


def credit_dict(credit):
    if isinstance(credit, dict):
        return credit.copy()
    if isinstance(credit, (tuple, list)) and credit:
        return {'name': credit[0], **({'id': str(credit[1])} if len(credit) > 1 and credit[1] else {})}
    return {}


def kp_id(credit):
    person = str(credit.get('kinopoisk_id') or credit.get('id') or '')
    return person if person.isdigit() else ''


def person_key(credit):
    if person := kp_id(credit):
        return person
    name = name_key(credit.get('name', ''))
    return 'person-' + hashlib.sha256(name.encode()).hexdigest()[:12] if name else ''


def read_snapshot(path):
    return json.loads(path.read_text(encoding='utf-8')) if path.is_file() else {}


def cache_image(output, source, relative, download):
    if not source:
        return ''
    path = output / relative
    if path.is_file() and path.stat().st_size > 2000:
        return relative
    address = urlsplit(source)
    if address.scheme != 'https' or (address.hostname not in {
        'st.kp.yandex.net', 'avatars.mds.yandex.net', 'm.media-amazon.com', 'static.tvmaze.com'
    } and not (address.hostname or '').endswith('.cdn.yandex.net')):
        return source
    if download:
        try:
            request = Request(source, headers={'User-Agent': 'KinoDrop/1.0'})
            with urlopen(request, timeout=9) as response:
                body = response.read(4_000_001)
            # Generic CDN placeholders are smaller than normal portraits and stills.
            if body.startswith(b'\xff\xd8\xff') and 3600 < len(body) <= 4_000_000:
                path.parent.mkdir(parents=True, exist_ok=True)
                temporary = path.with_suffix('.tmp')
                temporary.write_bytes(body)
                temporary.replace(path)
                return relative
        except OSError:
            pass
    return source


def apply_episode_snapshot(item, snapshot):
    detail = snapshot.get(str(item.get('kinopoisk_id') or item['id']), {})
    for episode in item.get('episodes', []):
        stored = detail.get('episodeStills', {}).get(f"{episode['season']}.{episode.get('number')}", [])
        if not stored:
            continue
        present = episode.get('stills') or []
        if not (present or episode.get('image')):
            episode['stills'] = stored
            item['episode_stills_credit'] = detail['credit']
        elif any(image in present or frame_path(image) in present for image in stored):
            item['episode_stills_credit'] = detail['credit']


def frame_path(source):
    key = hashlib.sha256(source.encode()).hexdigest()[:20]
    return f'catalog-media/stills/{key}.jpg'


def cache_title_images(item, output, credit_field):
    """Cache newly parsed artwork so the media copy includes it."""
    jobs = {}

    def remember(image):
        if isinstance(image, str) and image.startswith('https://'):
            jobs[image] = frame_path(image)

    for field in ('poster', 'backdrop'):
        remember(item.get(field))
    for image in [*item.get('posters', []), *item.get('gallery', [])]:
        remember(image)
    credits = [credit_dict(credit) for credit in item.get(credit_field, [])]
    for credit in credits:
        person = kp_id(credit)
        if person and not credit.get('image'):
            credit['image'] = PORTRAIT.format(person)
        remember(credit.get('image'))

    def download(source):
        return cache_image(output, source, jobs[source], True)

    with ThreadPoolExecutor(max_workers=10) as pool:
        saved = dict(zip(jobs, pool.map(download, jobs)))
    def local(value):
        return saved.get(value, value) if isinstance(value, str) else value
    for field in ('poster', 'backdrop'):
        if item.get(field):
            item[field] = local(item[field])
    for field in ('posters', 'gallery'):
        if field in item:
            item[field] = [local(image) for image in item[field]]
    for credit in credits:
        if credit.get('image'):
            credit['image'] = local(credit['image'])
    if credits:
        item[credit_field] = credits


def cache_series_frames(item, output, download, *, snapshot=None):
    """Keep local copies of public episode images for the series screen."""
    if snapshot is None:
        snapshot = read_snapshot(EPISODE_MEDIA).get('titles', {})
    apply_episode_snapshot(item, snapshot)
    episodes = item.get('episodes', [])
    addresses = {}
    for episode in episodes:
        image = episode.get('image')
        cover = image.get('original') if isinstance(image, dict) else image
        for source in [cover, *episode.get('stills', [])]:
            if source and source.startswith('https://'):
                addresses[source] = frame_path(source)
    with ThreadPoolExecutor(max_workers=10) as pool:
        def fetch(address):
            return cache_image(output, address, addresses[address], download)
        images = dict(zip(addresses, pool.map(fetch, addresses)))
    for episode in episodes:
        episode['stills'] = [images.get(still, still) for still in episode.get('stills', [])]
        image = episode.get('image')
        if isinstance(image, dict) and image.get('original') in images:
            episode['image'] = {**image, 'original': images[image['original']]}
        elif isinstance(image, str) and image in images:
            episode['image'] = images[image]


def prepare_credits(item, field, added, people):
    original = [credit_dict(credit) for credit in item.get(field, [])]
    credits = {}
    for credit in original + added:
        name = credit.get('name', '')
        key = name_key(name)
        if not key:
            continue
        record = credits.setdefault(key, {})
        record.update(credit)
        person = kp_id(record)
        if not person and len(people.get(key, ())) == 1:
            person = next(iter(people[key]))
        if person:
            record.update(id=person, kinopoisk_id=person)
    item[field] = list(credits.values())


def add_episode_ratings(item, data):
    if not data or not data.get('ratings'):
        return
    imdb = data['imdb_id']
    matched = False
    for episode in item.get('episodes', []):
        details = data['ratings'].get(f"{episode['season']}.{episode.get('number')}")
        if not details:
            continue
        identifier, score, votes = details
        episode.update(rating={'average': score, 'votes': votes}, ratingSource='IMDb',
                       rating_url=f'https://www.imdb.com/title/{identifier}/')
        matched = True
    if matched:
        item.update(imdb_id=imdb, imdb_url=f'https://www.imdb.com/title/{imdb}/')
        item.setdefault('sources', {})['episodeRatings'] = 'IMDb'


def enrich(movies, series, output, download=False):
    titles = read_snapshot(MEDIA).get('titles', {})
    episode_media = read_snapshot(EPISODE_MEDIA).get('titles', {})
    ratings = read_snapshot(RATINGS).get('series', {})
    people = {}
    records = [(item, 'actors') for item in movies] + [(item, 'cast') for item in series]
    for item, field in records:
        detail = titles.get(str(item.get('kinopoisk_id') or item['id']), {})
        for credit in [*map(credit_dict, item.get(field, [])), *detail.get('cast', []), *detail.get('directors', [])]:
            if kp_id(credit) and credit.get('name'):
                people.setdefault(name_key(credit['name']), set()).add(kp_id(credit))

    images = {}
    for item, field in records:
        identifier = str(item.get('kinopoisk_id') or item['id'])
        detail = titles.get(identifier, {})
        prepare_credits(item, field, detail.get('cast', []), people)
        if field == 'actors' and not item.get('director_id'):
            choices = people.get(name_key(item.get('director', '')), set())
            if len(choices) == 1:
                item['director_id'] = next(iter(choices))
        if field == 'cast':
            add_episode_ratings(item, ratings.get(identifier))
            cache_series_frames(item, output, download, snapshot=episode_media)
        if detail.get('trailer'):
            item['trailer_page'] = detail['trailer']
        if field == 'actors' and not item.get('trailer') and detail.get('localTrailer'):
            item['trailer'] = detail['localTrailer']
        for field_name, link in detail.get('watch', {}).items():
            if field_name in {'watch_kp', 'watch_vk', 'watch_rutube'} and not item.get(field_name):
                item[field_name] = link
        for credit in item[field]:
            person = kp_id(credit)
            source = credit.get('image') or (PORTRAIT.format(person) if person else '')
            if not source or not source.startswith('https://'):
                continue
            relative = f'catalog-media/people/{person or person_key(credit)}.jpg'
            slot = images.setdefault(relative, (source, []))
            slot[1].append(credit)
        item['gallery'] = list(dict.fromkeys([*item.get('gallery', []), *detail.get('stills', [])]))
        if item['gallery'] and not item.get('backdrop'):
            item['backdrop'] = item['gallery'][0]

    jobs = {path: slot[0] for path, slot in images.items()}
    still_paths = {}
    for item, _ in records:
        for image in item.get('gallery', [])[:15]:
            if image.startswith('https://'):
                path = frame_path(image)
                still_paths[image] = path
                jobs[path] = image
    with ThreadPoolExecutor(max_workers=10) as pool:
        result = dict(zip(jobs, pool.map(lambda path: cache_image(output, jobs[path], path, download), jobs)))
    for path, (_, credits) in images.items():
        for credit in credits:
            credit['image'] = result[path]
    for item, _ in records:
        item['gallery'] = list(dict.fromkeys(result.get(still_paths.get(image), image) for image in item['gallery']))
        if item.get('backdrop') in still_paths:
            item['backdrop'] = result[still_paths[item['backdrop']]]
    print(f'Медиа: {sum(path == value for path, value in result.items())} локальных файлов, '
          f'IMDb: {sum(bool(item.get("sources", {}).get("episodeRatings") == "IMDb") for item in series)} сериалов.', flush=True)
