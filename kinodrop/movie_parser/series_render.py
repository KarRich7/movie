"""Compact series pages built with KinoDrop's existing film components."""
import json
import re
import os
from urllib.parse import quote, urlsplit
from pathlib import Path
from . import render
from .awards import normalise_awards, plural
from .series_store import save_series
from .editorial import apply_series_overrides, series_topics
from .series_metadata import duration_text, update_duration
from .detail_sections import recommendations, watch_html
from .catalog_media import person_key, kp_id

TEMPLATE = Path(__file__).with_name('series-template.html')


def safe_url(value):
    value = str(value or '')
    return value if value.startswith(('https://', 'http://')) else ''


def score_text(value):
    return f'{float(value):.1f}'.rstrip('0').rstrip('.').replace('.',',')


def thumbnail(value):
    if 'm.media-amazon.com/' in value:
        return re.sub(r'\._V1_[^.]*\.(jpg|png)$', r'._V1_QL75_UX780_.\1', value)
    return re.sub(r'/t/p/[^/]+/', '/t/p/w780/', value.replace('https://media.themoviedb.org','https://image.tmdb.org')) if 'tmdb.org/' in value or 'themoviedb.org/' in value else value


def still_button(image, label, group='', swap=False):
    image = str(image or '')
    if not safe_url(image) and not re.fullmatch(r'(?:\.\./)?(?:assets|catalog-media)/[\w/.-]+', image):
        image = ''
    if not image:
        return ''
    return f'<button type="button" data-image="{render.text(image)}" data-image-label="{render.text(label)}" data-image-group="{render.text(group)}" {"data-swap-frame" if swap else ""} aria-label="{"Показать" if swap else "Увеличить"}: {render.text(label)}"><img src="{render.text(thumbnail(image))}" alt="{render.text(label)}" width="400" height="225" loading="lazy"></button>'


def episode_context(item, output):
    still = next(iter(item.get('gallery') or []), '')
    source = still or item.get('backdrop') or item.get('poster')
    return {'url': render.media_url(source, output),
            'label': 'Кадр из сериала' if still else 'Обложка сериала'}


def best_episodes(item, output=None):
    candidates = [episode for episode in item.get('episodes',[]) if episode.get('number') and episode.get('season',0)>0 and render.rating_number(episode.get('rating',{}).get('average')) is not None]
    candidates.sort(key=lambda episode: (-(episode['rating']['average']),episode['season'],episode['number']))
    cards = []
    for rank, episode in enumerate(candidates[:3],1):
        code = f"{episode['season']} сезон · {episode['number']} серия"
        cover = episode.get('image')
        cover = cover.get('original') if isinstance(cover, dict) else cover
        images = episode.get('stills') or [cover]
        images = list(dict.fromkeys(render.media_url(image, output or render.DEFAULT_OUTPUT_DIR)
                                   for image in images if image))
        art = still_button(images[0], f"{episode['name']} — {code}", str(episode['id'])) if images else ''
        if not art:
            context = episode_context(item, output or render.DEFAULT_OUTPUT_DIR)
            backdrop, caption = context['url'], context['label']
            art = (f'<img class="series-best-context" src="{render.text(backdrop)}" alt="" loading="lazy" width="400" height="225">'
                   if backdrop else '') + f'<span class="series-best-context-label">{caption if backdrop else code}</span>'
        gallery = ''.join(still_button(image,f"{episode['name']} — кадр {i+2}",str(episode['id']),swap=True) for i,image in enumerate(images[1:4]))
        summary = episode.get('summary') or ('Оценки зрителей: ' + f'{episode["rating"]["votes"]:,}'.replace(',', ' ')
                                             if episode['rating'].get('votes') else '')
        description = f'<details class="series-best-description"><summary>{render.text(summary[:170].rsplit(" ",1)[0])}…</summary><p>{render.text(summary)}</p></details>' if len(summary)>180 else f'<p class="series-best-summary">{render.text(summary)}</p>'
        score=episode['rating']['average'];tone='good' if score>=8 else 'mixed' if score>=6 else 'low'
        cards.append(f'<article class="series-best-card"><div class="series-best-art">{art}<span class="series-best-rank">0{rank}</span><span class="series-best-score" data-tone="{tone}">{score_text(score)}</span></div><div class="series-best-copy"><span class="series-episode-code">{code}</span><h3><button type="button" data-open-episode="{render.text(episode["id"])}">{render.text(episode["name"])}</button></h3>{description}<div class="series-best-stills">{gallery}</div></div></article>')
    return ''.join(cards) or '<p class="series-empty">Оценки серий пока не загружены.</p>'


def person_id(person):
    return person_key(person)


