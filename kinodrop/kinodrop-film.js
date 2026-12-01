/* Saved viewer reviews and the film discussion interface. */
(() => {
  'use strict';
  if (document.body.dataset.detail !== 'film') return;
  const projectBase = new URL('.', document.currentScript.src);
  const init = () => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const icons = window.KinoDetailData?.icons || {};
    const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const filmId = document.body.dataset.mediaId;
    const filmData = window.KinoDropFilmData || {};
    const poster = document.querySelector('.detail-poster img');
    if (poster && /^\d+$/.test(filmId)) {
      const useCachedPoster = () => {
        const cached = new Image();
        cached.onload = () => { poster.src = cached.src; };
        cached.src = new URL(`assets/home/catalog/${filmId}.jpg`, projectBase).href;
      };
      if (poster.complete && !poster.naturalWidth) useCachedPoster();
      else poster.addEventListener('error', useCachedPoster, {once: true});
    }
    const filmRating = window.KinoDropFilmRating;
    const account = window.KinoDropAccount;
    const reviewKey = {kind:'film',id:filmId};
    let reviewsFromServer = [];
    let reviewRequest = 0;
    const status = document.querySelector('[data-detail-status]');
    let statusTimer;
    const notify = message => { clearTimeout(statusTimer); if (status) status.textContent = message; statusTimer = setTimeout(() => { if (status) status.textContent = ''; }, 3500); };
    const signedIn = () => Boolean(account?.user);
    const interstellarSamples = [
      {id:'anna',author:'Анна',rating:5,sample:true,body:'Удивительно, как фильм с таким космическим масштабом остаётся очень личным. Больше всего запомнилась не чёрная дыра, а тишина между видеосообщениями.\n\nМузыка Циммера будто отсчитывает время вместе с героями. После финала хочется ещё несколько минут посидеть в темноте и никуда не спешить.'},
      {id:'maxim',author:'Максим',rating:4.5,sample:true,spoiler:true,body:'Смотрел ради космоса, а остался ради истории отца и дочери. Сцена на водной планете до сих пор заставляет задерживать дыхание.\n\nНекоторые объяснения в финале показались слишком прямыми, но ощущение огромного, неизвестного мира здесь работает безупречно.'},
      {id:'daria',author:'Дарья',rating:4,sample:true,body:'Хочется пересмотреть на большом экране. Очень нравится, что холодный космос здесь соседствует с простыми земными вещами: домом, пылью, книжными полками. Именно этот контраст делает путешествие таким ощутимым.'}
    ];
    const samples = account?.enabled ? [] : Array.isArray(filmData.sampleReviews) ? filmData.sampleReviews : filmId === '258687' ? interstellarSamples : [];
    const plural = (count, one, few, many) => count % 100 >= 11 && count % 100 <= 14 ? many : count % 10 === 1 ? one : count % 10 >= 2 && count % 10 <= 4 ? few : many;
    const rating = window.KinoDropFilmRatings.rating;
    const score = value => {
      const n = rating(value);
      return n ? `<span class="film-review-score" aria-label="Оценка ${n.toLocaleString('ru')} из 5"><span aria-hidden="true">${'★'.repeat(Math.floor(n))}${n % 1 ? '½' : ''}</span><small>${n.toLocaleString('ru')} / 5</small></span>` : '';
    };
    const jump = id => {
      const target = document.getElementById(id);
      if (!target) return;
      target.focus({preventScroll:true});
      target.scrollIntoView({behavior:motion.matches ? 'instant' : 'smooth',block:'start'});
    };
    const feed = document.querySelector('#film-review-feed');
    const sidebar = document.querySelector('#film-sidebar-reviews');
    const form = document.querySelector('#film-review-form');
    let reviewFilter = null;
    const revealedSpoilers = new Set();
    const chart = document.querySelector('#film-rating-chart');
    const ratingTooltip = document.querySelector('#film-rating-tooltip');
    const renderRatings = reviews => {
      const {counts, values, average, total} = window.KinoDropFilmRatings.distribution(reviews);
      const peak = Math.max(1,...counts);
      document.querySelector('#film-rating-average').textContent = average ? average.toLocaleString('ru',{minimumFractionDigits:1,maximumFractionDigits:1}) : '—';
      document.querySelector('#film-rating-count').textContent = `${total} ${plural(total,'оценка','оценки','оценок')}${samples.length ? ' · примеры: ' + samples.length : ''}`;
      chart.innerHTML = `<div class="film-rating-chart-grid" aria-hidden="true"><i></i><i></i><i></i></div><div class="film-rating-columns">${counts.map((count,i) => `<button type="button" data-rating-bin="${values[i]}" data-votes="${count}" aria-pressed="${reviewFilter === values[i]}" aria-label="Оценка ${values[i].toLocaleString('ru')} из 5: ${count}. Показать отзывы." style="--bar-height:${Math.max(1.2,count / peak * 100)}%"><span class="film-rating-bar"><i></i><b>${count || ''}</b></span><span class="film-rating-bin-label">${values[i].toLocaleString('ru')}</span></button>`).join('')}</div>`;
      document.querySelector('#film-rating-reset').hidden = reviewFilter === null;
    };
    const bodyMarkup = review => {
      const paragraphs = review.body.split(/\n+/).filter(Boolean).map(p => `<p>${escape(p)}</p>`).join('');
      const revealed = revealedSpoilers.has(String(review.id)), id = escape(review.id);
      return review.spoiler ? `<div class="film-spoiler${revealed ? ' is-revealed' : ''}"><div class="film-spoiler-copy" id="film-spoiler-${id}" ${revealed ? '' : 'aria-hidden="true" inert'}>${paragraphs}</div><button type="button" data-spoiler-toggle="${id}" aria-controls="film-spoiler-${id}" aria-expanded="${revealed}"><span>${revealed ? 'Скрыть спойлеры' : 'Содержит спойлеры'}</span>${revealed ? '' : '<small>Нажмите, чтобы прочитать</small>'}</button></div>` : paragraphs;
    };
    const render = () => {
      const signed = signedIn();
      const allReviews = [...reviewsFromServer, ...samples];
      document.querySelector('#film-sidebar-gate').hidden = signed || allReviews.length > 0;
      sidebar.hidden = allReviews.length === 0;
      document.querySelector('#film-compose-gate').hidden = signed;
      form.hidden = !signed;
      form.querySelector('[data-review-account-name]').textContent = filmRating.profileName;
      renderRatings(allReviews);
      const reviews = allReviews.filter(r => reviewFilter === null || rating(r.rating) === reviewFilter);
      document.querySelector('.film-review-examples').textContent = reviewFilter === null ? samples.length ? `Примеры отзывов: ${samples.length}.` : allReviews.length ? 'Впечатления зрителей об этом фильме.' : 'Пока нет отзывов. Поделитесь впечатлением о фильме.' : `Отзывы с оценкой ${reviewFilter.toLocaleString('ru')} из 5 · ${reviews.length}`;
      if (document.querySelector('#film-review-sort').value === 'rating') reviews.sort((a,b) => (rating(b.rating) || 0) - (rating(a.rating) || 0));
      feed.innerHTML = reviews.map(review => {
        const id = escape(review.id);
        return `<article class="film-review" id="film-review-${id}" tabindex="-1"><span class="film-review-avatar" aria-hidden="true">${escape(review.author.slice(0,1))}</span><div class="film-review-content"><div class="film-review-byline"><strong>${escape(review.author)}</strong>${score(review.rating)}<span class="film-review-badge">${review.sample ? 'Пример' : review.mine ? 'Ваш отзыв' : 'Отзыв зрителя'}</span></div><div class="film-review-body">${bodyMarkup(review)}</div><div class="film-review-actions">${review.mine && signed ? `<button type="button" class="film-review-remove" data-review-edit="${id}">Изменить</button><button type="button" class="film-review-remove" data-review-remove="${id}">Удалить</button>` : ''}</div></div></article>`;
      }).join('');
      if (!reviews.length) feed.innerHTML = reviewFilter === null ? '<div class="film-reviews-empty"><p>Станьте первым, кто оставит отзыв.</p></div>' : '<div class="film-reviews-empty"><p>Отзывов с такой оценкой пока нет.</p><button type="button" data-clear-rating-filter>Показать все отзывы</button></div>';
      sidebar.innerHTML = allReviews.slice(0,3).map(review => `<a class="film-review-preview" href="#film-review-${escape(review.id)}" data-review-jump="film-review-${escape(review.id)}"><div><strong>${escape(review.author)}</strong>${score(review.rating)}</div><p${review.spoiler ? ' class="film-preview-spoiler" aria-hidden="true"' : ''}>${escape(review.body)}</p><span>${review.sample ? 'Пример отзыва' : 'Читать отзыв'} · ${review.spoiler ? 'Спойлеры · ' : ''}Читать полностью</span></a>`).join('');
    };
    async function refreshReviews() {
      const current = ++reviewRequest;
      filmRating.refresh();
      render();
      if (!account?.enabled) return;
      try {
        const result = await account.request('reviews?' + new URLSearchParams(reviewKey));
        if (current === reviewRequest) { reviewsFromServer = result.reviews; render(); }
      } catch (error) { notify(error.message); }
    }
    document.addEventListener('click', event => {
      const login = event.target.closest('#open-auth-modal-btn,[data-comment-login],[data-rating-login]');
      if (!login) return;
      event.preventDefault(); event.stopImmediatePropagation();
      location.assign(new URL('profile.html', projectBase));
    }, true);
    addEventListener('kinodrop-account-change',refreshReviews);
    if (account) account.ready.then(refreshReviews);
    document.addEventListener('click', event => {
      const link = event.target.closest('[data-review-jump]');
      if (link) { event.preventDefault(); if (reviewFilter !== null) { reviewFilter = null; render(); } jump(link.dataset.reviewJump); }
    });
    feed.addEventListener('click', async event => {
      const spoiler = event.target.closest('[data-spoiler-toggle]');
      if (spoiler) {
        const id = spoiler.dataset.spoilerToggle, revealed = !revealedSpoilers.has(id);
        if (revealed) revealedSpoilers.add(id); else revealedSpoilers.delete(id);
        spoiler.closest('.film-spoiler').classList.toggle('is-revealed',revealed);
        spoiler.setAttribute('aria-expanded',String(revealed));
        const copy = document.getElementById('film-spoiler-' + id);
        copy.inert = !revealed;
        if (revealed) copy.removeAttribute('aria-hidden'); else copy.setAttribute('aria-hidden','true');
        spoiler.innerHTML = revealed ? '<span>Скрыть спойлеры</span>' : '<span>Содержит спойлеры</span><small>Нажмите, чтобы прочитать</small>';
        return;
      }
      if (event.target.closest('[data-clear-rating-filter]')) { reviewFilter = null; render(); jump('film-reviews'); return; }
      const button = event.target.closest('[data-review-edit],[data-review-remove]');
      if (!button || !signedIn()) return;
      if (button.dataset.reviewEdit) {
        const review = reviewsFromServer.find(item => String(item.id) === button.dataset.reviewEdit && item.mine);
        if (!review) return;
        form.elements.body.value = review.body;
        form.elements.spoiler.checked = Boolean(review.spoiler);
        filmRating.set(review.rating || 0);
        form.elements.body.focus();
        return;
      }
      button.disabled = true;
      try {
        const result = await account.request('review', {...reviewKey, action:'remove'});
        reviewsFromServer = result.reviews;
        render();
        notify('Отзыв удалён.');
      } catch (error) { notify(error.message); }
      finally { button.disabled = false; }
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!signedIn()) return;
      const data = new FormData(form), body = String(data.get('body') || '').trim();
      if (!body) { notify('Введите текст отзыва.'); form.elements.body.focus(); return; }
      const submit = form.querySelector('[type=submit]');
      if (submit) submit.disabled = true;
      try {
        const result = await account.request('review', {...reviewKey, body, rating:rating(filmRating.value), spoiler:data.has('spoiler')});
        reviewsFromServer = result.reviews;
        form.reset();
        filmRating.refresh();
        render();
        const mine = reviewsFromServer.find(review => review.mine);
        if (mine) jump('film-review-' + mine.id);
        notify('Отзыв опубликован.');
      } catch (error) { notify(error.message); }
      finally { if (submit) submit.disabled = false; }
    });
    document.querySelector('#film-review-sort').addEventListener('change', render);
    const explainBin = button => { if (button) ratingTooltip.textContent = `${Number(button.dataset.ratingBin).toLocaleString('ru')} / 5 · ${button.dataset.votes} ${plural(Number(button.dataset.votes),'отзыв','отзыва','отзывов')}`; };
    chart.addEventListener('pointerover', event => { if (!(keyboardPerson && document.activeElement.closest('[data-rating-bin]'))) explainBin(event.target.closest('[data-rating-bin]')); });
    chart.addEventListener('focusin', event => explainBin(event.target.closest('[data-rating-bin]')));
    chart.addEventListener('pointerleave', () => { const focused = document.activeElement.closest('[data-rating-bin]'); if (focused) explainBin(focused); else ratingTooltip.textContent = 'Наведите на столбец'; });
    chart.addEventListener('click', event => { const button = event.target.closest('[data-rating-bin]'); if (button) { reviewFilter = Number(button.dataset.ratingBin); render(); jump('film-reviews'); } });
    document.querySelector('#film-rating-reset').addEventListener('click', () => { reviewFilter = null; render(); });
    document.querySelectorAll('[data-scroll-target]').forEach(button => {
      const scroller = document.getElementById(button.dataset.scrollTarget);
      const sync = () => {
        const end = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
        button.disabled = Number(button.dataset.scrollDirection) < 0 ? scroller.scrollLeft < 2 : scroller.scrollLeft >= end - 2;
      };
      button.addEventListener('click', () => scroller.scrollBy({left:scroller.clientWidth * .85 * Number(button.dataset.scrollDirection),behavior:motion.matches ? 'instant' : 'smooth'}));
      scroller.addEventListener('scroll', sync, {passive:true});
      new ResizeObserver(sync).observe(scroller); sync();
    });
    const cards = [...document.querySelectorAll('#film-atmosphere [data-film-topics]')];
    const reset = document.querySelector('#film-reset-topic'), caption = document.querySelector('#film-related-caption');
    document.querySelectorAll('[data-film-tag]').forEach(button => button.addEventListener('click', () => {
      cards.forEach(card => card.hidden = !card.dataset.filmTopics.split(' ').includes(button.dataset.filmTag));
      caption.textContent = 'Тема: ' + button.textContent; reset.hidden = false; jump('film-atmosphere');
    }));
    reset.addEventListener('click', () => { cards.forEach((card,i) => card.hidden = i>=4); reset.hidden = true; caption.textContent = ''; });
    const popover = document.querySelector('#film-person-popover');
    const people = filmData.people || {};
    const catalog = window.KinoDropCatalog;
    const personData = id => {
      const local = people[id], current = catalog?.people[id];
      if (!local && !current) return null;
      const works = field => [...new Map([...(local?.[field] || []), ...(current?.[field] || [])].map(work => [work.id,work])).values()];
      return {...local, ...current, image:current?.image || local?.image, films:works('films'), directedFilms:works('directedFilms'), name: local?.name || current?.name, role: local?.role || 'Актёр'};
    };
    const personFilms = person => {
      const films = person.role.startsWith('Режиссёр') ? person.directedFilms : person.films;
      if (!films?.length) return '<p class="film-person-works">Фильмы появятся после парсинга.</p>';
      return `<p class="film-person-works"><strong>Фильмы:</strong> <span class="film-person-films">${films.map(film => `<a href="${escape(catalog?.url(film.href) || new URL(film.href, projectBase).href)}">${escape(film.title)}</a>`).join(', ')}</span></p>`;
    };
    let personAnchor, closeTimer, subscriptions, keyboardPerson = false;
    try { subscriptions = JSON.parse(localStorage.getItem('kinodrop-person-follows:v1')) || {}; } catch { subscriptions = {}; }
    if (!subscriptions || typeof subscriptions !== 'object' || Array.isArray(subscriptions)) subscriptions = {};
    const hidePerson = () => { clearTimeout(closeTimer); popover.hidden = true; personAnchor?.setAttribute('aria-expanded','false'); };
    const scheduleHide = () => { clearTimeout(closeTimer); closeTimer = setTimeout(() => { if (!popover.matches(':hover') && !popover.contains(document.activeElement) && document.activeElement !== personAnchor) hidePerson(); },180); };
    const positionPerson = () => {
      if (!personAnchor || popover.hidden) return;
      const anchor = personAnchor.getBoundingClientRect(), width = popover.getBoundingClientRect().width, height = popover.getBoundingClientRect().height;
      const left = Math.max(12,Math.min(document.documentElement.clientWidth - width - 12,anchor.left));
      const below = anchor.bottom + 12;
      const top = below + height <= innerHeight - 12 ? below : Math.max(12,anchor.top - height - 12);
      popover.style.left = left + 'px'; popover.style.top = top + 'px';
    };
    const followMarkup = id => `${icons[subscriptions[id] ? 'check' : 'plus'] || ''}<span>${subscriptions[id] ? 'Подписаны' : 'Подписаться'}</span>`;
    const showPerson = anchor => {
      clearTimeout(closeTimer);
      if (personAnchor !== anchor) personAnchor?.setAttribute('aria-expanded','false');
      personAnchor = anchor;
      const id = anchor.dataset.person, person = personData(id);
      popover.classList.toggle('is-empty',!person);
      popover.setAttribute('aria-label',person ? person.name : 'Пустая карточка: ' + anchor.textContent.trim());
      const external = /^\d+$/.test(id);
      const portrait = person?.image ? new URL(person.image,projectBase).href : external ? `https://st.kp.yandex.net/images/actor_iphone/iphone360_${id}.jpg` : '';
      popover.innerHTML = person ? `${portrait ? `<img class="film-person-portrait" src="${escape(portrait)}" alt="" width="360" height="450">` : ''}<div class="film-person-copy"><h3>${escape(person.name)}</h3><p class="film-person-role">${escape(person.role)}</p><button type="button" class="film-person-follow" data-person-follow="${escape(id)}" aria-pressed="${subscriptions[id] === true}">${followMarkup(id)}</button><div data-person-films>${personFilms(person)}</div>${external ? `<a class="film-person-page" href="https://www.kinopoisk.ru/name/${id}/" target="_blank" rel="noopener noreferrer">Страница персоны ${icons['arrow-up-right'] || ''}</a>` : ''}</div>` : '';
      popover.hidden = false; anchor.setAttribute('aria-expanded','true'); positionPerson();
    };
    document.querySelectorAll('[data-person]').forEach(anchor => {
      anchor.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch' && !keyboardPerson) showPerson(anchor); });
      anchor.addEventListener('pointerleave',scheduleHide);
      anchor.addEventListener('focus', () => showPerson(anchor));
      anchor.addEventListener('blur',scheduleHide);
      anchor.addEventListener('click', event => { event.preventDefault(); showPerson(anchor); });
      anchor.addEventListener('keydown', event => { keyboardPerson = true; if (event.key === 'ArrowDown') { event.preventDefault(); showPerson(anchor); popover.querySelector('button,a')?.focus({preventScroll:true}); } });
    });
    popover.addEventListener('pointerenter', () => clearTimeout(closeTimer));
    popover.addEventListener('pointerleave',scheduleHide);
    popover.addEventListener('focusout',scheduleHide);
    popover.addEventListener('click', event => {
      const button = event.target.closest('[data-person-follow]');
      if (!button) return;
      const id = button.dataset.personFollow, next = !subscriptions[id];
      try { localStorage.setItem('kinodrop-person-follows:v1',JSON.stringify({...subscriptions,[id]:next})); } catch { notify('Не удалось сохранить подписку в браузере.'); return; }
      subscriptions[id] = next; button.setAttribute('aria-pressed',String(next)); button.innerHTML = followMarkup(id);
      notify(next ? 'Персона сохранена в подписках на этом устройстве.' : 'Подписка снята.');
    });
    document.addEventListener('keydown', event => { keyboardPerson = true; if (event.key === 'Escape' && !popover.hidden) { event.preventDefault(); const anchor = personAnchor; hidePerson(); anchor?.focus({preventScroll:true}); hidePerson(); } });
    document.addEventListener('pointermove', event => { if (event.movementX || event.movementY) keyboardPerson = false; },{passive:true});
    document.addEventListener('pointerdown', event => { keyboardPerson = false; if (!popover.contains(event.target) && !event.target.closest('[data-person]')) hidePerson(); });
    addEventListener('scroll',() => {
      if (popover.hidden) return;
      if (document.activeElement === personAnchor || popover.contains(document.activeElement)) positionPerson();
      else hidePerson();
    },{passive:true});
    const dismissOutsidePerson = event => { if (!popover.contains(event.target)) hidePerson(); };
    addEventListener('wheel',dismissOutsidePerson,{passive:true}); addEventListener('touchmove',dismissOutsidePerson,{passive:true});
    addEventListener('resize',positionPerson);
    catalog?.subscribe(() => {
      if (!personAnchor || popover.hidden) return;
      const person = personData(personAnchor.dataset.person);
      const list = popover.querySelector('[data-person-films]');
      if (!person || !list) return;
      const focusedFilm = list.contains(document.activeElement) ? document.activeElement.closest('a')?.getAttribute('href') : null;
      list.innerHTML = personFilms(person);
      if (focusedFilm) [...list.querySelectorAll('a')].find(link => link.getAttribute('href') === focusedFilm)?.focus({preventScroll:true});
      positionPerson();
    });
    const renderHistory = () => {
      let history;
      try { history = JSON.parse(localStorage.getItem('kinodrop-view-history:v1')); } catch { history = []; }
      const entries = (Array.isArray(history) ? history : []).filter(item => {
        if (!item || !['film','series'].includes(item.kind) || typeof item.title !== 'string' || typeof item.href !== 'string' || typeof item.poster !== 'string') return false;
        try {
          const url = new URL(item.href,location.href), posterURL = new URL(item.poster,location.href);
          return url.origin === location.origin && (/^https?:$/.test(posterURL.protocol) || location.protocol === 'file:' && posterURL.protocol === 'file:');
        } catch { return false; }
      }).slice(0,8);
      const names = {film:'Фильм',series:'Сериал'};
      document.querySelector('#film-history-track').innerHTML = entries.length ? entries.map(item => `<a class="film-history-card" href="${escape(item.href)}"><div class="film-history-art"><img src="${escape(item.poster)}" alt="${escape(item.title)}" width="240" height="360" loading="lazy"><span>${names[item.kind] || ''}</span></div><h3>${escape(item.title)}</h3><p>${escape(item.year)}${item.year ? ' · ' : ''}${Number.isFinite(item.viewedAt) ? new Date(item.viewedAt).toLocaleDateString('ru',{day:'numeric',month:'long'}) : ''}</p></a>`).join('') : '<p class="film-history-empty">Здесь появятся страницы, которые вы открывали недавно.</p>';
    };
    addEventListener('kinodrop:history',renderHistory); addEventListener('storage',renderHistory);
    renderHistory();
    render();
  };
  if (document.readyState === 'loading' || document.readyState === 'interactive') document.addEventListener('DOMContentLoaded', init, {once:true}); else init();
})();
