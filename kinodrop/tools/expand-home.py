"""Build KinoDrop's static home and the two data-driven destination shells."""
from pathlib import Path
import html
import json

ROOT = Path(__file__).resolve().parent.parent


def snapshot(path):
    source = (ROOT / path).read_text(encoding='utf-8')
    return json.loads(source.split(' = ', 1)[1].rstrip(';\n'))


def esc(value):
    return html.escape(str(value), quote=True)


def icon(name='arrow'):
    paths = {'arrow': '<path d="M4 12h16m-6-6 6 6-6 6"/>',
             'right': '<path d="m9 5 7 7-7 7"/>', 'left': '<path d="m15 5-7 7 7 7"/>',
             'back': '<path d="M20 12H4m6-6-6 6 6 6"/>',
             'plus': '<path d="M12 5v14M5 12h14"/>',
             'star': '<path d="m12 2.7 2.9 5.8 6.4.9-4.7 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4L3 9.4l6.2-.9Z"/>'}
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + paths[name] + '</svg>'


data = snapshot('assets/home/home-data.js')
editorial = snapshot('assets/home/editorial-data.js')
releases = snapshot('assets/home/new-releases-data.js')
discovery = snapshot('assets/home/discovery-data.js')
monthly = snapshot('assets/home/monthly-data.js')


def item_url(item):
    return item.get('href') or 'title.html?id=' + item['id'].replace(':', '%3A')


def plan(item):
    return f'<button class="home-plan" type="button" data-home-plan="{esc(item["id"])}" aria-pressed="false" aria-label="Добавить в планы: {esc(item["title"])}">{icon("plus")}<span>В планы</span></button>'


def score(item):
    if item.get('rating') is None:
        return ''
    return f'<span class="home-score" aria-label="Оценка {item["rating"]} из 10">{icon("star")}{str(item["rating"]).replace(".", ",")}</span>'


def card(item, extra=''):
    return f'''<article class="home-card {extra}"><a class="home-card-target" href="{esc(item_url(item))}" aria-label="{esc(item['title'])}"><span class="home-card-image"><img src="{esc(item['poster'])}" alt="" width="300" height="450" loading="lazy" decoding="async"></span><strong class="home-card-title">{esc(item['title'])}</strong><span class="home-card-meta">{esc(item['year'])} · {esc(item.get('genre') or item.get('genres',[''])[0])}</span></a></article>'''


def monthly_card(item, position):
    badge = f'<span class="home-card-badge">{str(item["rating"]).replace(".", ",")}</span>' if item.get('rating') is not None else ''
    save = plan(item).replace('class="home-plan"', 'class="home-plan monthly-save"')
    return f'''<li class="monthly-entry" value="{position}" data-position="{position}"><a class="monthly-poster-link" href="{esc(item_url(item))}" aria-label="{position} место: {esc(item['title'])}"><span class="monthly-poster-stage"><span class="monthly-rank" aria-hidden="true">{position}</span><span class="monthly-poster-art"><img src="{esc(item['poster'])}" alt="" width="300" height="450" loading="lazy">{badge}</span></span><span class="monthly-entry-copy"><strong>{esc(item['title'])}</strong><span>{esc(item['year'])} · {esc(item.get('genre',''))}</span></span></a>{save}</li>'''


