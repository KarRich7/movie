(() => {
  'use strict';
  function init() {
    const catalog = window.KinoDropCatalog;
    const main = document.querySelector('.discover-main');
    const toolbar = main.querySelector('.catalog-toolbar');
    const filters = window.KinoDropCatalogFilters.mount(toolbar, 'movies', () => apply(true));
    const input = document.querySelector('input[data-search]');
    const results = main.querySelector('#genre-results');
    const grid = main.querySelector('[data-genre-grid]');
    const sort = main.querySelector('[data-genre-sort]');
    const status = main.querySelector('[data-genre-status]');
    const reset = toolbar.querySelector('[data-catalog-reset]');
    const shelves = [...main.querySelectorAll('.discover-shelf')];
    const parameters = new URLSearchParams(location.search);
    if (['rating', 'year', 'title'].includes(parameters.get('sort'))) sort.value = parameters.get('sort');
    const plural = new Intl.PluralRules('ru');
    const countText = count => `${count} ${{one:'фильм',few:'фильма',many:'фильмов'}[plural.select(count)] || 'фильма'}`;
    const score = movie => movie.rating === null ? 'Без оценки' : String(movie.rating).replace('.', ',');
    const byRating = (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || a.title.localeCompare(b.title, 'ru');
    const span = (className, content) => { const node = document.createElement('span'); node.className = className; node.textContent = content; return node; };
    const card = movie => {
      const article = document.createElement('article'); article.className = 'shelf-card'; article.dataset.filmId = movie.id;
      const link = document.createElement('a'); link.className = 'shelf-poster'; link.href = catalog.url(movie.href);
      link.setAttribute('aria-label', `${movie.title}${movie.year ? ', ' + movie.year : ''}, ${movie.rating === null ? 'без оценки' : 'оценка ' + score(movie) + ' из 10'}`);
      const image = document.createElement('img'); image.src = catalog.url(movie.poster); image.alt = 'Постер ' + movie.title;
      image.loading = 'lazy'; image.decoding = 'async'; image.width = 400; image.height = 600;
      image.addEventListener('error', () => { image.hidden = true; if (!link.querySelector('.poster-unavailable')) link.append(span('poster-unavailable', movie.title)); });
      const info = span('poster-info', ''); info.append(span('poster-title', movie.title));
      const meta = span('poster-meta', ''); meta.append(span('', movie.year), span('poster-score', score(movie)));
      info.append(meta, span('poster-genre', movie.genres.join(', '))); link.append(image, info); article.append(link);
      return article;
    };
    const empty = document.createElement('p');
    empty.className = 'parsed-empty';
    results.append(empty);

    function apply(updateURL = false) {
      const query = input?.value.trim() || '';
      const filtered = filters.hasFilters() || Boolean(query);
      const matches = filters.apply(catalog.movies.filter(movie => catalog.matches(movie, query)), sort.value);
      const focused = document.activeElement?.closest('[data-film-id]')?.dataset.filmId;
      grid.replaceChildren(...matches.map(card));
      if (focused) grid.querySelector(`[data-film-id="${focused}"] a`)?.focus({preventScroll:true});
      shelves.forEach(shelf => shelf.hidden = filtered);
      reset.parentElement.hidden = !filtered && sort.value === 'rating';
      results.hidden = !catalog.loaded && !catalog.error;
      results.dataset.count = String(matches.length);
      main.querySelector('#genre-results-title').textContent = query ? 'Результаты поиска' : filters.genreName() || 'Все фильмы';
      main.querySelector('[data-genre-count]').textContent = countText(matches.length);
      status.textContent = countText(matches.length);
      empty.hidden = matches.length > 0;
      empty.textContent = catalog.error && !catalog.loaded ? 'Не удалось загрузить фильмы.' : 'По этим условиям фильмы не найдены.';
      if (updateURL && location.protocol !== 'file:') {
        const url = new URL(location.href);
        filters.updateURL(url);
        if (sort.value === 'rating') url.searchParams.delete('sort'); else url.searchParams.set('sort', sort.value);
        if (query) url.searchParams.set('q', query); else url.searchParams.delete('q');
        history.replaceState(null, '', url);
      }
    }

    function refresh() {
      filters.updateOptions(catalog.movies);
      const top = [...catalog.movies].sort(byRating).slice(0, 10);
      const popular = filters.popular(catalog.movies).slice(0, 10);
      for (const [id, movies] of [['best', top], ['popular', popular]]) {
        const track = main.querySelector(`#${id} .shelf-track`);
        const focused = document.activeElement?.closest('[data-film-id]')?.dataset.filmId;
        const restoreFocus = focused && track.contains(document.activeElement);
        const scrollLeft = track.scrollLeft;
        track.replaceChildren(...movies.map(card));
        track.scrollLeft = scrollLeft;
        track.dispatchEvent(new Event('scroll'));
        if (restoreFocus) track.querySelector(`[data-film-id="${focused}"] a`)?.focus({preventScroll:true});
      }
      apply();
    }

    if (input && parameters.has('q')) {
      input.value = parameters.get('q');
      input.dispatchEvent(new Event('input', {bubbles:true}));
    }
    input?.addEventListener('input', () => apply(true));
    sort.addEventListener('change', () => apply(true));
    reset.addEventListener('click', () => {
      filters.reset();
      sort.value = 'rating';
      if (input) {
        input.value = '';
        input.dispatchEvent(new Event('input', {bubbles:true}));
      } else {
        apply(true);
      }
      toolbar.querySelector('select').focus({preventScroll:true});
    });
    catalog.subscribe(refresh);
    refresh();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once:true}); else init();
})();
