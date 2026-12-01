import json
import re
from pathlib import Path
from refine_film_page import normalize_svg, update_film

ROOT = Path(__file__).resolve().parent.parent
ICONS = json.loads((ROOT / 'assets/detail-icons.json').read_text(encoding='utf-8'))
EPISODES = json.loads((ROOT / 'assets/series-episodes.json').read_text(encoding='utf-8'))

def icon(name):
    return normalize_svg(ICONS[name])

ICONS = {name: icon(name) for name in list(ICONS)}
(ROOT / 'assets/kinodrop-detail-data.js').write_text('window.KinoDetailData = ' + json.dumps({'icons':ICONS,'episodes':EPISODES},ensure_ascii=False) + ';\n',encoding='utf-8')

def actions(kind):
    verb = 'Пройдена' if kind == 'game' else 'Просмотрено'
    return f'''<div class="detail-action-row" aria-label="Ваша коллекция">
      <button class="detail-action" type="button" data-state="watched" aria-pressed="false" data-on-message="{'Игра отмечена пройденной' if kind == 'game' else 'Отмечено просмотренным'}" data-off-message="Отметка снята">{ICONS['check' if kind == 'game' else 'eye']}<span>{verb}</span></button>
      <button class="detail-action" type="button" data-state="favorite" aria-pressed="false" data-on-message="Добавлено в любимое" data-off-message="Удалено из любимого">{ICONS['heart']}<span>Любимое</span></button>
      <button class="detail-action" type="button" data-state="planned" aria-pressed="false" data-on-message="Добавлено в планы" data-off-message="Удалено из планов">{ICONS['bookmark']}<span>В планах</span></button>
    </div>'''

def rating(label, attr='data-overall-rating'):
    return f'''<div {attr}><div class="detail-rating-label"><span>{label}</span><output class="detail-rating-value" data-score>Пока без оценки</output></div><div class="detail-stars" data-stars role="group" aria-label="{label}, от 0,5 до 5"></div><div class="detail-rating-helper"><span>Шаг 0,5</span><button class="detail-clear" type="button" data-clear-rating>Снять оценку</button></div></div>'''

def journal(kind, film_rating=''):
    label = 'Весь сериал' if kind == 'series' else 'Ваша оценка'
    return f'''<aside class="detail-journal" aria-label="Личный дневник">
      <div class="detail-journal-top"><p class="detail-overline">Ваша коллекция</p>{ICONS['bookmark']}</div><h2>Оставьте впечатление</h2>
      {actions(kind)}{film_rating or rating(label)}
      <form data-journal><label class="detail-label" for="detail-note">Личная заметка</label><textarea class="detail-textarea" id="detail-note" maxlength="2000" placeholder="Что хочется запомнить?" rows="3"></textarea><button class="detail-save" type="submit">{ICONS['check']}Сохранить заметку</button></form>
      <p class="detail-storage-note">Сохраняется на этом устройстве</p>
      {'<button id="open-auth-modal-btn" class="detail-journal-auth" type="button">Войти в аккаунт</button>' if kind == 'film' else ''}
    </aside>'''

def head(title):
    return f'''<!doctype html><html lang="ru" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#08090d"><title>{title} — KinoDrop</title>
    <link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="kinodrop-shell.css?v=2"><link rel="stylesheet" href="kinodrop-detail.css?v=1"><script src="assets/anime.umd.min.js" defer></script><script src="kinodrop-catalog.js?v=4" defer></script><script src="kinodrop-shell.js?v=6" defer></script><script src="assets/kinodrop-detail-data.js?v=1" defer></script><script src="kinodrop-detail.js?v=1" defer></script></head>'''

def footer(copy):
    return f'''<footer class="detail-footer"><div class="detail-shell"><a href="index.html">KinoDrop</a><span>{copy}</span></div></footer><div class="detail-status" data-detail-status role="status" aria-live="polite"></div></body></html>'''