def release_layout():
    items = releases['movies']
    first = items[0]
    backgrounds = ''.join(f'<img class="release-atmosphere{" is-visible" if i == 0 else ""}" data-release-atmosphere data-artwork="scene" src="{esc(first.get("image") or first["poster"])}" alt="" width="1200" height="700" fetchpriority="high">' for i in range(2))
    posters = ''.join(f'''<button type="button" class="release-poster" style="--offset:{i if i < 3 else -1};--distance:{i if i < 3 else 1}" data-release-select="{i}" aria-pressed="{str(i == 0).lower()}" aria-label="Выбрать: {esc(item['title'])}"><span class="release-poster-art"><img draggable="false" src="{esc(item['poster'])}" alt="" width="300" height="450" loading="{'eager' if i < 2 else 'lazy'}"></span></button>''' for i,item in enumerate(items))
    return f'''<article class="release-theater" data-release-theater>
      {backgrounds}
      <div class="release-copy" data-release-copy><span class="home-label">{esc(first['releaseLabel'])}</span><h2>{esc(first['title'])}</h2><div class="release-meta">{esc(first['year'])} · {esc(first['genre'])}</div><p>{esc(first['description'])}</p><div class="home-actions"><a class="home-primary" href="{esc(item_url(first))}" aria-label="Подробнее: {esc(first['title'])}">Подробнее {icon()}</a>{plan(first)}</div></div>
      <div class="release-gallery"><div class="release-scene" role="group" aria-label="Выберите новинку" data-release-stage>{posters}</div><div class="release-navigation"><span class="release-caption">Выбери свою историю</span><div class="release-arrows"><button type="button" class="home-round" data-release-prev aria-label="Предыдущая новинка">{icon('left')}</button><button type="button" class="home-round" data-release-next aria-label="Следующая новинка">{icon('right')}</button></div></div></div>
      <div class="release-position" aria-hidden="true">{''.join(f'<i data-release-marker="{i}" class="{"is-active" if i == 0 else ""}"></i>' for i in range(len(items)))}</div>
    </article>'''


def page_head(title, page):
    return f'''<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="theme-color" content="#080a0d">
  <meta name="description" content="KinoDrop — фильмы, сериалы и подборки под ваше настроение.">
  <title>{esc(title)}</title>
  <link rel="stylesheet" href="kinodrop-home-refresh.css?v=2">
  <link rel="stylesheet" href="kinodrop-home-experience.css?v=nov30">
  <link rel="stylesheet" href="kinodrop-shell.css?v=nov30">
  <script src="assets/anime.umd.min.js" defer></script>
  <script src="kinodrop-catalog.js?v=4" defer></script>
  <script src="assets/home/home-data.js?v=1" defer></script>
  <script src="assets/home/editorial-data.js?v=2" defer></script>
  <script src="assets/home/new-releases-data.js?v=1" defer></script>
  <script src="assets/home/discovery-data.js?v=2" defer></script>
  <script src="assets/home/monthly-data.js?v=1" defer></script>
  <script src="kinodrop-home.js?v=nov30" defer></script>
  {'<script src="assets/home/home-motion.bundle.js?v=3" defer></script>' if page == 'home' else ''}
  <script src="kinodrop-shell.js?v=nov30" defer></script>
</head>
<body class="home-page" data-home-page="{page}">
<a class="home-skip" href="#home-content">К содержимому</a>
<header class="site-header" id="site-header"><a href="index.html">KinoDrop</a><nav aria-label="Основная навигация"><a href="movies.html">Фильмы</a><a href="series.html">Сериалы</a></nav></header>
<main class="home-main" id="home-content" tabindex="-1">
'''


footer = '''</main>
<footer class="home-footer"><div><a href="index.html"><strong>KinoDrop</strong></a><span>Личный архив впечатлений.</span></div><nav aria-label="Больше в KinoDrop"><a href="oscars.html">Оскар</a></nav><span>© 2026 KinoDrop</span></footer>
<div class="home-status" role="status" aria-live="polite" data-home-status></div>
</body>
</html>
'''

