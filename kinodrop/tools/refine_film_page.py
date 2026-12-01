"""Render the film detail layout without modifying its existing trailer handlers."""
import hashlib
import html
import json
import re
from pathlib import Path


def normalize_svg(svg):
    def root_tag(match):
        tag = re.sub(r'\s+(?:width|height)="[^"]*"', '', match.group())
        return tag.replace('stroke-width="2"', 'stroke-width="1.5"').replace('<svg', '<svg aria-hidden="true"', 1)
    return re.sub(r'<svg\b[^>]*>', root_tag, svg, count=1)


def extract_element(source, tag, element_id):
    start = re.search(rf'<{tag}\b[^>]*\bid="{re.escape(element_id)}"[^>]*>', source)
    if not start:
        raise ValueError(f'Missing element: {element_id}')
    depth = 0
    for match in re.finditer(rf'</?{tag}\b[^>]*>', source[start.start():]):
        depth += -1 if match.group().startswith('</') else 1
        if depth == 0:
            return source[start.start():start.start() + match.end()]
    raise ValueError(f'Unclosed element: {element_id}')


def update_film(root, icons):
    path = root / 'страница с оцениванием фильмов/film_258687.html'
    source = path.read_text(encoding='utf-8')
    source = source.replace('kinodrop-shell.js?v=6', 'kinodrop-shell.js?v=6').replace('kinodrop-detail.js?v=1', 'kinodrop-detail.js?v=2').replace('kinodrop-detail-data.js?v=1', 'kinodrop-detail-data.js?v=2')
    source = re.sub(r'kinodrop-shell.js\?v=\d+', 'kinodrop-shell.js?v=6', source)
    source = re.sub(r'kinodrop-film.css\?v=\d+', 'kinodrop-film.css?v=6', source)
    source = re.sub(r'kinodrop-film.js\?v=\d+', 'kinodrop-film.js?v=7', source)
    if 'kinodrop-film.js' not in source:
        source = source.replace('</head>', '<script defer src="../kinodrop-film.js?v=7"></script>\n</head>', 1)
    if 'kinodrop-awards.js' not in source:
        source = source.replace('</head>', '<link rel="stylesheet" href="../kinodrop-awards.css?v=5">\n<script defer src="../assets/kinodrop-awards-data.js?v=1"></script>\n<script defer src="../kinodrop-awards.js?v=6"></script>\n</head>', 1)
    source = re.sub(r'kinodrop-awards(?:-data)?\.(?:js|css)\?v=\d+', lambda match: match.group().split('?')[0] + '?v=2', source)
    script_blocks = re.findall(r'<script\b[^>]*>.*?</script>', source, re.S)
    protected = hashlib.sha256(''.join(script_blocks).encode()).hexdigest()
    movie = json.loads(path.with_suffix('.json').read_text(encoding='utf-8'))
    text = lambda value: html.escape(str(value))
    rating = extract_element(source, 'div', 'rating-widget-container')
    rating = re.sub(r'\s*data-custom-star(?:-light|-dark|-cinematic)?="[^"]*"', '', rating)

    facts = [
        ('Продолжительность', movie['duration']),
        ('Жанры', movie['genre']),
        ('Возраст', movie['age']),
        ('Год производства', movie['year']),
        ('Страны', movie['country']),
        ('Режиссёр', movie['director']),
        ('Бюджет', movie['budget']),
        ('Сборы в мире', movie['boxoffice']),
        ('Рейтинг Кинопоиска', movie['ratingKP'].replace('.', ',') + ' / 10'),
        ('Рейтинг KinoDrop', movie['ratingSite'].replace('.', ',') + ' / 10'),
    ]
    rows = []
    for label, value in facts:
        content = text(value)
        if label == 'Режиссёр':
            content = f'<a class="film-director-link" data-person="41477" aria-haspopup="dialog" aria-expanded="false" aria-controls="film-person-popover" href="https://www.kinopoisk.ru/name/41477/" target="_blank" rel="noopener noreferrer">{content}</a>'
        rows.append(f'<div class="film-fact-row"><dt>{text(label)}</dt><dd>{content}</dd></div>')

    skeleton = ''.join('<div class="film-comment-skeleton"><i></i><div><b></b><span></span><span></span><em></em></div></div>' for _ in range(3))
    tags = [('space', 'Космос'), ('time', 'Игра со временем'), ('family', 'Семья'), ('survival', 'Выживание'), ('research', 'Исследование'), ('scifi', 'Научная фантастика')]
    tag_buttons = ''.join(f'<button type="button" data-film-tag="{key}" aria-label="Похожие фильмы по теме: {label}">{label}</button>' for key, label in tags)
    primary = f'''<section class="detail-primary detail-shell" aria-labelledby="media-title" data-purpose="movie-primary-details">
      <div class="film-poster-column">
        <div class="slogan-container" aria-label="Слоган фильма"><div class="slogan" title="{text(movie['slogan'])}"><span>«{text(movie['slogan'])}»</span><span aria-hidden="true">«{text(movie['slogan'])}»</span></div></div>
        <figure class="detail-poster"><img src="{text(movie['poster'])}" alt="Постер фильма Интерстеллар" width="300" height="450"></figure>
        <div class="film-personal-rating"><p>Ваша оценка</p>{rating}</div>
        <div class="film-collection-actions" aria-label="Ваша коллекция">
          <button type="button" class="film-collection-action" data-state="watched" aria-pressed="false" data-on-message="Отмечено просмотренным" data-off-message="Отметка снята"><span class="film-action-symbol">{icons['eye']}</span><span>Просмотрено</span></button>
          <button type="button" class="film-collection-action" data-state="favorite" aria-pressed="false" data-on-message="Добавлено в любимое" data-off-message="Удалено из любимого"><span class="film-action-symbol">{icons['heart']}</span><span>Любимое</span></button>
          <button type="button" class="film-collection-action" data-state="planned" aria-pressed="false" data-on-message="Добавлено в планы" data-off-message="Удалено из планов"><span class="film-action-symbol">{icons['bookmark']}</span><span>В планах</span></button>
        </div>
      </div>
      <div class="detail-content film-overview">
        <h2 class="detail-title" id="media-title">{text(movie['title'])}</h2>
        <p class="detail-original">Interstellar</p>
        <div class="detail-meta"><span>{text(movie['year'])}</span><span>{text(movie['duration'])}</span><span class="meta-pill">{text(movie['age'])}</span></div>
        <div class="film-topics" aria-label="Темы фильма">{tag_buttons}</div>
        <div class="film-synopsis"><h3>О фильме</h3><p>{text(movie['description'])}</p></div>
        <div class="film-facts"><h3>Информация о фильме</h3><dl>{''.join(rows)}</dl></div>
      </div>
      <aside class="film-comments" data-purpose="auth-placeholder-card" aria-labelledby="film-comments-title">
        <div class="film-comments-heading"><h2 id="film-comments-title">Комментарии</h2><span>Впечатления зрителей</span></div>
        <div class="film-comments-locked" id="film-sidebar-gate">
          <div class="film-comments-preview" aria-hidden="true">{skeleton}</div>
          <div class="film-comments-gate"><span class="film-comments-icon">{icons['message-square']}</span><h3>Войдите в обсуждение</h3><p>Читайте отзывы зрителей<br>и делитесь впечатлениями.</p><button type="button" id="open-auth-modal-btn">Войти</button><small>Демо-вход без регистрации</small></div>
        </div>
        <div id="film-sidebar-reviews" hidden></div>
        <a class="film-all-reviews" href="#film-reviews" data-review-jump="film-reviews">Все отзывы {icons['arrow-up-right']}</a>
      </aside>
    </section>'''

    source, count = re.subn(r'<section\b[^>]*data-purpose="movie-primary-details"[^>]*>.*?</section>', lambda _: primary, source, count=1, flags=re.S)
    if count != 1:
        raise ValueError('Film primary section was not found')
    source = re.sub(r'<section\b[^>]*class="detail-info detail-shell"[^>]*>.*?</section>\s*', '', source, count=1, flags=re.S)
    if 'kinodrop-film.css' not in source:
        source = source.replace('</head>', '<link rel="stylesheet" href="../kinodrop-film.css?v=6">\n</head>', 1)

    frames = extract_element(source, 'div', 'frames-container')
    award_data = json.loads((root / 'assets/awards/awards-data.json').read_text(encoding='utf-8'))
    (root / 'assets/kinodrop-awards-data.js').write_text('window.KinoAwards = ' + json.dumps(award_data, ensure_ascii=False, indent=2) + ';\n', encoding='utf-8')
    award_cards = []
    for award_id, award in award_data.items():
        featured = award_id == 'oscar'
        winners = [result for result in award['results'] if result['status'] == 'Победа']
        nominees = [result for result in award['results'] if result['status'] == 'Номинация']
        groups = ''.join(f'<div class="award-category-group{ " is-winner" if label == "Победы" else "" }"><h4>{label} <span>({len(results)})</span></h4><ul>' + ''.join(f'<li>{text(result["category"])}</li>' for result in results) + '</ul></div>' for label, results in [('Победы', winners), ('Номинации', nominees)] if results)
        count_parts = []
        for results, forms in [(winners, ('победа', 'победы', 'побед')), (nominees, ('номинация', 'номинации', 'номинаций'))]:
            n = len(results)
            if n:
                word = forms[2] if 11 <= n % 100 <= 14 else forms[0] if n % 10 == 1 else forms[1] if 2 <= n % 10 <= 4 else forms[2]
                count_parts.append(f'{n} {word}')
        award_cards.append(f'''<article class="film-award-card{' is-featured' if featured else ''}" data-award-card="{award_id}" aria-labelledby="award-title-{award_id}">
          <div class="award-card-art award-photo-{award['art']}"><img src="../{text(award['image'])}" alt="Статуэтка премии {text(award['name'])}" loading="lazy" width="160" height="280"></div>
          <div class="award-card-copy"><p class="award-eyebrow">{text(award.get('year', 2015))} год</p><h3 id="award-title-{award_id}" tabindex="-1">{text(award['name'])}</h3><p class="award-compact-category">{' · '.join(count_parts)}</p>
          <div id="award-expanded-{award_id}" class="award-expanded"{' hidden' if not featured else ''}>{groups}</div></div>
          <span class="award-select-arrow" aria-hidden="true">{icons['arrow-up-right']}</span>
          <button class="award-select" type="button" data-award-select="{award_id}" aria-label="Показать награды фильма: {text(award['name'])}" aria-expanded="{'true' if featured else 'false'}" aria-controls="award-expanded-{award_id}"{' hidden' if featured else ''}></button>
        </article>''')
    awards = '<div id="awards-container" data-reveal="award-switcher"><div id="awards-scroller" class="film-awards-switcher">' + ''.join(award_cards) + '</div><p class="award-selection-status" role="status" aria-live="polite"></p></div>'
    people = []
    for name, person_id in movie['actors']:
        if name == movie['director']:
            continue
        people.append(f'<a class="actor-card" data-person="{text(person_id)}" aria-label="{text(name)}" aria-haspopup="dialog" aria-expanded="false" aria-controls="film-person-popover" href="https://www.kinopoisk.ru/name/{text(person_id)}/" target="_blank" rel="noopener noreferrer"><img class="actor-photo" src="https://st.kp.yandex.net/images/actor_iphone/iphone360_{text(person_id)}.jpg" alt="{text(name)}" width="360" height="450" loading="lazy"><div class="actor-name">{text(name)}</div></a>')
    actors = '<div id="actors-container"><div id="actors-scroller">' + ''.join(people) + '</div></div>'
    def media_section(section_id, title, note, container, scroller):
        controls = f'<div class="film-scroll-controls"><button type="button" data-scroll-target="{scroller}" data-scroll-direction="-1" aria-label="{title}: прокрутить влево">{icons["arrow-left"]}</button><button type="button" data-scroll-target="{scroller}" data-scroll-direction="1" aria-label="{title}: прокрутить вправо">{icons["arrow-left"]}</button></div>' if scroller else ''
        return f'<section class="detail-shell film-section film-section-{section_id}" id="{section_id}" aria-labelledby="{section_id}-title"><div class="film-media-heading"><div><h2 id="{section_id}-title">{title}</h2><p>{note}</p></div>{controls}</div>{container}</section>'
    media = media_section('film-media', 'Кадры фильма', 'Мир за пределами Земли', frames, 'gallery-scroller')
    media += media_section('film-cast', 'Актёры', 'Лица этой истории', actors, 'actors-scroller')
    media += media_section('film-awards', 'Награды', 'Победы и номинации «Интерстеллара» на церемониях 2015 года', awards, None)
    source = re.sub(r'<section\b[^>]*\bid="(?:film-cast|film-awards)"[^>]*>.*?</section>\s*', '', source, flags=re.S)
    source, count = re.subn(r'<section\b[^>]*\bid="film-media"[^>]*>.*?</section>', lambda _: media, source, count=1, flags=re.S)
    if count != 1:
        raise ValueError('Film media section was not found')
    # Restore SVG geometry stripped by the first iteration's old icon normalizer.
    for name in ('arrow-up-right',):
        source = re.sub(r'(<a class="watch-card"[^>]*><span>.*?</span>)<svg.*?</svg>\s*(?=</a>)', lambda m: m.group(1) + icons[name].strip() + '\n', source, flags=re.S)

    related = [
        ('Начало', '2010', 'Кристофер Нолан', '447301', 'https://image.tmdb.org/t/p/w500/9gk7adHYeDvHkCSEqAvQNLV5Uge.jpg', 'time scifi'),
        ('Прибытие', '2016', 'Дени Вильнёв', '718811', 'https://image.tmdb.org/t/p/w500/x2FJsf1ElAgr63Y3PNPtJrcmpoe.jpg', 'time family research scifi'),
        ('Марсианин', '2015', 'Ридли Скотт', '841700', 'https://image.tmdb.org/t/p/w500/5BHuvQ6p9kfc091Z8RiFNhCwL4b.jpg', 'space survival research scifi'),
        ('Бегущий по лезвию 2049', '2017', 'Дени Вильнёв', '589290', 'https://image.tmdb.org/t/p/w500/gajva2L0rPYkEWjzgFlBXCAVBE5.jpg', 'scifi'),
    ]
    cards = ''.join(f'<a class="film-related-card" data-film-topics="{topics}" href="https://www.kinopoisk.ru/film/{film_id}/" target="_blank" rel="noopener noreferrer" aria-label="{text(title)} ({year}) — открыть на Кинопоиске"><div class="film-related-art"><img src="{poster}" alt="Постер фильма {text(title)}" width="300" height="450" loading="lazy"><span>{icons["arrow-up-right"]}</span></div><h3>{text(title)}</h3><p>{year} · {text(director)}</p></a>' for title, year, director, film_id, poster, topics in related)
    recommendations = f'<section class="detail-shell film-related" id="film-related" tabindex="-1" aria-labelledby="film-related-title"><div class="film-media-heading"><div><h2 id="film-related-title">Смотрите также</h2><p id="film-related-caption" aria-live="polite">Если хочется остаться в этой атмосфере</p></div><button type="button" class="film-text-button" id="film-reset-topic" hidden>Все фильмы</button></div><div class="film-related-grid">{cards}</div></section>'
    ratings = '<option value="">Без оценки</option>' + ''.join(f'<option value="{n / 2:g}">{n / 2:g} / 5</option>' for n in range(1, 11))
    reviews = f'''<section class="detail-shell film-section film-reviews" id="film-reviews" tabindex="-1" aria-labelledby="film-reviews-title">
      <div class="film-media-heading"><div><h2 id="film-reviews-title">Отзывы и комментарии</h2><p>Что остаётся после финальных титров</p></div><label class="film-review-sort">Порядок<select id="film-review-sort"><option value="new">Сначала новые</option><option value="rating">Высокие оценки</option></select></label></div>
      <div class="film-reviews-layout"><div><p class="film-review-examples">Три примера отзывов для знакомства с обсуждением.</p><div id="film-review-feed"></div></div>
        <div class="film-review-composer"><h3>Ваше впечатление</h3><p>О чём хочется поговорить после просмотра?</p>
          <div id="film-compose-gate"><button type="button" data-comment-login>Войти и написать</button><small>Демо-вход без регистрации</small></div>
          <form id="film-review-form" hidden><label for="film-review-author">Ваше имя</label><input id="film-review-author" name="author" autocomplete="nickname" maxlength="32" required placeholder="Как к вам обращаться">
            <label for="film-review-rating">Оценка фильма</label><select id="film-review-rating" name="rating">{ratings}</select>
            <label for="film-review-body">Комментарий</label><textarea id="film-review-body" name="body" required maxlength="2000" rows="6" placeholder="Что понравилось, а что вызвало вопросы?"></textarea>
            <label class="film-spoiler-check"><input name="spoiler" type="checkbox">Есть спойлеры</label><button type="submit">Добавить комментарий</button><small>Сохраняется в этом браузере</small>
          </form>
        </div>
      </div>
    </section>'''
    source = re.sub(r'<section\b[^>]*\bid="film-related"[^>]*>.*?</section>\s*', '', source, count=1, flags=re.S)
    source = re.sub(r'<section\b[^>]*\bid="film-reviews"[^>]*>.*?</section>\s*', '', source, count=1, flags=re.S)
    source = re.sub(r'<section\b[^>]*\bid="film-ratings"[^>]*>.*?</section>\s*', '', source, count=1, flags=re.S)
    source = re.sub(r'<section\b[^>]*\bid="film-history"[^>]*>.*?</section>\s*', '', source, count=1, flags=re.S)
    statistics = f'''<section class="detail-shell film-section film-ratings" id="film-ratings" aria-labelledby="film-ratings-title">
      <div class="film-rating-panel"><div class="film-rating-summary"><p class="film-award-kicker">Голоса зрителей</p><h2 id="film-ratings-title">Оценки в отзывах</h2><div class="film-rating-average">{icons['star']}<strong id="film-rating-average">—</strong><span>из 10</span></div><p id="film-rating-count"></p><a href="#film-reviews" data-review-jump="film-reviews">Читать отзывы {icons['arrow-up-right']}</a></div>
      <div class="film-rating-graph"><div class="film-rating-graph-head"><span>Распределение оценок</span><output id="film-rating-tooltip" aria-live="polite">Наведите на столбец</output></div><div class="film-rating-chart" id="film-rating-chart" role="group" aria-label="Распределение оценок от 1 до 10"></div><div class="film-rating-graph-foot"><span>На основе отзывов на этой странице</span><button type="button" id="film-rating-reset" hidden>Все оценки</button></div></div></div>
    </section>'''
    source = source.replace('<section class="detail-shell film-section film-section-film-media"', statistics + '\n<section class="detail-shell film-section film-section-film-media"', 1)
    history = '<section class="detail-shell film-section film-history" id="film-history" aria-labelledby="film-history-title"><div class="film-media-heading"><div><h2 id="film-history-title">Вы недавно смотрели</h2><p>Недавно открытые фильмы, сериалы и игры</p></div></div><div id="film-history-track" class="film-history-track" tabindex="0" role="region" aria-label="История недавно открытых страниц"></div></section>'
    source = source.replace('</main>', reviews + '\n' + recommendations + '\n' + history + '\n  </main>', 1)
    popover = '<div class="film-person-popover" id="film-person-popover" role="dialog" aria-label="Карточка персоны" hidden></div>'
    source = re.sub(r'<div class="film-person-popover"[^>]*>.*?</div>\s*', '', source, count=1, flags=re.S)
    source = source.replace('</main>', '</main>\n' + popover, 1)

    after_scripts = re.findall(r'<script\b[^>]*>.*?</script>', source, re.S)
    assert hashlib.sha256(''.join(after_scripts).encode()).hexdigest() == protected, 'Inline scripts changed during layout update'
    path.write_text(source, encoding='utf-8')
    print('Film layout updated. Existing inline scripts, including trailer behavior, unchanged.')


if __name__ == '__main__':
    root = Path(__file__).resolve().parent.parent
    raw_icons = json.loads((root / 'assets/detail-icons.json').read_text(encoding='utf-8'))
    icons = {name: normalize_svg(svg) for name, svg in raw_icons.items()}
    update_film(root, icons)
