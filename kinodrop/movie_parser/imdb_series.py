"""Series, episodes and trailers from IMDb's public HTML (no private API)."""
from datetime import date
import html
import json
from pathlib import Path
import re
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen

ORIGIN = 'https://www.imdb.com'
TITLE_ID = re.compile(r'tt[0-9]{7,10}')
GENRE_RU={'Drama':'драма','Fantasy':'фэнтези','Action':'боевик','Adventure':'приключения','Romance':'мелодрама','Comedy':'комедия','Crime':'криминал','Thriller':'триллер','Mystery':'детектив','Horror':'ужасы','Sci-Fi':'фантастика','History':'история','War':'военный','Biography':'биография','Animation':'мультфильм','Documentary':'документальный','Family':'семейный'}


def clean(value):
    return re.sub(r'\s+', ' ', html.unescape(str(value or ''))).strip()


def russian(value):
    return bool(re.search('[А-Яа-яЁё]', str(value or '')))


def image(value):
    value = str(value or '')
    return value if urlsplit(value).hostname == 'm.media-amazon.com' and value.startswith('https://') else ''


def nodes(connection):
    return [edge.get('node', {}) for edge in (connection or {}).get('edges', [])]


def visit(driver, path):
    from selenium.webdriver.support.ui import WebDriverWait
    from selenium.common.exceptions import WebDriverException, TimeoutException
    if not path.startswith('/') or path.startswith('//'):
        raise ValueError('Некорректный адрес IMDb.')
    try:
        driver.get(ORIGIN + path)
        data = WebDriverWait(driver, 20).until(lambda d: d.execute_script('return document.querySelector("#__NEXT_DATA__")?.textContent'))
        return json.loads(data)['props']['pageProps']
    except (WebDriverException, TimeoutException, ValueError, KeyError) as error:
        raise RuntimeError('IMDb не вернул данные страницы. Проверьте окно Chrome и повторите запуск; прежние данные сохранены.') from error