tabs = ''.join(f'<button type="button" role="tab" id="release-tab-{key}" data-release-tab="{key}" aria-controls="home-release-panel" aria-selected="{str(i == 0).lower()}" tabindex="{0 if i == 0 else -1}">{label}</button>' for i, (key, label) in enumerate([('movies','Фильмы'),('series','Сериалы'),('games','Игры')]))
home = page_head('KinoDrop — новое и любимое', 'home')
home += f'''<section class="home-releases home-container" id="home-releases" aria-labelledby="home-releases-title" data-reveal>
  <div class="home-heading"><div><span class="home-label home-eyebrow">В фокусе / 2026</span><h1 id="home-releases-title">Новые истории.<br><span>Твой следующий выбор.</span></h1><p class="home-note">Новинки кино, сериалов и игр — всё начинается с любопытства.</p></div><div class="release-tabs" role="tablist" aria-label="Новинки по разделам">{tabs}</div></div>
  <div id="home-release-panel" role="tabpanel" tabindex="0" aria-labelledby="release-tab-movies" data-release-panel>{release_layout()}</div>
  <span class="home-visually-hidden" role="status" aria-live="polite" data-release-status></span>
</section>
<nav class="home-jump-links home-container" aria-label="Разделы главной"><span>Найти своё</span><a href="#home-mood">Под настроение</a><a href="#home-monthly">Топ‑10 месяца</a><a href="#home-series">Сериалы</a><a href="#home-genres">Жанры {icon('right')}</a></nav>
<section class="home-section home-container" id="home-plans" hidden aria-labelledby="home-plans-title"><div class="home-heading"><h2 id="home-plans-title">На потом</h2></div><div class="home-rail" tabindex="0" role="region" aria-label="Ваши планы" data-home-plans></div></section>
'''

first_mood = discovery['moods'][0]
all_items = {item['id']:item for source in [data, releases] for group in ['movies','series','games'] for item in source[group]}
all_items.update({item['id']:item for item in editorial['items']})
kind_labels = {'film':'Фильм', 'series':'Сериал', 'game':'Игра'}
mood_cards = ''.join(card(all_items[id], 'mood-card').replace('<a class="home-card-target"', f'<span class="mood-card-kind">{kind_labels[all_items[id]["kind"]]}</span><a class="home-card-target"') for id in first_mood['ids'])
mood_buttons = ''.join(f'<button type="button" data-mood="{item["id"]}" aria-pressed="{str(i == 0).lower()}" aria-controls="home-mood-result">{esc(item["label"])}</button>' for i,item in enumerate(discovery['moods']))
home += f'''<section class="home-section home-container" id="home-mood" aria-labelledby="home-mood-title" data-reveal><div class="home-heading"><div><h2 id="home-mood-title">Как хочется провести вечер?</h2><p class="home-note">Выбери настроение — найдём фильм, сериал и игру.</p></div></div><div class="mood-panel"><div class="mood-controls" role="group" aria-label="Выберите настроение">{mood_buttons}</div><div class="mood-layout" id="home-mood-result" data-mood-result><div class="mood-scene"><img class="mood-scene-image" src="{esc(first_mood['image'])}" alt="" width="900" height="700" loading="lazy"><span class="mood-scene-caption">{esc(first_mood['sceneLabel'])}</span><div class="mood-copy"><span class="home-label">Твоя волна</span><h3>{esc(first_mood['title'])}</h3><p>{esc(first_mood['description'])}</p><a class="mood-scene-link" href="{esc(item_url(all_items[first_mood['ids'][0]]))}" aria-label="Начать с фильма: {esc(all_items[first_mood['ids'][0]]['title'])}">Начать с фильма {icon()}</a></div></div><div class="mood-picks"><div class="mood-picks-heading"><span>Фильм и сериал под настроение</span><span class="mood-picks-dot" aria-hidden="true"></span></div><div class="mood-cards">{mood_cards}</div></div></div></div><span class="home-visually-hidden" role="status" data-mood-status></span></section>
'''

