(function () {
  'use strict';

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const animeApi = window.anime;

  const library = {
    movies: {
      label: 'Фильмы', title: 'Кино, которое остаётся', lead: 'От авторского кино до больших премьер — собрали каталог без визуального шума, чтобы решал сам постер.',
      metrics: [['326', 'в личном архиве'], ['18', 'новых за неделю']],
      items: [
        ['Побег из Шоушенка','1994','драма','9.1','страница с оцениванием фильмов/film_326.html','https://image.tmdb.org/t/p/w500/q6y0Go1tsGEsmtFryDOJo3dEmqu.jpg'],
        ['Дюна','2021','фантастика','8.0','#','https://image.tmdb.org/t/p/w500/d5NXSklXo0qyIYkgV94XAgMIckC.jpg'],
        ['Паразиты','2019','триллер','8.5','#','https://image.tmdb.org/t/p/w500/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg'],
        ['Оппенгеймер','2023','драма','8.6','#','https://image.tmdb.org/t/p/w500/ptpr0kGAckfQkJeJIt8st5dglvd.jpg'],
        ['Интерстеллар','2014','фантастика','8.7','страница с оцениванием фильмов/film_258687.html','https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg'],
        ['Ла-Ла Ленд','2016','мюзикл','8.0','#','https://image.tmdb.org/t/p/w500/uDO8zWDhfWwoFdKS4fzkUJt0Rf0.jpg'],
        ['Бегущий по лезвию 2049','2017','фантастика','8.1','#','https://image.tmdb.org/t/p/w500/gajva2L0rPYkEWjzgFlBXCAVBE5.jpg'],
        ['Одержимость','2014','драма','8.5','#','https://image.tmdb.org/t/p/w500/yt1oV9twsXeV12f1ZnAIQWVD3En.jpg'],
        ['Бойцовский клуб','1999','драма','8.8','#','https://image.tmdb.org/t/p/w500/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg'],
        ['Джокер','2019','триллер','8.2','#','https://image.tmdb.org/t/p/w500/udDclJoHjfjb8Ekgsd4FDteOkCU.jpg'],
        ['Унесённые призраками','2001','анимация','8.6','#','https://image.tmdb.org/t/p/w500/39wmItIWsg5sZMyRUHLkWBcuVCM.jpg']
      ]
    },
    series: {
      label: 'Сериалы', title: 'Истории длиннее вечера', lead: 'Сезоны, которые хочется прожить ещё раз. От законченных драм до миров, куда приятно возвращаться.',
      metrics: [['148', 'сериалов в каталоге'], ['42', 'завершённых истории']],
      items: [
        ['Игра престолов','2011','фэнтези','9.0','rate-series.html','https://image.tmdb.org/t/p/w500/1XS1oqL89opfnbLl8WnZY1O1uJx.jpg'],
        ['Во все тяжкие','2008','драма','9.4','#','https://image.tmdb.org/t/p/w500/ggFHVNu6YYI5L9pCfOacjizRGt.jpg'],
        ['Очень странные дела','2016','фантастика','8.7','#','https://image.tmdb.org/t/p/w500/49WJfeN0moxb9IPfGn8AIqMGskD.jpg'],
        ['Тьма','2017','триллер','8.8','#','https://image.tmdb.org/t/p/w500/apbrbWs8M9lyOpJYU5WXrpFbk1Z.jpg'],
        ['Одни из нас','2023','драма','8.8','#','https://image.tmdb.org/t/p/w500/uKvVjHNqB5VmOrdxqAt2F7J78ED.jpg'],
        ['Чернобыль','2019','драма','9.3','#','https://image.tmdb.org/t/p/w500/hlLXt2tOPT6RRnjiUmoxyG1LTFi.jpg'],
        ['Мандалорец','2019','фантастика','8.5','#','https://image.tmdb.org/t/p/w500/sWgBv7LV2PRoQgkxwlibdGXKz1S.jpg'],
        ['Разделение','2022','триллер','8.7','#','https://image.tmdb.org/t/p/w500/lFf6LLrQjYldcZItzOkGmMMigP7.jpg'],
        ['Мистер Робот','2015','драма','8.6','#','https://image.tmdb.org/t/p/w500/oKIBhzZzDX07SoE2bOLhq2EE8rf.jpg'],
        ['Наследники','2018','драма','8.8','#','https://image.tmdb.org/t/p/w500/7HW47XbkNQ5fiwQFYGWdw9gs144.jpg']
      ]
    },
    games: {
      label: 'Игры', title: 'Миры, в которых ты был', lead: 'Большие приключения и камерные открытия. Здесь важны не часы прохождения, а впечатление после финальных титров.',
      metrics: [['214', 'игр в библиотеке'], ['63', 'пройдено до конца']],
      items: [
        ['Hades','2020','roguelike','9.2','rate-game.html','https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1145360/library_600x900.jpg'],
        ['Elden Ring','2022','action RPG','9.3','#','https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1245620/library_600x900.jpg'],
        ['Red Dead Redemption 2','2019','приключение','9.4','#','https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1174180/library_600x900.jpg'],
        ['Ведьмак 3','2015','RPG','9.5','#','https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/292030/library_600x900.jpg'],
        ['Baldur’s Gate 3','2023','RPG','9.4','#','https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1086940/library_600x900.jpg'],
        ['God of War','2022','экшен','9.0','#','https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1593500/library_600x900.jpg'],
        ['Hollow Knight','2017','метроидвания','9.1','#','https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/367520/library_600x900.jpg'],
        ['Death Stranding','2020','приключение','8.6','#','https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1850570/library_600x900.jpg'],
        ['Ghost of Tsushima','2024','экшен','8.9','#','https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2215430/library_600x900.jpg'],
        ['Mass Effect Legendary','2021','RPG','9.1','#','https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1328670/library_600x900.jpg'],
        ['The Last of Us Part I','2023','приключение','8.8','#','https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1888930/library_600x900.jpg'],
        ['Outer Wilds','2019','приключение','9.0','#','https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/753640/library_600x900.jpg']
      ]
    }
  };

  function animate(targets, params) {
    if (reduceMotion || !animeApi?.animate || !targets || (targets.length === 0)) return;
    animeApi.animate(targets, params);
  }

  function normalizeHeader() {
    const nav = document.querySelector('.header-nav');
    if (!nav) return;
    const current = document.body.dataset.catalog || document.body.dataset.rate || '';
    const categoryCurrent = current === 'movies' ? 'movies' : current === 'series' ? 'series' : current === 'games' || current === 'game' ? 'games' : '';
    nav.innerHTML = `
      <div class="header-menu" data-header-menu>
        <button class="header-menu-button${categoryCurrent ? ' active' : ''}" type="button" aria-expanded="false" aria-haspopup="true" data-header-menu-button>категории</button>
        <div class="header-popover" data-header-popover hidden>
          <a class="header-popover-link${categoryCurrent === 'movies' ? ' current' : ''}" href="movies.html"><span class="header-popover-index">01</span><span class="header-popover-title">Фильмы</span><span class="header-popover-meta">Каталог</span></a>
          <a class="header-popover-link${categoryCurrent === 'series' ? ' current' : ''}" href="series.html"><span class="header-popover-index">02</span><span class="header-popover-title">Сериалы</span><span class="header-popover-meta">Сезоны</span></a>
        </div>
      </div>
`;

    const menu = nav.querySelector('[data-header-menu]');
    const button = nav.querySelector('[data-header-menu-button]');
    const popover = nav.querySelector('[data-header-popover]');
    const close = () => {
      if (popover.hidden) return;
      button.setAttribute('aria-expanded', 'false');
      animate(popover, { opacity: [1, 0], y: [0, -7], scale: [1, .975], duration: 170, ease: 'inCubic', onComplete: () => { popover.hidden = true; } });
      if (reduceMotion || !animeApi?.animate) popover.hidden = true;
    };
    const open = () => {
      popover.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      animate(popover, { opacity: [0, 1], y: [-9, 0], scale: [.965, 1], duration: 310, ease: 'outExpo' });
    };
    button.addEventListener('click', event => {
      event.stopPropagation();
      button.getAttribute('aria-expanded') === 'true' ? close() : open();
    });
    document.addEventListener('click', event => { if (!menu.contains(event.target)) close(); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
  }

  function initHeader() {
    const header = document.querySelector('.site-header');
    if (header) addEventListener('scroll', () => header.classList.toggle('scrolled', scrollY > 18), { passive: true });
    animate('.brand', { opacity: [0, 1], y: [-14, 0], scale: [.96, 1], duration: 760, ease: 'outExpo' });
    animate('.brand-dots i', { opacity: [0, 1], y: [-9, 0], scale: [.15, 1], delay: animeApi?.stagger ? animeApi.stagger(70, { start: 80 }) : 80, duration: 560, ease: 'outBack' });
    animate('.header-nav > *', { opacity: [0, 1], x: [-13, 0], delay: animeApi?.stagger ? animeApi.stagger(90, { start: 170 }) : 170, duration: 650, ease: 'outExpo' });
    animate('.header-actions > *', { opacity: [0, 1], x: [13, 0], delay: animeApi?.stagger ? animeApi.stagger(80, { start: 250 }) : 250, duration: 650, ease: 'outExpo' });
    document.querySelector('.brand')?.addEventListener('mouseenter', () => {
      animate('.brand-dots i', { y: [0, -3, 0], delay: animeApi?.stagger ? animeApi.stagger(45) : 0, duration: 420, ease: 'inOutQuad' });
    });
  }

  function initCatalog() {
    const kind = document.body.dataset.catalog;
    if (!kind || !library[kind]) return;
    const data = library[kind];
    document.querySelector('[data-label]').textContent = data.label;
    document.querySelector('[data-title]').textContent = data.title;
    document.querySelector('[data-lead]').textContent = data.lead;
    document.querySelector('[data-count]').textContent = `${data.items.length} объектов`;
    const metrics = document.querySelectorAll('[data-metric]');
    metrics.forEach((node, i) => { node.querySelector('strong').textContent = data.metrics[i][0]; node.querySelector('span').textContent = data.metrics[i][1]; });

    const stack = document.querySelector('[data-stack]');
    data.items.slice(0, 3).forEach((item) => {
      const figure = document.createElement('figure');
      figure.className = 'hero-poster';
      figure.innerHTML = `<img src="${item[5]}" alt="${item[0]}" loading="eager">`;
      stack.appendChild(figure);
    });

    const genres = ['все', ...new Set(data.items.map(item => item[2]))].slice(0, 7);
    const filters = document.querySelector('[data-filters]');
    genres.forEach((genre, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `filter-chip${i === 0 ? ' active' : ''}`;
      button.dataset.genre = genre;
      button.textContent = genre;
      filters.appendChild(button);
    });

    const grid = document.querySelector('[data-grid]');
    data.items.forEach((item) => {
      const article = document.createElement('article');
      article.className = 'media-card';
      article.dataset.genre = item[2];
      article.dataset.search = `${item[0]} ${item[1]} ${item[2]}`.toLowerCase();
      article.innerHTML = `<a class="poster-link" href="${item[4]}" aria-label="Открыть ${item[0]}"><img src="${item[5]}" alt="Постер ${item[0]}" loading="lazy"></a><h3 class="card-title">${item[0]}</h3><div class="card-meta"><span>${item[1]} · ${item[2]}</span><span class="card-score">${item[3]}</span></div>`;
      grid.appendChild(article);
    });

    const empty = document.querySelector('[data-empty]');
    let activeGenre = 'все';
    const search = document.querySelector('[data-search]');
    const applyFilter = () => {
      const q = search.value.trim().toLowerCase();
      let visible = 0;
      grid.querySelectorAll('.media-card').forEach(card => {
        const matches = (activeGenre === 'все' || card.dataset.genre === activeGenre) && (!q || card.dataset.search.includes(q));
        card.hidden = !matches;
        if (matches) visible += 1;
      });
      empty.style.display = visible ? 'none' : 'block';
      const cards = [...grid.querySelectorAll('.media-card:not([hidden])')];
      animate(cards, { opacity: [0, 1], y: [14, 0], delay: animeApi?.stagger ? animeApi.stagger(38) : 0, duration: 420, ease: 'outCubic' });
    };
    filters.addEventListener('click', event => {
      const button = event.target.closest('.filter-chip');
      if (!button) return;
      filters.querySelector('.active')?.classList.remove('active');
      button.classList.add('active');
      activeGenre = button.dataset.genre;
      applyFilter();
    });
    search.addEventListener('input', applyFilter);

    animate('.catalog-hero [data-reveal]', { opacity: [0,1], y: [24,0], delay: animeApi?.stagger ? animeApi.stagger(95) : 0, duration: 760, ease: 'outExpo' });
    animate('.hero-poster', { opacity: [0,1], y: [36,0], delay: animeApi?.stagger ? animeApi.stagger(110, { start: 180 }) : 180, duration: 820, ease: 'outCubic' });
    applyFilter();
  }

  function initTierBoard() {
    const board = document.querySelector('[data-tier-board]');
    if (!board) return;
    const status = document.querySelector('[data-board-status]');
    const cards = [...board.querySelectorAll('.tier-card')];
    let dragged = null;
    let selected = null;
    const save = () => {
      const state = {};
      board.querySelectorAll('.tier-row').forEach(row => state[row.dataset.tier] = [...row.querySelectorAll('.tier-card')].map(card => card.dataset.id));
      localStorage.setItem('kinodrop-tier-board', JSON.stringify(state));
    };
    try {
      const state = JSON.parse(localStorage.getItem('kinodrop-tier-board'));
      if (state) Object.entries(state).forEach(([tier, ids]) => ids.forEach(id => { const card = board.querySelector(`[data-id="${id}"]`); const zone = board.querySelector(`[data-tier="${tier}"] .tier-dropzone`); if (card && zone) zone.appendChild(card); }));
    } catch (_) {}
    cards.forEach(card => {
      card.addEventListener('dragstart', () => { dragged = card; card.classList.add('dragging'); });
      card.addEventListener('dragend', () => { card.classList.remove('dragging'); dragged = null; save(); });
      card.addEventListener('click', () => {
        if (selected === card) { card.classList.remove('selected'); selected = null; status.textContent = 'Выберите карточку или перетащите её'; return; }
        selected?.classList.remove('selected'); selected = card; card.classList.add('selected'); status.textContent = 'Теперь выберите уровень S–D';
      });
    });
    board.querySelectorAll('.tier-dropzone').forEach(zone => {
      zone.addEventListener('dragover', event => { event.preventDefault(); zone.classList.add('drag-over'); });
      zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
      zone.addEventListener('drop', event => { event.preventDefault(); zone.classList.remove('drag-over'); if (dragged) { zone.appendChild(dragged); status.textContent = 'Тир-лист сохранён на этом устройстве'; save(); animate(dragged, { scale: [.9,1], duration: 320, ease: 'outBack' }); } });
      zone.addEventListener('click', event => { if (!selected || event.target.closest('.tier-card')) return; zone.appendChild(selected); selected.classList.remove('selected'); animate(selected, { scale: [.9,1], duration: 320, ease: 'outBack' }); selected = null; status.textContent = 'Тир-лист сохранён на этом устройстве'; save(); });
    });
    document.querySelector('[data-save-board]')?.addEventListener('click', () => { save(); status.textContent = 'Готово — раскладка сохранена локально'; });
    animate('.tier-row', { opacity: [0,1], x: [-18,0], delay: animeApi?.stagger ? animeApi.stagger(70) : 0, duration: 620, ease: 'outCubic' });
  }

  function initRating() {
    const panel = document.querySelector('[data-rating-panel]');
    if (!panel) return;
    const color = panel.dataset.color || '#8faaff';
    panel.style.setProperty('--rating-color', color);
    document.querySelector('.context-card')?.style.setProperty('--rating-color', color);
    const output = panel.querySelector('[data-rating-value]');
    const steps = [...panel.querySelectorAll('.rating-step')];
    let value = Number(panel.dataset.value || 4);
    const draw = (next, persist = true) => {
      value = Math.max(.5, Math.min(5, Math.round(next * 2) / 2));
      output.innerHTML = `${value.toFixed(1)} <small>/ 5</small>`;
      steps.forEach((step, i) => {
        const unit = (i + 1) / 2;
        step.classList.toggle('filled', unit <= value);
        step.classList.toggle('half', false);
        step.setAttribute('aria-pressed', unit === value ? 'true' : 'false');
      });
      if (persist) localStorage.setItem(`kinodrop-rating-${document.body.dataset.rate}`, String(value));
      animate(output, { scale: [.84, 1], opacity: [.5, 1], duration: 330, ease: 'outBack' });
    };
    const saved = Number(localStorage.getItem(`kinodrop-rating-${document.body.dataset.rate}`));
    if (saved) value = saved;
    steps.forEach((step, i) => step.addEventListener('click', () => draw((i + 1) / 2)));
    draw(value, false);
    const review = document.querySelector('[data-review]');
    document.querySelector('[data-review-submit]')?.addEventListener('click', () => {
      const message = document.querySelector('[data-review-message]');
      message.textContent = review.value.trim() ? 'Заметка сохранена в вашем архиве' : 'Сначала напишите короткое впечатление';
      if (review.value.trim()) animate('.review-message', { opacity: [0,1], y: [6,0], duration: 300, ease: 'outCubic' });
    });
    animate('.rating-layout > *', { opacity: [0,1], y: [26,0], delay: animeApi?.stagger ? animeApi.stagger(140) : 0, duration: 760, ease: 'outExpo' });
  }

  document.addEventListener('DOMContentLoaded', () => {
    normalizeHeader();
    initHeader();
    initCatalog();
    initTierBoard();
    initRating();
  });
})();