def cast_and_people(item, films, output):
    people, cards = {}, []
    for person in item.get('cast',[])[:15]:
        key = person_id(person)
        name = person.get('name') or ''
        image = render.media_url(person.get('image'), output)
        url = f'https://www.kinopoisk.ru/name/{key}/' if kp_id(person) else safe_url(person.get('url'))
        if key:
            people[key] = {**films.get(key,{}),'name':name,'role':person.get('role') or 'Актёр','url':url}
        content = render.actor_art(name, image) + f'<h3>{render.text(name)}</h3><p>{render.text(person.get("role") or "Актёр")}</p>'
        cards.append(render.person_link(name, key, content, 'series-actor'))
    return ''.join(cards) or '<p class="series-empty">Актёры пока не загружены.</p>', people


def grouped_awards(item):
    awards = normalise_awards(item.get('awards'))
    awards.sort(key=lambda award:(award['id']!='emmy',-int(award.get('year') or 0)))
    groups={}
    for award in awards:
        groups.setdefault(award['id'],[]).append(award)
    output=[]
    for ceremonies in groups.values():
        award=ceremonies[0]
        years=sorted({ceremony['year'] for ceremony in ceremonies if ceremony.get('year')})
        period='–'.join([years[0],years[-1]]) if len(years)>1 else ''.join(years)
        results=[{'status':result['status'],'category':f'{ceremony["year"]} · {result["category"]}' if ceremony.get('year') else result['category']} for ceremony in ceremonies for result in ceremony['results']]
        output.append({'name':award['name'],'image':award['image'],'year':period,'results':results})
    return output


def awards_html(item,prefix='../'):
    source=render.generate_awards_html(grouped_awards(item),prefix).replace('награды фильма','награды сериала')
    source=source.replace('>Эмми</h3>','>Эмми®</h3>')
    source=re.sub(r'(\d{4}–\d{4}) год',r'\1',source)
    def compact(match):
        rows=re.findall(r'<li>.*?</li>',match[1],re.S)
        if len(rows)<=5:return match[0]
        return '<ul>'+''.join(rows[:5])+'</ul><details class="series-award-more"><summary>Ещё '+str(len(rows)-5)+'</summary><ul>'+''.join(rows[5:])+'</ul></details>'
    return re.sub(r'<ul>(.*?)</ul>',compact,source,flags=re.S)


def related_html(item,items,output):
    genres=set(str(item.get('genre') or '').lower().split(','))
    local=[show for show in items if show['id']!=item['id']]
    local.sort(key=lambda show:len(genres & set(str(show.get('genre') or '').lower().split(','))),reverse=True)
    cards=[]
    for show in local[:10]:
        cards.append({'title':show['title'],'year':show.get('year') or '', 'poster':show.get('poster') or '', 'url':f"series_{show['id']}.html",'topics':series_topics(show)})
    for recommendation in item.get('related',[]):
        if len(cards)>=12:
            break
        if not safe_url(recommendation.get('url')) or recommendation.get('title') in {card['title'] for card in cards}:
            continue
        cards.append(recommendation)
    return ''.join(f'<a class="film-related-card" data-series-topics="{render.text(render.script_json([label.casefold().replace("ё","е") for _,label in render.topics({"topics":series_topics(card)})]))}" href="{render.text(card["url"])}" {"hidden" if index>=4 else ""}><div class="film-related-art"><img src="{render.text(thumbnail(render.media_url(card.get("poster"), output)) or render.EMPTY_IMAGE)}" alt="Постер: {render.text(card["title"])}" width="300" height="450" loading="lazy"></div><h3>{render.text(card["title"])}</h3><p>{render.text(card.get("year") or "")}</p></a>' for index,card in enumerate(cards)) or '<p class="series-empty">Добавьте ещё сериалы, чтобы появились рекомендации.</p>'


def rating_widget(overall=False):
    kind='overall' if overall else 'episode'
    label='Ваша оценка'
    if not overall:
        return f'<div data-episode-rating class="series-rating-widget"><div class="series-rating-heading"><p class="series-rating-caption">{label}</p><output class="detail-rating-value" data-score aria-live="polite"></output></div><div class="series-rating-row"><button type="button" data-rating-step="-0.5" aria-label="Уменьшить оценку">−</button><div class="series-rating-middle"><div class="detail-stars" data-stars role="group" aria-label="Оценить серию"></div></div><button type="button" data-rating-step="0.5" aria-label="Увеличить оценку">+</button></div><button class="detail-clear" type="button" data-clear-rating>Снять оценку</button><p class="series-rating-sync" data-rating-sync role="status" hidden></p></div>'
    return f'<div data-{kind}-rating class="series-rating-widget {"series-overall film-personal-rating" if overall else ""}"><p class="series-rating-caption">{label}</p><div class="series-rating-row"><button type="button" data-rating-step="-0.5" aria-label="Уменьшить оценку">−</button><div class="series-rating-middle"><div class="detail-stars" data-stars role="group" aria-label="{label}"></div><output class="detail-rating-value" data-score aria-live="polite"></output></div><button type="button" data-rating-step="0.5" aria-label="Увеличить оценку">+</button></div><button class="detail-clear" type="button" data-clear-rating>Снять оценку</button></div>'