monthly_tabs = ''.join(f'<button type="button" role="tab" id="monthly-tab-{key}" data-monthly-tab="{key}" aria-controls="home-monthly-panel" aria-selected="{str(i == 0).lower()}" tabindex="{0 if i == 0 else -1}">{label}</button>' for i,(key,label) in enumerate([('movies','Фильмы'),('series','Сериалы'),('games','Игры')]))
monthly_rows = ''.join(monthly_card(all_items[id],position) for position,id in enumerate(monthly['movies'],1))
home += f'''<section class="home-section home-container home-monthly" id="home-monthly" aria-labelledby="home-monthly-title" data-reveal><div class="home-heading"><div><span class="home-label home-eyebrow">{esc(monthly['basis'])} / <time datetime="{monthly['month']}">{esc(monthly['label'])}</time></span><h2 id="home-monthly-title">Топ‑10 месяца</h2></div><div class="release-tabs monthly-tabs" role="tablist" aria-label="Топ месяца по разделам">{monthly_tabs}</div></div><div class="monthly-toolbar"><p>Десять историй, которые останутся с тобой.</p><div class="monthly-scroll-tools"><span>Листай десятку</span><button type="button" class="home-round" data-monthly-prev aria-controls="home-monthly-track" aria-label="Предыдущие места в топе" disabled>{icon('left')}</button><button type="button" class="home-round" data-monthly-next aria-controls="home-monthly-track" aria-label="Следующие места в топе">{icon('right')}</button></div></div><div id="home-monthly-panel" role="tabpanel" tabindex="-1" aria-labelledby="monthly-tab-movies" data-monthly-panel><ol id="home-monthly-track" class="monthly-track" role="list" tabindex="0" aria-label="Фильмы: десять историй месяца" data-monthly-track>{monthly_rows}</ol></div><span class="home-visually-hidden" role="status" data-monthly-status></span></section>
'''

logan = editorial['collections']['logan']
home += f'''<section class="home-section home-container" id="home-logan" aria-labelledby="home-logan-title" data-reveal>
  <div class="home-heading"><div><h2 id="home-logan-title">Логан. Больше, чем супергерой.</h2><p class="home-note">Три главы одной истории.</p></div><a class="home-more" href="collection.html?id=logan">Вся подборка {icon('right')}</a></div>
  <div class="home-franchise"><a class="franchise-lead" href="collection.html?id=logan"><img src="assets/home/refresh/logan-wide.jpg" alt="" width="1000" height="600" loading="lazy"><span class="home-label">Росомаха / коллекция</span><h3>Остаться<br>человеком.</h3><p>За силой и бессмертием — человек, которому всё ещё есть что терять.</p><span class="franchise-link">Открыть подборку {icon()}</span></a>{''.join(card(item,'franchise-poster') for item in editorial['items'])}</div>
</section>
'''

home += '''<template data-disabled-home-section="cinema-reel"><section class="home-section home-container" aria-labelledby="home-reel-title" data-reveal><div class="home-reel" data-cinema-reel data-paused="false" data-in-view="false"><div class="reel-heading"><span class="home-label">Коллекция впечатлений</span><h2 id="home-reel-title">Один кадр.<br><span>И ты уже внутри.</span></h2></div><div class="reel-footer"><p>У каждой истории есть свой мир.<br>Найди тот, в котором хочется остаться.</p><a class="home-more" href="#home-collections">Найти свою историю ''' + icon() + '''</a><button type="button" class="reel-pause" aria-pressed="false" data-reel-pause><span data-reel-pause-label>Пауза</span><span class="reel-pause-symbol" aria-hidden="true"></span></button></div></div></section></template>
'''

ranked = sorted((item for item in data['movies'] if item.get('rating') is not None and item['rating'] >= 8.5), key=lambda item: (-item['rating'], item['title']))[:3]
ranked_html = ''
for item in ranked:
    ranked_html += f'''<article class="score-card"><a href="{esc(item_url(item))}"><span class="score-card-art"><img src="{editorial['images'].get(item['id'],item['poster'])}" alt="" width="600" height="330" loading="lazy"></span><div class="score-card-copy"><div><h3>{esc(item['title'])}</h3><p>{esc(item['year'])} · {esc(item['genre'])}</p></div>{score(item)}</div></a></article>'''
home += f'''<section class="home-section home-container" id="home-top-rated" aria-labelledby="home-scores-title" data-reveal><div class="home-heading"><div><h2 id="home-scores-title">Стоит посмотреть</h2><p class="home-note">Кино с оценкой 8,5 и выше.</p></div><a class="home-more" href="movies.html?sort=rating">Больше фильмов {icon('right')}</a></div><div class="home-score-grid" data-home-scores>{ranked_html}</div></section>
'''

