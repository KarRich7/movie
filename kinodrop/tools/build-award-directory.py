"""Build the award directory without changing the existing film-award routes."""
from pathlib import Path
import html
import json

ROOT = Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / 'assets/awards/directory.json').read_text(encoding='utf-8'))
LABELS = {'film': 'Кино', 'series': 'Сериалы'}
AWARDS = [
    {**award, 'kinds': [kind for kind in award['kinds'] if kind in LABELS]}
    for award in DATA['awards'] if any(kind in LABELS for kind in award['kinds'])
]


def esc(value):
    return html.escape(str(value), quote=True)


def icon(name='arrow'):
    paths = {'arrow': '<path d="M4 12h16m-6-6 6 6-6 6"/>',
             'close': '<path d="m6 6 12 12M18 6 6 18"/>',
             'back': '<path d="M20 12H4m6-6-6 6 6 6"/>'}
    return f'<svg viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>'


def card(award):
    available = bool(award.get('href'))
    tag = 'a' if available else 'button'
    action = f'href="{esc(award["href"])}"' if available else f'type="button" data-award-preview="{esc(award["id"])}" aria-haspopup="dialog" aria-controls="award-coming-dialog"'
    status = 'Открыть коллекцию' if available else 'Скоро'
    kinds = ' · '.join(LABELS[kind] for kind in award['kinds'])
    return f'''<li class="award-directory-item" data-award-kinds="{' '.join(award['kinds'])}">
      <{tag} class="award-directory-card{' is-available' if available else ''}" {action} aria-label="{esc(award['name'])} — {status.lower()}">
        <span class="award-card-top"><span class="award-card-kinds">{kinds}</span><span class="award-card-state{' is-available' if available else ''}">{'Открыта' if available else 'Скоро'}</span></span>
        <span class="award-card-art" aria-hidden="true"><img src="{esc(award['image'])}" alt="" width="600" height="800" loading="lazy" decoding="async"></span>
        <span class="award-card-copy"><strong>{esc(award['name'])}</strong><span class="award-card-label">{esc(award['label'])}</span><span class="award-card-description">{esc(award['description'])}</span></span>
        <span class="award-card-bottom"><span>{status if available else 'Коллекция готовится'}</span>{icon()}</span>
      </{tag}>
    </li>'''


cards = '\n'.join(card(award) for award in AWARDS)
filters = ''.join(f'<button type="button" data-award-filter="{key}" aria-pressed="{str(index == 0).lower()}" aria-controls="award-directory-list">{label}<span aria-hidden="true">{len(AWARDS) if key == "all" else sum(key in award["kinds"] for award in AWARDS)}</span></button>' for index, (key, label) in enumerate([('all', 'Все премии'), *LABELS.items()]))
page = f'''<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="theme-color" content="#080a0d">
  <meta name="description" content="Премии кино и сериалов в KinoDrop. История «Оскара» и фильмы, отмеченные Киноакадемией.">
  <title>Коллекция наград — KinoDrop</title>
  <link rel="stylesheet" href="kinodrop-award-directory.css?v=3">
  <link rel="stylesheet" href="kinodrop-shell.css?v=nov30">
  <script src="assets/anime.umd.min.js" defer></script>
  <script src="kinodrop-catalog.js?v=4" defer></script>
  <script src="kinodrop-shell.js?v=nov30" defer></script>
  <script src="kinodrop-award-directory.js?v=2" defer></script>
</head>
<body class="award-directory-page">
  <a class="award-skip" href="#awards-content">К содержимому</a>
  <header class="site-header" id="site-header"><a href="index.html">KinoDrop</a><nav aria-label="Основная навигация"><a href="index.html">Главная</a><a href="movies.html">Фильмы</a><a href="series.html">Сериалы</a></nav></header>
  <main class="award-directory-main" id="awards-content" tabindex="-1">
    <a class="award-back" href="index.html">{icon('back')}На главную</a>
    <section class="award-directory-hero" aria-labelledby="awards-title">
      <div class="award-directory-intro"><p class="award-eyebrow">Кино и сериалы</p><h1 id="awards-title">Коллекция<br><span>наград</span></h1><p class="award-intro-note">Откройте «Оскар» или выберите другую премию в каталоге.</p></div>
      <a class="award-oscar-feature" href="oscars.html" aria-label="Открыть коллекцию Оскар"><img src="assets/awards/trophies/oscar-cutout.png" alt="" width="600" height="800" fetchpriority="high"><span class="award-feature-top"><span class="award-eyebrow">Academy Awards</span><span class="award-live-badge">Уже в коллекции</span></span><span class="award-feature-copy"><span class="award-feature-name">Оскар</span><span class="award-feature-description">История премии<br>и её лауреаты.</span><span class="award-feature-link">Открыть коллекцию {icon()}</span></span></a>
    </section>
    <section class="award-directory-section" id="award-directory" aria-labelledby="award-directory-title">
      <div class="award-directory-heading"><div><h2 id="award-directory-title">Премии и фестивали</h2><p>Фильтруйте премии по направлению.</p></div><span class="award-directory-total" data-award-count>{len(AWARDS)} премий</span></div>
      <div class="award-directory-toolbar"><div class="award-directory-filters" role="group" aria-label="Премии по направлениям">{filters}</div><p>В коллекции «Оскар» уже можно посмотреть фильмы.</p></div>
      <ul class="award-directory-grid" id="award-directory-list" role="list">{cards}</ul>
      <p class="award-directory-note">Каждая премия получит свою коллекцию: история, лауреаты и отмеченные работы.</p>
      <p class="award-sr-only" role="status" aria-live="polite" data-award-status></p>
      <noscript><p class="award-noscript">Все премии показаны в списке. Для фильтрации и просмотра будущих разделов включите JavaScript. Коллекция «Оскар» доступна по ссылке.</p></noscript>
    </section>
  </main>
  <footer class="award-directory-footer"><a href="index.html">KinoDrop<span>Личный архив впечатлений.</span></a><nav aria-label="Больше в KinoDrop"><a href="movies.html">Фильмы</a><a href="series.html">Сериалы</a></nav><span>© 2026 KinoDrop</span></footer>
  <dialog class="award-coming-dialog" id="award-coming-dialog" aria-labelledby="award-coming-title" aria-describedby="award-coming-description"><form method="dialog"><button class="award-dialog-close" type="submit" aria-label="Закрыть карточку премии" autofocus>{icon('close')}</button></form><img class="award-coming-image" alt="" width="160" height="200" data-coming-image><p class="award-eyebrow">Скоро в KinoDrop</p><h2 id="award-coming-title" data-coming-title></h2><p id="award-coming-description">Эта коллекция ещё готовится. Здесь будут история премии, лауреаты и отмеченные работы.</p><div class="award-coming-actions"><button type="button" class="award-button" data-close-award>К премиям</button><a class="award-text-link" href="oscars.html">Открыть Оскар {icon()}</a></div></dialog>
</body>
</html>
'''
(ROOT / 'award-collections.html').write_text(page, encoding='utf-8')
print(f'Built award-collections.html with {len(AWARDS)} film and series awards.')