def facts_html(item, facts):
    rows=[]
    for label,value in facts:
        if not value:continue
        content=render.text(value)
        if label=='Телеканал':
            content=f'<a class="detail-company-link" href="#series-studio">{content}</a>'
        rows.append(f'<div class="film-fact-row"><dt>{label}</dt><dd>{content}</dd></div>')
    directors=[]
    for person in item.get('directors',[]):
        name=render.text(person.get('name'));url=safe_url(person.get('url'))
        if name:directors.append(f'<a class="detail-person-link" href="{render.text(url)}" target="_blank" rel="noopener noreferrer">{name}</a>' if url else name)
    if directors:
        content=', '.join(directors[:4])
        if len(directors)>4:content+=f'<details class="detail-directors-more"><summary>Ещё {len(directors)-4}</summary><span>'+', '.join(directors[4:])+'</span></details>'
        rows.append(f'<div class="film-fact-row"><dt>Режиссёры</dt><dd>{content}</dd></div>')
    return ''.join(rows)


def build_series_pages(items, output_dir, requested=None):
    output=Path(output_dir).resolve()
    items=[update_duration(dict(item)) for item in items]
    save_series(items,output)
    items=apply_series_overrides(items,output)
    template=TEMPLATE.read_text(encoding='utf-8')
    icons=json.loads((render.PROJECT_DIR/'assets/detail-icons.json').read_text(encoding='utf-8'))
    filmographies=render.film_people(render.load_movies(output),output,items)
    for item in items:
        page=output/f"series_{item['id']}.html"
        if requested is not None and item['id'] not in requested and page.is_file():
            continue
        episodes=item.get('episodes',[])
        seasons=sorted({episode['season'] for episode in episodes})
        cast,people=cast_and_people(item,filmographies,output)
        source=item.get('sources',{}).get('episodeRatings') or item.get('sources',{}).get('episodes') or ('TMDB' if item.get('tmdb_id') else 'TVmaze')
        rating=next(((name,render.rating_number(item.get(field))) for name,field in [('IMDb','ratingIMDb'),(item.get('rating_label') or 'КП','ratingKP'),('TMDB','ratingTMDB'),('TVmaze','ratingTVmaze')] if render.rating_number(item.get(field)) is not None),None)
        links=' · '.join(f'<a href="{render.text(safe_url(item[field]))}" target="_blank" rel="noopener noreferrer">{name}</a>' for name,field in [('IMDb','imdb_url'),('Кинопоиск','kinopoisk_url'),('TMDB · переводы','tmdb_url')] if safe_url(item.get(field)))
        if not links and item.get('tvmaze_url'):
            links=f'<a href="{render.text(safe_url(item["tvmaze_url"]))}">TVmaze · CC BY-SA</a>'
        frame_credit = safe_url(item.get('episode_stills_credit'))
        if frame_credit and urlsplit(frame_credit).hostname == 'www.tvmaze.com':
            links += (' · ' if links else '') + f'<a href="{render.text(frame_credit)}" target="_blank" rel="noopener noreferrer">Кадры эпизодов · TVmaze · CC BY-SA</a>'
        season_count=len([s for s in item.get('seasons',[]) if s['number']>0])
        year_range='–'.join(str(value) for value in (item.get('year'),item.get('end_year')) if value)
        trailer=item.get('trailer_local') or ''
        # Local trailers are relative to the generated page; signed IMDb media URLs expire.
        trailer_src=trailer if trailer.startswith('trailers/') and (output/trailer).is_file() else ''
        facts=[('Год выхода',item.get('year')),('Сезоны',f'{season_count} · {len(episodes)} серий' if episodes else ''),('Статус',item.get('status')),
               ('Страна',item.get('country')),('Телеканал',item.get('network')),('Длительность серии',duration_text(item))]
        values={'TITLE':item['title'],'SERIES_ID':item['id'],'ORIGINAL_TITLE':item.get('original_title') or '',
                'BASE_PATH':render.base_path(output),'POSTER':render.media_url(item.get('poster'), output) or render.EMPTY_IMAGE,
                'BACKDROP':render.media_url(item.get('backdrop') or item.get('poster'), output) or render.EMPTY_IMAGE,
                'STATUS':item.get('status') or '', 'YEAR':item.get('year') or '', 'GENRE':item.get('genre') or '',
                'AGE':item.get('age') or '', 'DESCRIPTION':item.get('description') or '',
                'SEASON_COUNT':season_count or '—', 'SEASON_LABEL':f'{season_count} {plural(season_count,("сезон","сезона","сезонов"))}',
                'EPISODE_COUNT':len(episodes) or item.get('episode_count') or '—', 'RATING':f'{rating[0]} {score_text(rating[1])}' if rating else '—',
                'RATING_SOURCE':rating[0] if rating else source, 'RATING_VALUE':str(rating[1]).replace('.',',') if rating else '—',
                'RATING_URL':safe_url((item.get('imdb_url') if rating and rating[0] == 'IMDb' else item.get('kinopoisk_url')) or item.get('imdb_url') or item.get('tmdb_url') or item.get('tvmaze_url')) or '#episodes',
                'VOTES':f'{item["imdb_votes"]:,} оценок'.replace(',',' ') if item.get('imdb_votes') else '',
                'YEAR_RANGE':year_range, 'TRAILER_SRC':trailer_src,
                'EPISODE_RATING_SOURCE':source}
        values={key:render.text(value) for key,value in values.items()}
        legacy_id='game-of-thrones' if item.get('kinopoisk_id')=='464963' or item.get('tmdb_id')==1399 else ''
        values.update({'DETAIL_DATA':render.script_json({'icons':icons,'episodes':episodes,'imported':True,'ratingSource':source,'legacyMediaId':legacy_id,
                                                        'episodeContext':episode_context(item,output)}),
          'TRAILER_HIDDEN':'' if trailer_src else 'hidden',
          'TRAILER_LINK':render.trailer_link(item.get('trailer_page') or item.get('trailer_url'),trailer_src),
          'IMDB_ATTRIBUTION':'<small class="series-imdb-attribution">Information courtesy of <a href="https://www.imdb.com/">IMDb</a>. Used with permission.</small>' if source == 'IMDb' else '',
          'GENRES_HTML':''.join(f'<button type="button" data-series-tag="{render.text(label.casefold().replace("ё","е"))}" aria-pressed="false" aria-label="Похожие сериалы: {render.text(label)}">{render.text(label)}</button>' for _,label in render.topics({'topics':series_topics(item)})),
          'OVERALL_RATING':rating_widget(True),'EPISODE_RATING':rating_widget(),
          'FACTS_ROWS':facts_html(item,facts),
          'PEOPLE_DATA':render.script_json({'people':people}), 'SOURCE_LINKS':links,'CAST':cast,
          'AWARDS_DATA':render.script_json({award['key']:award for award in normalise_awards(grouped_awards(item))}),
          'AWARDS_LAYOUT_CLASS':'film-awards-switcher'+(' is-single' if len(grouped_awards(item))==1 else ''),
          'AWARDS_HIDDEN':'' if grouped_awards(item) else 'hidden',
          'EYE_ICON':icons.get('eye',''),'HEART_ICON':icons.get('heart',''),'BOOKMARK_ICON':icons.get('bookmark',''),
          'BEST_EPISODES':best_episodes(item,output),'AWARDS':awards_html(item,render.base_path(output)),'RELATED':related_html(item,items,output),
          'WATCH_SECTION':watch_html(item,output,'series'),'RECOMMENDATION_SECTIONS':recommendations(item,items,output,'series'),
          'GALLERY':''.join(still_button(render.media_url(image,output),f'{item["title"]} — кадр {index+1}','series') for index,image in enumerate(item.get('gallery') or [])) or '<p class="series-empty">Кадры пока не загружены.</p>',
          'SEASON_OPTIONS':''.join(f'<option value="{s}">{"Спецвыпуски" if s==0 else str(s)+" сезон"}</option>' for s in seasons),
          'EMPTY_HIDDEN':'hidden' if episodes else '', 'EPISODES_HIDDEN':'' if episodes else 'hidden'})
        source_html=render.PLACEHOLDER.sub(lambda match:values[match[1]],template)
        render.write_atomic(page,source_html)
        if output==render.DEFAULT_OUTPUT_DIR and (item.get('kinopoisk_id')=='464963' or item.get('tmdb_id')==1399):
            # Existing navigation and old saved links open the same current page.
            def root_reference(match):
                attribute,value=match[1],match[2]
                parsed=urlsplit(value)
                if parsed.scheme or value.startswith(('#','/')):
                    return match[0]
                local_path=(output/parsed.path).resolve()
                relative=quote(Path(os.path.relpath(local_path,render.PROJECT_DIR)).as_posix(),safe='/')
                return f'{attribute}="{relative}{"?"+parsed.query if parsed.query else ""}"'
            render.write_atomic(render.PROJECT_DIR/'rate-series.html',re.sub(r'(src|href)="([^"]+)"',root_reference,source_html))
        print('📄 Создана/обновлена HTML-страница: '+str(page))
    render.publish_site_catalog(render.load_movies(output),output)
    from admin_panel.carousels import publish
    publish(output)
    return items
