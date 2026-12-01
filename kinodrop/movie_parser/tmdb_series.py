"""Russian episode metadata from public TMDB pages, using the parser's browser."""
from datetime import datetime
import re
from urllib.parse import quote, urljoin

from .cast import Tree

ORIGIN = 'https://www.themoviedb.org'
MONTHS = {'января':1,'февраля':2,'марта':3,'апреля':4,'мая':5,'июня':6,
          'июля':7,'августа':8,'сентября':9,'октября':10,'ноября':11,'декабря':12}


def clean(value):
    return re.sub(r'\s+', ' ', str(value or '')).strip()


def image_url(value):
    value = str(value or '')
    match = re.search(r'https://(?:media\.themoviedb\.org|image\.tmdb\.org)/t/p/[^/]+/([^?\s]+)', value)
    return 'https://image.tmdb.org/t/p/original/' + match[1] if match else ''


def has_class(node, name):
    return name in node.attrs.get('class', '').split()


def first(root, *, tag=None, cls=None):
    return next((node for node in root.walk() if (tag is None or node.tag == tag) and (cls is None or has_class(node, cls))), None)


def parse_season_html(source, show_id, season):
    tree = Tree(); tree.feed(source)
    episodes = []
    for card in tree.root.walk():
        address = card.attrs.get('data-url', '')
        match = re.search(r'/season/(\d+)/episode/(\d+)', address)
        if not match or not has_class(card, 'card') or int(match[1]) != season:
            continue
        number = int(match[2])
        heading = first(card, tag='h3')
        if not heading:
            continue
        overview = first(card, cls='overview')
        summary = first(overview, tag='p') if overview else None
        image = first(card, tag='img', cls='backdrop')
        rating = first(card, cls='rating')
        score = re.search(r'\b(\d{1,3})\s*%', rating.text()) if rating else None
        date_node = first(card, tag='span', cls='date')
        date = re.search(r'(\d{1,2})\s+(\w+)\s+(\d{4})', date_node.text()) if date_node else None
        airdate = ''
        if date and date[2] in MONTHS:
            airdate = datetime(int(date[3]), MONTHS[date[2]], int(date[1])).date().isoformat()
        runtime_node = first(card, cls='runtime')
        runtime_text = runtime_node.text() if runtime_node else ''
        hours = re.search(r'(\d+)\s*h', runtime_text)
        minutes = re.search(r'(\d+)\s*m', runtime_text)
        still = image_url((image.attrs.get('src') or image.attrs.get('data-src')) if image else '')
        name = clean(heading.text())
        localized = bool(re.search('[А-Яа-яЁё]', name))
        description = clean(summary.text()) if summary else ''
        russian_summary = bool(re.search('[А-Яа-яЁё]',description))
        # Missing translations get a neutral label, never a made-up Russian title.
        episodes.append({'id': f'tmdb_{show_id}_{season}_{number}', 'season':season, 'number':number,
            'name': name if localized else f'Серия {number}', 'original_name': '' if localized else name,
            'name_language': 'ru' if localized else '', 'airdate': airdate,
            'runtime': (int(hours[1]) * 60 if hours else 0) + (int(minutes[1]) if minutes else 0) or None,
            'summary': description if russian_summary else '', 'summary_original': '' if russian_summary else description,
            'summary_language': 'ru' if russian_summary else '',
            'rating': {'average': int(score[1]) / 10 if score else None}, 'ratingSource': 'TMDB',
            'image': {'original':still} if still else None, 'stills':[still] if still else [],
            'source': 'TMDB', 'url': urljoin(ORIGIN, address), 'tmdb_object_id':card.attrs.get('data-object-id')})
    return episodes


def visit(driver, path):
    from selenium.webdriver.support.ui import WebDriverWait
    from selenium.common.exceptions import WebDriverException
    try:
        driver.get(urljoin(ORIGIN, path))
        WebDriverWait(driver, 15).until(lambda current: current.execute_script('return document.readyState !== "loading"'))
    except WebDriverException as error:
        raise RuntimeError('Не удалось загрузить TMDB. Проверьте Chrome и повторите запуск.') from error
    title = driver.title.casefold()
    if any(value in title for value in ('not found', 'access denied', 'just a moment')):
        raise RuntimeError('TMDB не открыл страницу. Проверьте окно Chrome и повторите загрузку.')


