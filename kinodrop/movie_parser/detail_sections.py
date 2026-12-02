"""Shared manual viewing links and distinct recommendation shelves."""
import re
from urllib.parse import urlencode, urlsplit


def watch_links(item):
    if 'watch_links' in item:
        return item['watch_links']
    return [{'name': name, 'url': item[field], 'image': image} for field, name, image in
            [('watch_rutube', 'Rutube', 'assets/rutube.png'), ('watch_vk', 'VK Видео', 'assets/vk_banner.png'),
             ('watch_kp', 'Кинопоиск', 'assets/kinopoisk.png')] if item.get(field)]


def published_watch_links(item, kind):
    pages = watch_links(item)
    for entry in pages:
        if str(entry.get('name', '')).casefold() not in {'рутуб', 'rutube', 'vk видео', 'кинопоиск'}:
            yield entry
    for field, name, image in [('watch_kp', 'Кинопоиск', 'assets/kinopoisk.png'),
                               ('watch_vk', 'VK Видео', 'assets/vk_banner.png'),
                               ('watch_rutube', 'RUTUBE', 'assets/rutube.png')]:
        aliases = {name.casefold(), 'рутуб'} if field == 'watch_rutube' else {name.casefold()}
        existing = next((entry for entry in pages if str(entry.get('name', '')).casefold() in aliases), {})
        direct = existing.get('url') or item.get(field)
        search = '/search' in urlsplit(direct or '').path or 'section=search' in urlsplit(direct or '').query
        if not direct:
            title = ' '.join(filter(None, (item.get('title'), str(item.get('year') or ''), 'сериал' if kind == 'series' else 'фильм')))
            if field == 'watch_kp':
                kp_id = str(item.get('kinopoisk_id') or (item.get('id') if kind == 'film' else '') or '')
                direct = item.get('kinopoisk_url') or item.get('source_url')
                if not direct and kp_id.isdigit():
                    direct = f'https://www.kinopoisk.ru/{kind}/{kp_id}/'
                if not direct:
                    direct = 'https://www.kinopoisk.ru/index.php?' + urlencode({'kp_query': title})
                    search = True
            elif field == 'watch_vk':
                direct = 'https://vkvideo.ru/?' + urlencode({'q': title}) + '&section=search'
                search = True
            else:
                direct = 'https://rutube.ru/search/?' + urlencode({'query': title})
                search = True
        yield {'name': name, 'url': direct, 'image': existing.get('image') or image, 'search': search}


def catalog_filters(item, kind):
    services = {
        entry['name'] for entry in published_watch_links(item, kind)
        if entry.get('name') and not entry.get('search')
        and urlsplit(str(entry.get('url') or '')).scheme in {'http', 'https'}
    }
    return {
        'services': sorted(services),
        'hasTrailer': any(item.get(field) for field in ('trailer', 'trailer_local', 'trailer_page', 'trailer_url')),
        'hasAwards': bool(item.get('awards')),
    }


def watch_html(item, output, kind):
    from . import render
    cards = []
    for entry in published_watch_links(item, kind):
        url = str(entry.get('url') or '')
        if urlsplit(url).scheme not in {'http', 'https'}:
            continue
        name = render.text(entry.get('name'))
        image = render.media_url(entry.get('image'), output)
        picture = f'<img src="{render.text(image)}" alt="" width="640" height="360" loading="lazy">' if image else '<span class="detail-watch-mark" aria-hidden="true">↗</span>'
        description = 'Найти по названию' if entry.get('search') else 'Открыть страницу'
        cards.append(f'<a class="detail-watch-card" href="{render.text(url)}" target="_blank" rel="noopener noreferrer">{picture}<span class="detail-watch-copy"><strong>{name}</strong><small>{description}</small></span><span class="detail-watch-arrow" aria-hidden="true">↗</span></a>')
    content = '<div class="detail-watch-grid">'+''.join(cards)+'</div>' if cards else '<p class="detail-section-empty">Ссылки для просмотра пока не добавлены.</p>'
    return f'<section class="detail-shell detail-watch-section" id="{kind}-watch" data-purpose="where-to-watch" aria-labelledby="{kind}-watch-title"><div class="film-media-heading"><h2 id="{kind}-watch-title">Где посмотреть</h2></div>{content}</section>'


def company_names(item, kind):
    result = []
    studios=item.get('studios') or []
    if isinstance(studios,str):studios=[studios]
    values = ([item.get('network')] if kind == 'series' else []) + list(studios)
    for value in values:
        name = value.get('name', '') if isinstance(value, dict) else str(value or '')
        if name and name not in result:
            result.append(name)
    return result


