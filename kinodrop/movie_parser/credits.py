"""Public TMDB credit and company pages; no API key or private endpoints."""
import re
from urllib.parse import urljoin
from .cast import Tree

ORIGIN='https://www.themoviedb.org'


def parse_directors(source):
    tree=Tree();tree.feed(source);result={}
    for row in tree.root.walk():
        if row.tag!='li':continue
        roles=[node.text() for node in row.walk() if node.tag=='p' and any(key in node.attrs.get('class','').split() for key in ('character','job','episode_count_crew'))]
        roles += [node.text() for node in row.walk() if node.tag=='a' and '/episodes?' in node.attrs.get('href','')]
        if not any(re.fullmatch(r'(?:Director|Режисс[её]р)',re.sub(r'\([^)]*\)','',part).strip(),re.I) for role in roles for part in role.split(',')):continue
        link=next((node for node in row.walk() if node.tag=='a' and re.search(r'/person/\d+',node.attrs.get('href','')) and node.text()),None)
        if not link:continue
        person_id=int(re.search(r'/person/(\d+)',link.attrs['href'])[1]);name=' '.join(link.text().split())
        result[person_id]={'tmdb_id':person_id,'name':name,'url':urljoin(ORIGIN,link.attrs['href'])}
    return list(result.values())


def parse_companies(source):
    tree=Tree();tree.feed(source);networks={};studios={}
    for node in tree.root.walk():
        if node.tag!='a':continue
        href=node.attrs.get('href','');matched=re.match(r'/(network|company)/(\d+)(?:[/?-]|$)',href)
        if not matched:continue
        name=' '.join(node.text().split())
        if not name:
            name=next((child.attrs.get('alt','') for child in node.walk() if child.tag=='img'),'')
        name=re.sub(r'^Смотреть\b.*?\bот\s+','',name,flags=re.I).rstrip('.… ')
        if name:(networks if matched[1]=='network' else studios)[matched[2]]={'name':name,'url':urljoin(ORIGIN,href)}
    return list(networks.values()),list(studios.values())


def parse_company_titles(source,kind):
    tree=Tree();tree.feed(source);result={};prefix='tv' if kind=='series' else 'movie'
    for row in tree.root.walk():
        if not any(cls in row.attrs.get('class','').split() for cls in ('card','comp:media-card')):continue
        links=[node for node in row.walk() if node.tag=='a' and re.match(r'/'+prefix+r'/\d+(?:[-/?]|$)',node.attrs.get('href',''))]
        heading=next((node for node in row.walk() if node.tag in {'h2','h3'}),None)
        poster=next((node for node in row.walk() if node.tag=='img' and (node.attrs.get('src') or node.attrs.get('data-src'))),None)
        if not links or not heading or not poster:continue
        identifier=re.search(r'/'+prefix+r'/(\d+)',links[0].attrs['href'])[1]
        if identifier in result:continue
        title=' '.join(heading.text().split());match=re.search(r'\b(?:19|20)\d{2}\b',row.text())
        title=re.sub(r'\s+\([A-Za-z][^)]*\)$','',title)
        if title:result[identifier]={'title':title,'url':urljoin(ORIGIN,links[0].attrs['href']),
            'poster':poster.attrs.get('src') or poster.attrs.get('data-src'),'year':match[0] if match else ''}
    return list(result.values())[:12]


def fetch_tmdb_details(driver,identifier,kind='series',*,company_titles=True):
    from .tmdb_series import visit
    prefix='tv' if kind=='series' else 'movie'
    visit(driver,f'/{prefix}/{int(identifier)}?language=ru-RU')
    networks,studios=parse_companies(driver.page_source)
    result={'studios':studios}
    if networks:result.update(network=networks[0]['name'],network_url=networks[0]['url'])
    visit(driver,f'/{prefix}/{int(identifier)}/cast?language=ru-RU')
    directors=parse_directors(driver.page_source)
    if directors:result['directors']=directors
    company=(networks if kind=='series' and networks else studios)
    if company_titles and company:
        driver.get(company[0]['url']+('&' if '?' in company[0]['url'] else '?')+'language=ru-RU')
        entries=parse_company_titles(driver.page_source,kind)
        entries=[entry for entry in entries if not re.search(r'/'+prefix+'/'+str(identifier)+r'(?:[-/?]|$)',entry['url'])]
        if entries:result['studio_related']=entries
    result['credits_source']=f'{ORIGIN}/{prefix}/{identifier}/cast?language=ru-RU'
    return result