def match_show(driver, item):
    if item.get('tmdb_id'):
        return int(item['tmdb_id'])
    query = item.get('original_title') or item.get('title') or ''
    visit(driver, '/search/tv?query=' + quote(query) + '&language=ru-RU')
    from selenium.webdriver.support.ui import WebDriverWait
    from selenium.common.exceptions import TimeoutException
    try:
        WebDriverWait(driver,12).until(lambda d:d.execute_script('return !!document.querySelector(\'.search_results a[href^="/tv/"]\')'))
    except TimeoutException:
        return None
    entries = driver.execute_script("""
      return [...document.querySelectorAll('.search_results a[href^="/tv/"]')].map(link => {
        const card=link.closest('.card')||link.parentElement;
        return {href:link.getAttribute('href'),text:card.innerText};
      }).filter(Boolean);
    """)
    key = re.sub(r'\W+', '', query).casefold()
    candidates = []
    for entry in entries:
        match = re.search(r'/tv/(\d+)(?:-([^/?]+))?', entry['href'])
        text_key = re.sub(r'\W+', '', entry['text']).casefold()
        slug_key = re.sub(r'\W+', '', match[2] or '').casefold() if match else ''
        years = re.findall(r'\b(?:19|20)\d{2}\b', entry['text'])
        if match and (key in text_key or key == slug_key) and (not item.get('year') or str(item['year'])[:4] in years):
            candidates.append(int(match[1]))
    candidates = list(dict.fromkeys(candidates))
    return candidates[0] if len(candidates) == 1 else None