def parse_title(data, imdb_id):
    above, main = data.get('aboveTheFoldData', {}), data.get('mainColumnData', {})
    if above.get('id') != imdb_id or above.get('titleType', {}).get('id') not in {'tvSeries', 'tvMiniSeries'}:
        raise ValueError('Ссылка IMDb должна вести на сериал или мини-сериал.')
    title = clean(above.get('titleText', {}).get('text'))
    if not title:
        raise RuntimeError('IMDb не вернул название сериала.')
    years = above.get('releaseYear') or {}
    rating = above.get('ratingsSummary') or {}
    plot = clean((above.get('plot') or {}).get('plotText', {}).get('plainText'))
    gallery = list(dict.fromkeys(image(node.get('url')) for node in nodes(main.get('titleMainImages')) if image(node.get('url'))))[:20]
    cast = []
    for group in main.get('castV2', []):
        for credit in group.get('credits', []):
            person = credit.get('name') or {}
            roles = [character.get('name', '') for role in nodes(credit.get('creditedRoles')) for character in nodes(role.get('characters'))]
            cast.append({'name':clean(person.get('nameText', {}).get('text')), 'imdb_id':person.get('id'),
                'url':ORIGIN + '/name/' + person.get('id', '') + '/',
                'image':image((person.get('primaryImage') or {}).get('url')), 'role':', '.join(roles)})
    seasons = sorted({s['number'] for s in (main.get('episodes') or {}).get('seasons', []) if isinstance(s.get('number'), int) and s['number'] > 0})
    related = [{'title':clean(n.get('titleText', {}).get('text')), 'year':str((n.get('releaseYear') or {}).get('year') or ''),
        'genre':', '.join(GENRE_RU.get(g.get('genre',{}).get('text'),g.get('genre',{}).get('text','')) for g in (n.get('titleGenres') or {}).get('genres',[])),
        'poster':image((n.get('primaryImage') or {}).get('url')), 'url':ORIGIN+'/title/'+n['id']+'/'}
        for n in nodes(main.get('moreLikeThisTitles')) if TITLE_ID.fullmatch(n.get('id', ''))][:10]
    award = main.get('prestigiousAwardSummary') or {}
    directors=[]
    for group in main.get('directors') or []:
        for credit in group.get('credits',[]):
            person=credit.get('name') or {};identifier=person.get('id','');name=clean(person.get('nameText',{}).get('text'))
            if name and re.fullmatch(r'nm\d+',identifier):directors.append({'name':name,'imdb_id':identifier,'url':ORIGIN+'/name/'+identifier+'/'})
    return {'id':'imdb_'+imdb_id, 'imdb_id':imdb_id, 'imdb_url':ORIGIN+'/title/'+imdb_id+'/',
        'title':title, 'original_title':clean(above.get('originalTitleText', {}).get('text')) or title,
        'year':str(years.get('year') or ''), 'end_year':str(years.get('endYear') or ''),
        'description':plot if russian(plot) else '', 'description_original':'' if russian(plot) else plot,
        'poster':image((above.get('primaryImage') or {}).get('url')), 'backdrop':gallery[0] if gallery else '',
        'age':(above.get('certificate') or {}).get('rating') or '',
        'genre':', '.join(n.get('text', '') for n in (above.get('genres') or {}).get('genres', [])),
        'country':', '.join(n.get('id', '') for n in (above.get('countriesOfOrigin') or {}).get('countries', [])),
        'runtime':(above.get('runtime') or {}).get('seconds', 0)//60 or None,
        'status':'Выходит' if (main.get('episodes') or {}).get('isOngoing') else 'Завершён' if years.get('endYear') else '',
        'ratingIMDb':rating.get('aggregateRating'), 'imdb_votes':rating.get('voteCount'),
        'imdb_awards':{'wins':(main.get('wins') or {}).get('total'), 'nominations':(main.get('nominationsExcludeWins') or {}).get('total'),
                       'prestigious':{'name':(award.get('award') or {}).get('text'), 'wins':award.get('wins'), 'nominations':award.get('nominations')}},
        'cast':cast, 'directors':directors, 'seasons':[{'number':n} for n in seasons], 'episodes':[], 'gallery':gallery, 'related':related,
        'sources':{'metadata':'IMDb', 'episodes':'IMDb', 'images':'IMDb'}}


def parse_episodes(data, season):
    section = data.get('contentData', {}).get('section', {})
    episodes = []
    for entry in section.get('episodes', {}).get('items', []):
        if str(entry.get('season')) != str(season) or not str(entry.get('episode', '')).isdigit():
            continue
        number = int(entry['episode'])
        if number < 1 or not TITLE_ID.fullmatch(entry.get('id', '')):
            continue  # Unaired pilots numbered zero aren't regular episodes.
        name, summary = clean(entry.get('titleText')), clean(entry.get('plot'))
        released = entry.get('releaseDate') or {}
        try:
            airdate = date(released['year'], released['month'], released['day']).isoformat()
        except (KeyError, ValueError, TypeError):
            airdate = ''
        still = image((entry.get('image') or {}).get('url'))
        runtime=entry.get('runtime') or {}
        minutes=round(runtime['seconds']/60) if isinstance(runtime,dict) and runtime.get('seconds') else None
        episodes.append({'id':'imdb_'+entry['id'], 'imdb_id':entry['id'], 'season':season, 'number':number,
            'name':name if russian(name) else f'Серия {number}', 'original_name':'' if russian(name) else name,
            'name_language':'ru' if russian(name) else '', 'summary':summary if russian(summary) else '',
            'summary_original':'' if russian(summary) else summary, 'summary_language':'ru' if russian(summary) else '',
            'airdate':airdate, 'runtime':minutes, 'image':{'original':still} if still else None, 'stills':[still] if still else [],
            'rating':{'average':entry.get('aggregateRating'), 'votes':entry.get('voteCount')}, 'ratingSource':'IMDb',
            'source':'IMDb', 'url':ORIGIN+'/title/'+entry['id']+'/'})
    return episodes


