(() => {
  'use strict';
  function init() {
    const catalog = window.KinoDropCatalog;
    const main = document.querySelector('.discover-main');
    if (!catalog || !main) return;
    const input = document.querySelector('input[data-search]');
    const trigger = main.querySelector('[data-genre-trigger]');
    const menu = main.querySelector('#genre-options');
    const picker = main.querySelector('.genre-picker');
    const results = main.querySelector('#genre-results');
    const grid = main.querySelector('[data-genre-grid]');
    const sort = main.querySelector('[data-genre-sort]');
    const status = main.querySelector('[data-genre-status]');
    const shelves = [...main.querySelectorAll('.discover-shelf')];
    const parameters = new URLSearchParams(location.search);
    let selected = parameters.get('genre') || 'all', highlighted = 0, genres = ['all'], options = [];
    if (['rating', 'year', 'title'].includes(parameters.get('sort'))) sort.value = parameters.get('sort');
    const label = genre => genre === 'all' ? 'Все жанры' : genre.charAt(0).toLocaleUpperCase('ru') + genre.slice(1);
    const countText = count => `${count} ${count % 100 >= 11 && count % 100 <= 14 ? 'фильмов' : count % 10 === 1 ? 'фильм' : count % 10 >= 2 && count % 10 <= 4 ? 'фильма' : 'фильмов'}`;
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
    const close = () => { menu.hidden = true; trigger.setAttribute('aria-expanded', 'false'); trigger.removeAttribute('aria-activedescendant'); };
    const highlight = index => {
      highlighted = (index + options.length) % options.length;
      options.forEach((option, i) => option.dataset.highlighted = String(i === highlighted));
      const option = options[highlighted]; if (!option) return;
      trigger.setAttribute('aria-activedescendant', option.id);
      if (option.offsetTop < menu.scrollTop) menu.scrollTop = option.offsetTop;
      else if (option.offsetTop + option.offsetHeight > menu.scrollTop + menu.clientHeight) menu.scrollTop = option.offsetTop + option.offsetHeight - menu.clientHeight;
    };
    const open = () => {
      const anchor = (matchMedia('(max-width:760px)').matches ? main.querySelector('.filter-panel') : trigger).getBoundingClientRect();
      const below = innerHeight - anchor.bottom - 18, above = anchor.top - 18, useAbove = below < 250 && above > below;
      menu.dataset.placement = useAbove ? 'up' : 'down'; menu.style.maxHeight = `${Math.min(340, Math.max(120, useAbove ? above : below))}px`;
      menu.hidden = false; trigger.setAttribute('aria-expanded', 'true'); highlight(genres.indexOf(selected));
    };
    const apply = (updateUrl = true) => {
      const query = input?.value.trim() || '';
      if (!genres.includes(selected)) selected = 'all';
      const filtered = selected !== 'all' || !!query;
      const matches = catalog.movies.filter(movie => (selected === 'all' || movie.genres.includes(selected)) && catalog.matches(movie, query));
      const compare = sort.value === 'year' ? (a, b) => (Number(b.year) || 0) - (Number(a.year) || 0) || byRating(a, b) : sort.value === 'title' ? (a, b) => a.title.localeCompare(b.title, 'ru') : byRating;
      grid.replaceChildren(...matches.sort(compare).map(card));
      shelves.forEach(shelf => shelf.hidden = filtered);
      results.hidden = false;
      results.dataset.count = String(matches.length);
      main.querySelector('#genre-current').textContent = label(selected);
      main.querySelector('#genre-results-title').textContent = query ? 'Результаты поиска' : selected === 'all' ? 'Все фильмы' : label(selected);
      main.querySelector('[data-genre-count]').textContent = countText(matches.length);
      options.forEach(option => option.setAttribute('aria-selected', String(option.dataset.genre === selected)));
      status.textContent = `${query ? 'Поиск: ' + query + '. ' : ''}${label(selected)}. ${countText(matches.length)}.`;
      let empty = results.querySelector('.parsed-empty');
      if (!empty) { empty = document.createElement('p'); empty.className = 'parsed-empty'; results.append(empty); }
      empty.hidden = matches.length > 0; empty.textContent = catalog.error && !catalog.loaded ? 'Не удалось загрузить фильмы.' : 'По этим условиям фильмы не найдены.';
      if (updateUrl) {
        const url = new URL(location.href);
        if (selected === 'all') url.searchParams.delete('genre'); else url.searchParams.set('genre', selected);
        if (sort.value === 'rating') url.searchParams.delete('sort'); else url.searchParams.set('sort', sort.value);
        if (query) url.searchParams.set('q', query); else url.searchParams.delete('q');
        history.replaceState(null, '', url);
      }
    };
    const choose = genre => { selected = genre; apply(); close(); trigger.focus({preventScroll: true}); };
    const updateCatalog = () => {
      const focused = document.activeElement?.closest('[data-film-id]');
      const focusedId = focused?.dataset.filmId;
      const focusedArea = focused?.closest('.discover-shelf')?.id || (focused?.closest('[data-genre-grid]') ? 'genre-results' : null);
      const wasOpen = !menu.hidden;
      genres = ['all', ...new Set(catalog.movies.flatMap(movie => movie.genres))].sort((a, b) => a === 'all' ? -1 : b === 'all' ? 1 : a.localeCompare(b, 'ru'));
      menu.replaceChildren();
      options = genres.map((genre, index) => {
        const option = document.createElement('div'); option.className = 'genre-option'; option.id = `genre-option-${index}`; option.dataset.genre = genre;
        option.setAttribute('role', 'option'); option.setAttribute('aria-selected', String(genre === selected));
        const count = span('genre-option-count', String(genre === 'all' ? catalog.movies.length : catalog.movies.filter(movie => movie.genres.includes(genre)).length)); count.setAttribute('aria-hidden', 'true');
        const check = span('genre-option-check', '✓'); check.setAttribute('aria-hidden', 'true');
        option.append(span('', label(genre)), count, check); menu.append(option); return option;
      });
      const top = [...catalog.movies].sort(byRating).slice(0, 10);
      const weekly = [...catalog.movies].sort((a, b) => (Date.parse(b.addedAt) || 0) - (Date.parse(a.addedAt) || 0) || byRating(a, b)).slice(0, 10);
      for (const [id, movies] of [['best', top], ['popular', weekly]]) {
        const shelf = main.querySelector('#' + id), track = shelf.querySelector('.shelf-track');
        const scrollLeft = track.scrollLeft; track.replaceChildren(...movies.map(card)); track.scrollLeft = scrollLeft;
        track.dispatchEvent(new Event('scroll'));
        let empty = shelf.querySelector('.parsed-empty');
        if (!empty) { empty = document.createElement('p'); empty.className = 'parsed-empty'; shelf.querySelector('.shelf-window').append(empty); }
        empty.hidden = movies.length > 0; empty.textContent = catalog.error ? 'Не удалось загрузить фильмы.' : catalog.loaded ? 'Пока нет добавленных фильмов.' : 'Загружаем фильмы…';
      }
      notice.hidden = !catalog.error;
      apply(false);
      if (wasOpen) open();
      if (focusedId && focusedArea) {
        const replacement = main.querySelector(`#${focusedArea} [data-film-id="${focusedId}"] a`);
        if (replacement && !replacement.closest('[hidden]')) replacement.focus({preventScroll: true});
      }
    };
    const notice = document.createElement('div'); notice.className = 'parsed-notice'; notice.hidden = true;
    const message = document.createElement('p'); message.setAttribute('role', 'status'); message.textContent = 'Не удалось обновить фильмы.';
    const retry = document.createElement('button'); retry.type = 'button'; retry.textContent = 'Повторить'; retry.addEventListener('click', () => catalog.refresh(true));
    notice.append(message, retry); main.querySelector('.catalog-toolbar').append(notice);
    if (input && parameters.has('q')) { input.value = parameters.get('q'); input.dispatchEvent(new Event('input', {bubbles: true})); }
    input?.addEventListener('input', () => apply());
    trigger.addEventListener('click', () => menu.hidden ? open() : close());
    trigger.addEventListener('keydown', event => {
      const expanded = !menu.hidden;
      if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' ', 'Escape'].includes(event.key)) {
        if (!expanded && ['Escape', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        if (event.key === 'Escape') return close();
        if (event.key === 'Enter' || event.key === ' ') return expanded ? choose(genres[highlighted]) : open();
        if (!expanded) open();
        if (event.key === 'Home') highlight(0);
        else if (event.key === 'End') highlight(genres.length - 1);
        else if (expanded) highlight(highlighted + (event.key === 'ArrowDown' ? 1 : -1));
      } else if (event.key === 'Tab') close();
      else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const found = genres.findIndex(genre => catalog.normalize(label(genre)).startsWith(catalog.normalize(event.key)));
        if (found >= 0) { event.preventDefault(); if (!expanded) open(); highlight(found); }
      }
    });
    trigger.addEventListener('blur', close);
    menu.addEventListener('pointerdown', event => { if (event.target.closest('.genre-option')) event.preventDefault(); });
    menu.addEventListener('pointermove', event => { const option = event.target.closest('.genre-option'); if (option) highlight(options.indexOf(option)); });
    menu.addEventListener('click', event => { const option = event.target.closest('.genre-option'); if (option) choose(option.dataset.genre); });
    document.addEventListener('pointerdown', event => { if (!picker.contains(event.target)) close(); });
    addEventListener('resize', () => { if (!menu.hidden) open(); });
    sort.addEventListener('change', () => apply());
    main.querySelector('[data-genre-clear]').addEventListener('click', () => {
      if (input) { input.value = ''; input.dispatchEvent(new Event('input', {bubbles: true})); }
      choose('all');
    });
    catalog.subscribe(updateCatalog); updateCatalog();
  }
  if (document.readyState === 'loading' || document.readyState === 'interactive') document.addEventListener('DOMContentLoaded', init, {once: true}); else init();
})();