series_art = next(e for e in EPISODES if e['season'] == 1 and e['number'] == 1)['image']['original']
series = head('Игра престолов (2011–2019)') + f'''
<body class="detail-page series-page" data-detail="series" data-media-id="game-of-thrones"><header class="site-header"></header>
<section class="detail-hero" aria-label="Обложка сериала"><img src="{series_art}" alt="Вестерос — мир Игры престолов" fetchpriority="high"><div class="detail-hero-copy detail-shell"><p>HBO · 2011 — 2019</p><h2>У каждой истории<br>есть свой сезон.</h2><p class="detail-hero-note">Ваш путь по Вестеросу, эпизод за эпизодом.</p></div></section>
<main class="detail-main"><section class="detail-primary detail-shell" aria-labelledby="media-title">
<div><figure class="detail-poster"><img src="https://image.tmdb.org/t/p/w500/1XS1oqL89opfnbLl8WnZY1O1uJx.jpg" alt="Постер сериала Игра престолов" width="190" height="285"><figcaption class="detail-poster-tag">HBO ORIGINAL</figcaption></figure><p class="detail-poster-note">«Когда играешь в престолы,<br>либо побеждаешь, либо умираешь»</p></div>
<div class="detail-content"><a class="detail-breadcrumb" href="series.html">{ICONS['arrow-left']}Все сериалы</a><h1 class="detail-title" id="media-title">Игра престолов</h1><p class="detail-original">Game of Thrones</p><div class="detail-meta"><span>2011–2019</span><span>8 сезонов</span><span>73 эпизода</span><span class="meta-pill">18+</span></div><p class="detail-director">Создатели <strong>Дэвид Бениофф, Д. Б. Уайсс</strong></p><p class="detail-description">Семь королевств, один Железный трон. Пока великие дома борются за власть, за Стеной пробуждается древняя угроза. История о верности, выборе и цене, которую приходится за него платить.</p><div class="detail-inline-stats"><div class="detail-inline-stat"><strong>8</strong><small>Сезонов</small></div><div class="detail-inline-stat"><strong>73</strong><small>Эпизода</small></div><div class="detail-inline-stat"><strong class="score" data-series-progress>0 / 73</strong><small>Ваш просмотр</small></div></div><nav class="detail-section-links" aria-label="На этой странице"><a href="#episodes">Сезоны и эпизоды ↓</a><a href="https://www.hbo.com/game-of-thrones" target="_blank" rel="noopener noreferrer">Страница HBO ↗</a></nav></div>{journal('series')}
</section>
<section class="detail-lower detail-shell" id="episodes" aria-labelledby="episodes-title"><div class="detail-section-heading"><div><p class="detail-overline">Большая история в деталях</p><h2 id="episodes-title">От первой серии до финала</h2><p>Оценка всего сериала и оценки эпизодов — независимо друг от друга.</p></div></div>
<div class="episode-overview"><div class="episode-map-head"><div><h3>Карта эпизодов</h3><p data-map-caption>Рейтинг TVmaze · шкала от 1 до 10</p></div><div class="detail-segment" role="group" aria-label="Источник оценок"><button type="button" data-chart-mode="community" aria-pressed="true">TVmaze</button><button type="button" data-chart-mode="personal" aria-pressed="false">Мои оценки</button></div></div><div class="episode-heatmap" data-episode-map aria-label="Оценки всех эпизодов по сезонам"></div><div class="episode-map-note"><span data-map-progress>Просмотрено 0 из 73</span><span>Нажмите на оценку, чтобы открыть эпизод</span></div></div>
<div class="episode-workspace"><div class="season-browser"><div class="season-toolbar"><h3 data-season-title>1 сезон</h3><label><span class="detail-label">Выбрать сезон</span><select data-season-select aria-label="Выбрать сезон">{''.join(f'<option value="{s}">{s} сезон</option>' for s in range(1,9))}</select></label></div><div class="episode-chart" data-episode-chart role="group" aria-label="График оценок выбранного сезона"></div><p class="detail-poster-note" data-season-average></p><div class="episode-list" data-episode-list></div></div>
<aside class="episode-editor" data-episode-editor aria-label="Выбранный эпизод"><p class="detail-overline" data-episode-code></p><h3></h3><img alt="" loading="lazy" width="272" height="153">{rating('Ваша оценка эпизода','data-episode-rating')}<button type="button" class="detail-action" data-episode-watched aria-pressed="false">Отметить просмотренным</button><p class="episode-community"><a data-episode-source href="https://www.tvmaze.com/shows/82/game-of-thrones" target="_blank" rel="noopener noreferrer">TVmaze</a> · <span data-community-score></span></p></aside></div>
</section></main>''' + footer('Сезоны проходят. Впечатления остаются.')
(ROOT / 'rate-series.html').write_text(series,encoding='utf-8')

# Games use the maintained template and the single Hades fixture.
from build_game_page import build_game_page
build_game_page()

update_film(ROOT, ICONS)
print('Updated detail pages and shared assets.')