def parse_director_credits(data):
    result=[]
    for group in data.get('contentData',{}).get('categories',[]):
        if group.get('name') not in {'Directors','Режиссёры','Режиссеры'}:continue
        for person in group.get('section',{}).get('items',[]):
            identifier=person.get('id','');name=clean(person.get('rowTitle'))
            if name and re.fullmatch(r'nm\d+',identifier):
                result.append({'name':name,'imdb_id':identifier,'url':ORIGIN+'/name/'+identifier+'/'})
    return result


def localize(item, localized):
    """Only overlay real translations; IMDb ratings, media and identity remain primary."""
    for key in ('title','description','genre','country'):
        if russian(localized.get(key)):
            item[key] = localized[key]
    for key in ('kinopoisk_id','kinopoisk_url','tmdb_id','tmdb_url','tvmaze_id','tvmaze_url','ratingKP','ratingTMDB','awards','network','network_url','studios','studio_related'):
        if localized.get(key) is not None:
            item[key] = localized[key]
    if localized.get('directors') and (not item.get('directors') or 'kinopoisk.ru' in str(localized.get('credits_source'))):
        item['directors']=localized['directors'];item['credits_source']=localized.get('credits_source') or localized.get('kinopoisk_url') or localized.get('tmdb_url') or ''
    if item.get('network'):
        item['network'] = re.sub(r'^Смотреть\b.*?\bот\s+', '', clean(item['network']), flags=re.I).rstrip('.… ')
    item['sources'].pop('license',None)
    if localized.get('cast') and any(russian(p.get('name')) for p in localized['cast']):
        item['cast'] = localized['cast']
    previous = {(e['season'],e.get('number')):e for e in localized.get('episodes', [])}
    for episode in item['episodes']:
        old = previous.get((episode['season'],episode['number']), {})
        for key in ('name','summary'):
            if russian(old.get(key)):
                episode[key] = old[key]
                episode[key+'_language'] = 'ru'
        if old.get('runtime'):
            episode['runtime'] = old['runtime']
        episode['stills'] = list(dict.fromkeys(episode['stills'] + old.get('stills', [])))[:8]
    if localized.get('tmdb_id'):
        item['sources']['translations'] = 'TMDB · ru-RU'
    return item


def download_trailer(data, item, output, log=print):
    videos = nodes((data.get('aboveTheFoldData') or {}).get('primaryVideos'))
    if not videos:
        return
    video = videos[0]
    item['trailer_url'] = ORIGIN+'/video/'+video['id']+'/'
    item['trailer_language'] = (video.get('name') or {}).get('language') or ''
    options = [v for v in video.get('playbackURLs', []) if v.get('videoMimeType') == 'MP4'
               and urlsplit(v.get('url', '')).hostname == 'imdb-video.media-imdb.com']
    options.sort(key=lambda v: {'DEF_480p':0,'DEF_SD':1,'DEF_720p':2,'DEF_1080p':3}.get(v.get('videoDefinition'),4))
    if not options:
        return
    target = Path(output)/'trailers'/('series_'+item['imdb_id']+'.mp4')
    if target.is_file() and target.stat().st_size > 100_000:
        item['trailer_local'] = 'trailers/'+target.name
        return
    temporary = target.with_suffix('.part')
    try:
        log('🔍 IMDb: сохраняем трейлер')
        target.parent.mkdir(parents=True, exist_ok=True)
        request = Request(options[0]['url'], headers={'User-Agent':'Mozilla/5.0', 'Referer':ORIGIN+'/'})
        with urlopen(request, timeout=40) as response, temporary.open('wb') as stream:
            total = 0
            while chunk := response.read(256*1024):
                total += len(chunk)
                if total > 100*1024*1024:
                    raise ValueError('Трейлер превышает 100 МБ.')
                stream.write(chunk)
        with temporary.open('rb') as stream:
            header = stream.read(32)
        if total < 100_000 or b'ftyp' not in header:
            raise ValueError('IMDb вернул файл неизвестного формата.')
        temporary.replace(target)
        item['trailer_local'] = 'trailers/'+target.name
    except (OSError, ValueError) as error:
        log('⚠️ Трейлер не сохранён: '+str(error))
    finally:
        temporary.unlink(missing_ok=True)