def fetch_show(driver, show_id, log=print):
    visit(driver, f'/tv/{show_id}?language=ru-RU')
    snapshot = driver.execute_script(r"""
      const text=selector=>document.querySelector(selector)?.textContent?.trim() || '';
      const meta=name=>document.querySelector(`meta[property="${name}"]`)?.content || '';
      const facts=Object.fromEntries([...document.querySelectorAll('section.facts p')].map(p=>[p.querySelector('strong')?.textContent?.trim(),p.innerText.replace(p.querySelector('strong')?.innerText||'','').trim()]));
      const title=text('section.header .title h2 a');
      const cast=[...document.querySelectorAll('.people.scroller li.card')].map(card=>({name:card.querySelector('p a')?.textContent?.trim(),url:card.querySelector('a[href^="/person/"]')?.href,image:card.querySelector('img')?.src,role:card.querySelector('.character')?.textContent?.trim()})).filter(p=>p.name);
      const backdrop=[...document.querySelectorAll('style')].map(n=>n.textContent).join('\n').match(/background-image:\s*url\(['"]?(https:\/\/media.themoviedb.org\/t\/p\/[^'"\)]+)/);
      return {title,original:facts['Оригинальное название']||'',year:text('section.header .release_date'),description:text('section.header .overview p')||meta('og:description'),
        poster:document.querySelector('.poster_wrapper img.poster')?.src || document.querySelector('img.poster')?.src,
        backdrop:backdrop?.[1],genres:[...document.querySelectorAll('section.header .genres a')].map(a=>a.textContent.trim()).join(', '),
        rating:document.querySelector('section.header .user_score_chart')?.dataset.percent,cast,status:facts['Статус']||'',network:document.querySelector('.networks img')?.alt||'',age:text('section.header .certification')};
    """)
    if not snapshot.get('title'):
        raise RuntimeError('TMDB не вернул карточку сериала.')
    # Recommendations are public HTML fragments loaded by TMDB's own page.
    driver.execute_script("document.querySelector('#recommendation_waypoint')?.scrollIntoView()")
    try:
        from selenium.webdriver.support.ui import WebDriverWait
        WebDriverWait(driver, 5).until(lambda d: d.execute_script("return !!document.querySelector('#recommendation_waypoint a[href^=\"/tv/\"]')"))
    except Exception:
        pass
    related = driver.execute_script("""
      return [...document.querySelectorAll('#recommendation_waypoint .item')].map(card=>{const a=card.querySelector('a[href^="/tv/"]');return a?{title:a.title||card.querySelector('.title')?.textContent?.trim()||a.textContent.trim(),url:a.href,poster:card.querySelector('img')?.src}:null}).filter(x=>x?.title).slice(0,10);
    """)
    for person in snapshot['cast']:
        match = re.search(r'/person/(\d+)', person.get('url') or '')
        person['tmdb_id'] = int(match[1]) if match else None
    details={}
    try:
        from .credits import fetch_tmdb_details
        details=fetch_tmdb_details(driver,show_id)
    except Exception as error:
        log('⚠️ Не удалось дополнить съёмочную группу TMDB: '+str(error))
    visit(driver, f'/tv/{show_id}/seasons?language=ru-RU')
    numbers = driver.execute_script("return [...new Set([...document.querySelectorAll('h2 a[href*=\"/season/\"],h3 a[href*=\"/season/\"]')].map(a=>Number(a.getAttribute('href').match(/[/]season[/]([0-9]+)/)?.[1])).filter(Number.isFinite))]")
    if not numbers:
        raise RuntimeError('Не удалось получить список сезонов TMDB.')
    episodes = []
    numbers = [number for number in numbers if number > 0]
    for index, number in enumerate(sorted(numbers), 1):
        log(f'🔍 TMDB: сезон {number} ({index}/{len(numbers)})')
        visit(driver, f'/tv/{show_id}/season/{number}?language=ru-RU')
        parsed = parse_season_html(driver.page_source, show_id, number)
        if not parsed and number != 0:
            raise RuntimeError(f'TMDB не вернул эпизоды сезона {number}; прежний список сохранён.')
        episodes.extend(parsed)
    year = re.search(r'(?:19|20)\d{2}', snapshot['year'])
    poster = image_url(snapshot.get('poster'))
    return {'id':f'tmdb_{show_id}', 'tmdb_id':int(show_id), 'tmdb_url':f'{ORIGIN}/tv/{show_id}?language=ru-RU',
        'title':snapshot['title'], 'original_title':snapshot['original'], 'year':year[0] if year else '',
        'description':snapshot['description'], 'poster':poster, 'backdrop':image_url(snapshot.get('backdrop')),
        'genre':snapshot['genres'], 'ratingTMDB':float(snapshot['rating'])/10 if snapshot.get('rating') else None,
        'status':snapshot['status'], 'network':snapshot['network'], 'age':snapshot['age'],
        **details, 'cast':snapshot['cast'], 'seasons':[{'number':n} for n in sorted(numbers)], 'episodes':episodes,
        'related':related, 'gallery':list(dict.fromkeys(e['stills'][0] for e in episodes if e.get('stills')))[:20],
        'sources':{'metadata':'TMDB','episodes':'TMDB','language':'ru-RU'}}


def enrich_best_stills(driver, item, log=print, limit=5):
    candidates = sorted((e for e in item.get('episodes', []) if e.get('number') and e.get('season',0)>0),
                        key=lambda e: e.get('rating',{}).get('average') or 0, reverse=True)[:limit]
    for episode in candidates:
        log(f"🔍 Кадры TMDB: {episode['season']}×{episode['number']}")
        path=f"/tv/{item['tmdb_id']}/season/{episode['season']}/episode/{episode['number']}/images/backdrops?language=ru-RU"
        try:
            visit(driver, path)
            images=driver.execute_script("return [...document.querySelectorAll('.images.backdrops img')].map(img=>img.src||img.dataset.src)")
            stills=[value for value in (image_url(image) for image in images) if value]
            episode['stills']=list(dict.fromkeys(episode.get('stills',[])+stills))[:8]
        except Exception:
            # The season page's still already belongs to this exact episode.
            continue