home += f'''<section class="home-section home-container" id="home-series" aria-labelledby="home-series-title" data-reveal><div class="home-heading"><div><span class="home-label home-eyebrow">Остаться подольше</span><h2 id="home-series-title">Ладно, ещё одну серию.</h2><p class="home-note">Когда с героями пока не хочется прощаться.</p></div><div class="home-shelf-tools"><a class="home-more" href="collection.html?id=one-more-episode">Вся подборка {icon('right')}</a><button class="home-round" type="button" data-rail-prev aria-label="Предыдущие сериалы">{icon('left')}</button><button class="home-round" type="button" data-rail-next aria-label="Следующие сериалы">{icon('right')}</button></div></div><div class="home-rail series-rail" data-home-series role="region" tabindex="0" aria-label="Сериалы для длинного вечера">{''.join(card(item) for item in data['series'])}</div></section>
'''

tiles = ''
for key, title in [('crime','У каждого свои правила'),('other-worlds','За пределами привычного'),('indie','Небольшие команды. Большие миры.')]:
    collection = editorial['collections'][key]
    tiles += f'''<a class="home-collection-tile" href="collection.html?id={key}"><img src="{collection['image']}" alt="" width="600" height="340" loading="lazy"><span class="home-label">{esc(collection['kicker'])}</span><h3>{esc(title)}</h3>{icon()}</a>'''
home += f'''<template data-disabled-home-section="evening-collections"><section class="home-section home-container" id="home-collections" aria-labelledby="home-collections-title" data-reveal><div class="home-heading"><div><h2 id="home-collections-title">Подборки на вечер</h2><p class="home-note">Несколько историй, объединённых настроением.</p></div></div><div class="home-collection-grid">{tiles}</div></section></template>
'''

game_cases = ''.join(f'''<a class="game-case" style="--case-index:{i}" href="{esc(item_url(data['games'][index]))}" aria-label="{esc(data['games'][index]['title'])}"><img src="{esc(data['games'][index]['poster'])}" alt="" width="300" height="450" loading="lazy"><span>{esc(data['games'][index]['title'])}</span></a>''' for i,index in enumerate([1,0,3]))
home += f''''''

genres = [('Фантастика','фантастика','scifi'),('Драма','драма','drama'),('Триллер','триллер','thriller'),('Фэнтези','фэнтези','fantasy'),('Приключения','приключения','adventure'),('Криминал','криминал','crime')]
genre_html = ''.join(f'''<a class="home-genre" href="movies.html?genre={value}"><img src="assets/home/refresh/genre-{file}.jpg" alt="" width="600" height="300" loading="lazy"><strong>{title}</strong>{icon()}</a>''' for title, value, file in genres)
home += f'''<section class="home-section home-container" id="home-genres" aria-labelledby="home-genres-title" data-reveal><div class="home-heading"><h2 id="home-genres-title">Какое кино сегодня?</h2><a class="home-more" href="movies.html">Все жанры {icon('right')}</a></div><div class="home-genre-grid">{genre_html}</div></section>
'''
reel_static = '<div class="reel-static" aria-hidden="true">' + ''.join(f'<img src="{source}" alt="" width="600" height="375" loading="lazy">' for source in discovery['frames'][:3]) + '</div>'
home = home.replace('<div class="reel-heading">', reel_static + '<div class="reel-heading">')
home += '<noscript><p class="home-container home-empty">Для переключения новинок и сохранения планов включите JavaScript. Каталог доступен по ссылкам в меню.</p></noscript>\n' + footer
(ROOT / 'index.html').write_text(home, encoding='utf-8')

for filename, page, title, attr in [('collection.html','collection','Подборка — KinoDrop','data-collection-content'),('title.html','title','История — KinoDrop','data-title-content')]:
    content = page_head(title,page) + f'''<div class="home-container"><a class="collection-back" href="index.html">{icon('back')}На главную</a><div {attr}><p class="home-empty">Загружаем историю…</p></div></div>\n''' + footer
    (ROOT / filename).write_text(content, encoding='utf-8')
print('Built index.html, collection.html, title.html with shared styles and native page navigation.')