def fetch_show(driver, imdb_id, output, log=print):
    if not TITLE_ID.fullmatch(imdb_id):
        raise ValueError('Некорректный ID IMDb.')
    data = visit(driver, '/title/'+imdb_id+'/')
    item = parse_title(data, imdb_id)
    try:
        log('🔍 IMDb: режиссёры сериала')
        directors=parse_director_credits(visit(driver,'/title/'+imdb_id+'/fullcredits/'))
        if directors:item['directors']=directors;item['credits_source']=ORIGIN+'/title/'+imdb_id+'/fullcredits/'
    except RuntimeError:
        pass
    for season in item['seasons']:
        number = season['number']
        log(f'🔍 IMDb: сезон {number}')
        episodes = parse_episodes(visit(driver, f'/title/{imdb_id}/episodes/?season={number}'), number)
        if not episodes:
            raise RuntimeError(f'IMDb не вернул эпизоды сезона {number}; прежний список сохранён.')
        item['episodes'].extend(episodes)
    # Gallery pages contain publicity photos too; each episode's own title page
    # supplies stills belonging to that episode rather than the whole series.
    best = sorted(item['episodes'],key=lambda e:-(e['rating']['average'] or 0))[:3]
    for episode in best:
        log(f"🔍 Кадры IMDb: {episode['season']}×{episode['number']}")
        try:
            detail = visit(driver, '/title/'+episode['imdb_id']+'/')
            runtime=(detail.get('aboveTheFoldData',{}).get('runtime') or {}).get('seconds')
            if runtime:episode['runtime']=round(runtime/60)
            media = nodes(detail.get('mainColumnData', {}).get('titleMainImages'))
            episode['stills'] = list(dict.fromkeys(episode['stills']+[image(n.get('url')) for n in media if image(n.get('url'))]))[:8]
        except RuntimeError:
            pass
    download_trailer(data, item, output, log)
    return item


def match_show(driver, item):
    if TITLE_ID.fullmatch(str(item.get('imdb_id') or '')):
        return item['imdb_id']
    title = item.get('original_title') or item.get('title') or ''
    data = visit(driver, '/find/?q='+quote(title)+'&s=tt&ttype=tv')
    results = [entry.get('listItem', entry) for entry in data.get('titleResults', {}).get('results', [])]
    normalized = lambda value: re.sub(r'[^\w]+','',clean(value).casefold())
    candidates = [r for r in results if TITLE_ID.fullmatch(r.get('titleId', r.get('id','')))
        and r.get('titleType',{}).get('id') in {'tvSeries','tvMiniSeries'}
        and normalized(r.get('originalTitleText') or r.get('originalTitleName') or r.get('titleName')) == normalized(title)
        and (not item.get('year') or str(r.get('releaseYear', r.get('titleReleaseText','')))[:4] == str(item['year'])[:4])]
    return candidates[0].get('titleId',candidates[0].get('id')) if len(candidates)==1 else None


def chart(driver, count, start_page=1):
    data = visit(driver, '/chart/toptv/')
    result = list(dict.fromkeys(node['id'] for node in nodes(data.get('pageData',{}).get('chartTitles'))
        if TITLE_ID.fullmatch(node.get('id','')) and node.get('titleType',{}).get('id') in {'tvSeries','tvMiniSeries'}))
    start = (start_page-1)*50
    return [('imdb',value) for value in result[start:start+count]]
