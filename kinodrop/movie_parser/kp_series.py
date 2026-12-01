"""Public Kinopoisk season tables, without private endpoints or API keys."""
from datetime import date
import re
from .cast import Tree
from .series_metadata import parse_runtime

MONTHS={'января':1,'февраля':2,'марта':3,'апреля':4,'мая':5,'июня':6,'июля':7,'августа':8,'сентября':9,'октября':10,'ноября':11,'декабря':12}


def parse_episodes(source,kp_id,runtime=None):
    tree=Tree();tree.feed(source)
    season=0;episodes=[];seasons=[]
    low,high=parse_runtime(runtime)
    for node in tree.root.walk():
        if node.tag!='tr':continue
        # Inspect only headings in this row, not nested layout tables.
        headings=[child for child in node.walk() if child.tag=='h1' and 'moviename-big' in child.attrs.get('class','')]
        if len(headings)!=1:continue
        heading=headings[0];label=' '.join(heading.text().split())
        match=re.fullmatch(r'Сезон\s+(\d+)',label)
        if match:
            season=int(match[1]);seasons.append({'number':season});continue
        span=next((child for child in node.walk() if child.tag=='span' and re.fullmatch(r'Эпизод\s+\d+',child.text().strip())),None)
        if not season or span is None:continue
        number=int(re.search(r'\d+',span.text())[0])
        cells=[child for child in node.children if getattr(child,'tag',None)=='td']
        release=' '.join(cells[-1].text().split()) if len(cells)>1 else ''
        matched=re.search(r'(\d{1,2})\s+(\w+)\s+(\d{4})',release)
        airdate=''
        if matched and matched[2] in MONTHS:
            try:airdate=date(int(matched[3]),MONTHS[matched[2]],int(matched[1])).isoformat()
            except ValueError:pass
        generic=bool(re.fullmatch(r'Эпизод\s*#?\d+(?:\.\d+)?',label,re.I))
        episodes.append({'id':f'kp_{kp_id}_{season}_{number}','season':season,'number':number,
            'name':f'Серия {number}' if generic else label,'name_language':'ru','summary':'','summary_language':'',
            'airdate':airdate,'runtime':low if low==high else None,'runtime_min':low,'runtime_max':high,
            'rating':{'average':None},'ratingSource':'Кинопоиск','image':None,'stills':[],
            'source':'Кинопоиск','url':f'https://www.kinopoisk.ru/film/{kp_id}/episodes/#s{season}'})
    unique={(episode['season'],episode['number']):episode for episode in episodes}
    return seasons,list(unique.values())


def fetch_episodes(driver,item):
    from selenium.webdriver.support.ui import WebDriverWait
    from selenium.common.exceptions import WebDriverException
    kp_id=item['kinopoisk_id']
    try:
        driver.get(f'https://www.kinopoisk.ru/film/{kp_id}/episodes/')
        WebDriverWait(driver,15).until(lambda d:d.execute_script('return !!document.querySelector(".moviename-big")'))
    except WebDriverException as error:
        raise RuntimeError('Кинопоиск не открыл список сезонов. Прежние серии сохранены.') from error
    seasons,episodes=parse_episodes(driver.page_source,kp_id,item.get('runtime_range') or item.get('runtime'))
    if not episodes:
        raise RuntimeError('Кинопоиск не вернул список эпизодов. Прежние серии сохранены.')
    expected=item.get('episode_count')
    if isinstance(expected,int) and expected>len(episodes):
        raise RuntimeError('Кинопоиск вернул неполный список эпизодов. Прежние серии сохранены.')
    item.update(seasons=seasons,episodes=episodes)
    item['sources']['episodes']='Кинопоиск'
    return item


def supplement(item,extra):
    """Keep the KP season list; fill actual descriptions, images and ratings."""
    index={(e['season'],e.get('number')):e for e in extra.get('episodes',[])}
    for episode in item.get('episodes',[]):
        match=index.get((episode['season'],episode['number']))
        if not match:continue
        for field in ('summary','summary_language','image','stills','runtime','runtime_min','runtime_max','tmdb_object_id'):
            if match.get(field):episode[field]=match[field]
        if match.get('runtime'):
            episode['runtime_min']=episode['runtime_max']=match['runtime']
        if re.fullmatch(r'Серия\s+\d+',episode['name']) and match.get('name_language')=='ru':
            episode['name']=match['name']
        if (match.get('rating') or {}).get('average') is not None:
            episode['rating']=match['rating'];episode['ratingSource']=match.get('ratingSource','TMDB');episode['rating_url']=match.get('url')
    for field in ('tmdb_id','tmdb_url','ratingTMDB','backdrop','related','gallery','network','network_url','studios','studio_related','credits_source'):
        if extra.get(field):item[field]=extra[field]
    if not item.get('directors') and extra.get('directors'):item['directors']=extra['directors']
    item['sources']['supplement']='TMDB'
    item['sources']['episodeRatings']='TMDB'
    return item


def merge_imdb(item, extra):
    """Keep the original season list and attach IMDb data to matching episodes."""
    episodes = {(e['season'], e['number']): e for e in extra.get('episodes', [])}
    for episode in item.get('episodes', []):
        source = episodes.get((episode['season'], episode['number']))
        if not source:
            continue
        for field in ('stills', 'image', 'summary', 'summary_language', 'runtime'):
            if source.get(field) and not episode.get(field):
                episode[field] = source[field]
        if (source.get('rating') or {}).get('average') is not None:
            episode.update(rating=source['rating'], ratingSource='IMDb', rating_url=source.get('url'))
            item['sources']['episodeRatings'] = 'IMDb'
    for field in ('imdb_id', 'imdb_url', 'ratingIMDb', 'trailer_local', 'trailer_url', 'gallery', 'backdrop'):
        if extra.get(field) and not item.get(field):
            item[field] = extra[field]