def topic_labels(item):
    from .editorial import series_topics
    values = series_topics(item) if 'topics' in item else [s.strip() for s in str(item.get('genre') or '').split(',') if s.strip()]
    return {str(v.get('label') if isinstance(v, dict) else v).casefold().replace('ё', 'е') for v in values}


def recommendations(item, items, output, kind):
    from . import render
    local = [{**other, 'url':f'{"series" if kind == "series" else "film"}_{other["id"]}.html'} for other in items
             if other['id'] != item['id'] and not re.search(r'^404|страница не найдена|^не найдено$', str(other.get('title') or ''), re.I)]
    cards, seen = [], set()
    for entry in local + list(item.get('related') or []):
        title = render.clean_movie_title(entry.get('title'))
        if not title or title.casefold() in seen or not entry.get('url'):
            continue
        seen.add(title.casefold()); cards.append(entry)
    mine = topic_labels(item)
    mood = sorted((entry for entry in cards if mine & topic_labels(entry)), key=lambda entry:len(mine & topic_labels(entry)), reverse=True)
    general_urls={entry['url'] for entry in cards[:4]}
    mood.sort(key=lambda entry:entry['url'] in general_urls)
    companies = company_names(item, kind)
    keys = {name.casefold() for name in companies}
    studio = [entry for entry in local if keys & {name.casefold() for name in company_names(entry, kind)}]
    studio += [entry for entry in item.get('studio_related', []) if entry.get('url') and entry.get('title')]

    def card(entry, index):
        url = entry['url']
        if urlsplit(url).scheme not in {'', 'http', 'https'} or url.startswith('//'):
            return ''
        title = render.clean_movie_title(entry.get('title'))
        labels = sorted(topic_labels(entry))
        attrs = f'data-series-topics="{render.text(render.script_json(labels))}"' if kind == 'series' else f'data-film-topics="{render.text(" ".join(key for key,_ in render.topics(entry)))}"'
        poster = render.media_url(entry.get('poster'), output) or render.EMPTY_IMAGE
        if 'tmdb.org/' in poster or 'themoviedb.org/' in poster:poster=re.sub(r'/t/p/[^/]+/','/t/p/w600_and_h900_bestv2/',poster)
        if 'm.media-amazon.com/' in poster:poster=re.sub(r'\._V1_[^.]*\.(jpg|png)$',r'._V1_QL75_UX600_.\1',poster)
        return f'<a class="film-related-card" {attrs} href="{render.text(url)}" {"hidden" if index >= 4 else ""}><div class="film-related-art"><img src="{render.text(poster)}" alt="Постер: {render.text(title)}" width="300" height="450" loading="lazy"></div><h3>{render.text(title)}</h3><p>{render.text(entry.get("year") or "")}</p></a>'

    def shelf(key, title, entries, empty, filtered=False):
        entries = list({entry['url']:entry for entry in entries}.values())[:12]
        caption = f'<p {"data-related-caption" if kind == "series" else "id=film-related-caption"} aria-live="polite"></p>' if filtered else ''
        reset = ('data-related-reset' if kind == 'series' else 'id="film-reset-topic"')
        reset = f'<button type="button" class="film-text-button" {reset} hidden>Показать все</button>' if filtered else ''
        empty_attr = 'data-related-empty' if kind == 'series' and filtered else ''
        content = ''.join(card(entry,i) for i,entry in enumerate(entries))
        return f'<section class="detail-shell detail-recommendations" id="{kind}-{key}" aria-labelledby="{kind}-{key}-title"><div class="film-media-heading"><div><h2 id="{kind}-{key}-title">{render.text(title)}</h2>{caption}</div>{reset}</div><div class="film-related-grid">{content}</div><p class="detail-section-empty" {empty_attr} {"hidden" if entries else ""}>{empty}</p></section>'

    noun = 'сериалы' if kind == 'series' else 'фильмы'
    studio_title = f'Ещё сериалы {companies[0]}' if companies and kind=='series' else 'От той же студии'
    return (shelf('related','Смотрите также',cards,'Рекомендации пока не добавлены.') +
            shelf('atmosphere','В той же атмосфере',mood,'С таким настроением пока нет других проектов.',True) +
            shelf('studio',studio_title,studio,'Другие проекты этой студии пока не добавлены.'))
