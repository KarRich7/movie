"""Production companies from public IMDb pages, matched by exact title and year."""
import re
from urllib.parse import quote
from .imdb_series import visit,clean,image,TITLE_ID,ORIGIN


def parse_companies(data):
    companies=[]
    for group in data.get('contentData',{}).get('categories',[]):
        if group.get('id')!='production':continue
        for entry in group.get('section',{}).get('items',[]):
            identifier=entry.get('id','');name=clean(entry.get('rowTitle'))
            if name and re.fullmatch(r'co\d+',identifier):companies.append({'name':name,'imdb_id':identifier,'url':ORIGIN+'/company/'+identifier+'/'})
    return companies


def fetch_companies(driver,item):
    identifier=item.get('imdb_id')
    if not TITLE_ID.fullmatch(str(identifier or '')):
        title=item.get('original_title') or item.get('title') or ''
        year=re.search(r'\b(?:19|20)\d{2}\b',str(item.get('year') or ''))
        data=visit(driver,'/find/?q='+quote(title)+'&s=tt&ttype=ft')
        normalize=lambda value:re.sub(r'\W+','',clean(value).casefold().replace('ё','е'))
        candidates=[]
        for entry in data.get('titleResults',{}).get('results',[]):
            entry=entry.get('listItem',entry)
            if (entry.get('titleType') or {}).get('id')!='movie':continue
            if normalize(title) not in {normalize(entry.get(key)) for key in ('originalTitleText','titleText','titleName')}:continue
            if not year or str(entry.get('releaseYear',entry.get('titleReleaseText','')))[:4]!=year[0]:continue
            value=entry.get('titleId',entry.get('id',''))
            if TITLE_ID.fullmatch(value):candidates.append(value)
        if len(set(candidates))!=1:return {}
        identifier=candidates[0]
    companies=parse_companies(visit(driver,'/title/'+identifier+'/companycredits/'))
    return {'imdb_id':identifier,'studios':companies,'studios_source':ORIGIN+'/title/'+identifier+'/companycredits/'} if companies else {}


def parse_company_titles(data, exclude=''):
    result=[]
    for item in data.get('searchResults',{}).get('titleResults',{}).get('titleListItems',[]):
        identifier=item.get('titleId','')
        if not TITLE_ID.fullmatch(identifier) or identifier==exclude or (item.get('titleType') or {}).get('id')!='movie':continue
        title=clean(item.get('titleText') or item.get('originalTitleText'))
        poster=image((item.get('primaryImage') or {}).get('url'))
        if title and poster:result.append({'title':title,'year':str(item.get('releaseYear') or ''),'imdb_id':identifier,'url':ORIGIN+'/title/'+identifier+'/','poster':poster})
    return result


def fetch_studio_titles(driver,item,limit=4):
    company=next((c for c in item.get('studios',[]) if c.get('imdb_id')),None)
    if not company:return []
    candidates=parse_company_titles(visit(driver,'/company/'+company['imdb_id']+'/'),item.get('imdb_id'))
    result=[]
    for candidate in candidates[:16]:
        credits=parse_companies(visit(driver,'/title/'+candidate['imdb_id']+'/companycredits/'))
        if company['imdb_id'] in {credit['imdb_id'] for credit in credits}:
            result.append(candidate)
            if len(result)>=limit:break
    return result
