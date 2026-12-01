(() => {
  'use strict';
  const base = new URL('.', document.currentScript.src);
  const $ = selector => document.querySelector(selector);
  const legacySignIn = $('#header-auth-btn'), legacySignOut = $('#profile-signout');
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g, 'е').trim();
  const clone = value => JSON.parse(JSON.stringify(value));
  const quantity = (value, forms) => `${value} ${forms[value % 100 >= 11 && value % 100 <= 14 ? 2 : value % 10 === 1 ? 0 : value % 10 >= 2 && value % 10 <= 4 ? 1 : 2]}`;
  const ranks = ['S', 'A', 'B', 'C', 'D', 'pool'];
  const categoryNames = {movies:'Фильмы', series:'Сериалы', games:'Игры', mixed:'Разное'};
  const topicNames = {actor:'Актёр', director:'Режиссёр', studio:'Студия', franchise:'Франшиза', genre:'Жанр', theme:'Своя тема'};
  const rankNames = {S:'Любимое', A:'Отлично', B:'Хорошо', C:'На раз', D:'Не моё'};
  const seeds = window.KinoDropTierSeeds || {catalog:[],lists:[]};
  const initialLists = seeds.lists.map(entry => ({...clone(entry), items:seeds.catalog.filter(item => Object.values(entry.ranks).flat().includes(item.id)), editorial:true, author:'Редакция KinoDrop', likes:0, liked:false, can_edit:false}));
  const safePoster = value => {
    if (!value) return '';
    try { const url = new URL(value, base); return ['https:','http:'].includes(url.protocol) || url.protocol === base.protocol && url.origin === base.origin && url.href.startsWith(base.href) ? url.href : ''; } catch { return ''; }
  };
  const poster = (item, lazy = true) => {
    const src = safePoster(item.poster);
    return src ? `<img src="${escape(src)}" alt="" data-tl-poster-title="${escape(item.title)}" loading="${lazy ? 'lazy' : 'eager'}" decoding="async">` : `<span class="tl-card-placeholder">${escape(item.title)}</span>`;
  };
  const miniBoard = entry => `<div class="tl-mini-board" aria-hidden="true">${ranks.slice(0,5).map(rank => `<div class="tl-mini-row" data-tl-rank="${rank}"><span class="tl-mini-label">${rank}</span><div class="tl-mini-items">${(entry.ranks[rank] || []).slice(0,9).map(id => { const item = entry.items.find(item => item.id === id); return item ? poster(item) : ''; }).join('')}</div></div>`).join('')}</div>`;
  const listLink = id => new URL(`tier-lists.html?list=${encodeURIComponent(id)}`, base).href;
  const cardHTML = (entry, home = false) => `<article class="tl-list-card"><a class="tl-list-link" href="${escape(listLink(entry.id))}" ${home ? '' : `data-tl-open="${escape(entry.id)}"`}><div class="tl-card-preview">${miniBoard(entry)}</div><div class="tl-card-content"><div class="tl-card-tags"><span>${escape(categoryNames[entry.category] || 'Разное')}</span><span>${escape(entry.subject || topicNames[entry.topic])}</span>${entry.status === 'draft' ? '<span>Черновик</span>' : ''}</div><h3>${escape(entry.title || 'Мой тир-лист')}</h3><p class="tl-card-description">${escape(entry.description || `${quantity(entry.items.length,['карточка','карточки','карточек'])} · ${topicNames[entry.topic] || 'Своя тема'}`)}</p></div></a><div class="tl-card-footer"><span class="tl-card-author"><span class="tl-author-avatar" aria-hidden="true">${entry.editorial ? 'К' : escape((entry.author || 'Вы')[0])}</span><span>${escape(entry.editorial ? 'KinoDrop · редакция' : entry.author || 'Вы')}</span></span>${home ? `<span class="tl-muted">${quantity(entry.items.length,['карточка','карточки','карточек'])}</span>` : `<button class="tl-like" type="button" data-tl-like="${escape(entry.id)}" aria-pressed="${Boolean(entry.liked)}" aria-label="${entry.liked ? 'Убрать лайк' : 'Нравится'}: ${escape(entry.title)}" ${entry.status === 'draft' ? 'disabled' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></svg><span>${Number(entry.likes) || 0}</span></button>`}</div></article>`;
  const request = async (path, body) => {
    const response = await fetch(`/api/${path}`, {cache:'no-store', credentials:'same-origin', signal:AbortSignal.timeout(8000), ...(body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {})});
    const data = await response.json().catch(() => { throw new Error('Сервис публикации недоступен. Попробуйте позже.'); });
    if (!response.ok) { const error = new Error(data.message || 'Не удалось выполнить действие.'); error.status = response.status; throw error; }
    return data;
  };
  const sortFeed = (entries, mode) => [...entries].sort((a,b) => (mode === 'popular' ? (b.likes || 0) - (a.likes || 0) : 0) || String(b.published_at || b.updated_at || '').localeCompare(a.published_at || a.updated_at || '') || a.title.localeCompare(b.title,'ru'));
  let homeRefresh;
  async function initHome() {
    const mount = $('[data-tier-community-home]');
    if (!mount) return;
    let entries = initialLists, mode = 'popular';
    mount.innerHTML = `<div class="tl-tabs" aria-label="Тир-листы сообщества"><button type="button" data-home-tiers="popular" aria-pressed="true">Популярные</button><button type="button" data-home-tiers="latest" aria-pressed="false">Последние</button><button type="button" data-home-tiers="editorial" aria-pressed="false">От редакции</button></div><div class="tl-grid" data-home-tier-grid></div><p class="tl-muted" data-home-tier-note hidden>Стартовые подборки редакции</p>`;
    const render = () => { mount.querySelector('[data-home-tier-grid]').innerHTML = sortFeed(entries.filter(item => mode !== 'editorial' || item.editorial),mode).slice(0,3).map(item => cardHTML(item,true)).join('') || '<p class="tl-empty">Пока нет опубликованных тир-листов. Создайте первый.</p>'; };
    mount.addEventListener('click',event => { const button = event.target.closest('[data-home-tiers]'); if (!button) return; mode = button.dataset.homeTiers; mount.querySelectorAll('[data-home-tiers]').forEach(tab => tab.setAttribute('aria-pressed',String(tab === button))); render(); if (location.protocol !== 'file:') homeRefresh(); });
    homeRefresh = async () => {
        try { const data = await request(`tiers?sort=${mode === 'popular' ? 'popular' : 'latest'}${mode === 'editorial' ? '&editorial=1' : ''}`); entries = data.items; mount.querySelector('[data-home-tier-note]').hidden = true; }
      catch { mount.querySelector('[data-home-tier-note]').hidden = false; }
      render();
    };
    render();
    if (location.protocol !== 'file:') await homeRefresh();
    else mount.querySelector('[data-home-tier-note]').hidden = false;
    addEventListener('focus',homeRefresh);
    setInterval(() => { if (!document.hidden && location.protocol !== 'file:') homeRefresh(); },20000);
  }
  function init() {
    if (!$('#tl-main')) { initHome(); return; }
    let entries = initialLists, mine = [], online = false, user = null, admin = false;
    const wantsAdmin = new URL(location.href).searchParams.get('admin') === '1';
    let category = new URL(location.href).searchParams.get('category') || 'all', mode = 'popular', visible = 9;
    let current = null, editing = false, selected = null, dragged = null, dirty = false, busy = false;
    let builderStep = 1, catalogLimit = 18, lastChange = null, autoTitle = true;
    let toastTimer, draftTimer, register = false, afterAuth = null, authOpener = null;
    const blank = () => ({title:'', category:categoryNames[category] ? category : 'movies', topic:'theme', subject:'', description:'', status:'draft', items:[], ranks:Object.fromEntries(ranks.map(rank => [rank,[]]))});
    const endpoint = () => admin ? 'admin/tiers' : 'tiers';
    const draftKey = () => `kinodrop-tier-draft:v2:${admin ? 'editorial' : user ? `user-${user.id}` : 'guest'}`;
    const toast = message => { clearTimeout(toastTimer); $('#tl-toast').textContent = message; $('#tl-toast').hidden = false; toastTimer = setTimeout(() => { $('#tl-toast').hidden = true; },5500); };
    const readDraft = () => {
      try {
        const value = JSON.parse(localStorage.getItem(draftKey()));
        if (value && typeof value.title === 'string' && Array.isArray(value.items) && value.items.length <= 60 && value.items.every(item => item && typeof item.id === 'string' && typeof item.title === 'string') && ranks.every(rank => Array.isArray(value.ranks?.[rank]))) return value;
      } catch { /* Unavailable or invalid storage must not prevent editing. */ }
      return null;
    };
    const persist = () => {
      clearTimeout(draftTimer);
      if (!current || !editing || !dirty) return;
      try { localStorage.setItem(draftKey(),JSON.stringify(current)); $('#tl-save-status').textContent = 'Черновик сохранён на этом устройстве.'; }
      catch { $('#tl-save-status').textContent = 'Браузер не сохранил черновик. Сохраните его в профиле.'; }
    };
    const markDirty = () => { dirty = true; clearTimeout(draftTimer); draftTimer = setTimeout(persist,400); $('#tl-save-status').textContent = 'Сохраняем черновик…'; };
    const route = params => { const url = new URL(location.href); url.search = ''; if (admin) url.searchParams.set('admin','1'); Object.entries(params).forEach(([key,value]) => url.searchParams.set(key,value)); history.pushState(null,'',url); };
    const syncHeader = () => {
      try { localStorage.setItem('kinodrop_logged_in',String(Boolean(user))); } catch {}
      window.dispatchEvent(new Event('storage'));
      const copy = $('.kd-profile-copy b'); if (copy) copy.textContent = user?.display_name || user?.username || 'Мой профиль';
      const link = $('#kd-profile-menu a[href*="tier-lists"]'); if (link) { link.href = new URL('tier-lists.html?mine=1',base).href; }
    };
    const updateConnection = () => {
      const node = $('#tl-connection');
      node.hidden = online && !admin;
      node.textContent = admin ? 'Режим редакции · публикации появятся от имени KinoDrop. Здесь также доступны черновики и управление публикациями.' : online ? '' : 'Публикация сейчас недоступна. Можно собрать тир-лист и сохранить черновик на этом устройстве. Ниже — последние доступные подборки.';
    };
    function renderFeed() {
      const query = norm($('#tl-feed-search').value), topic = $('#tl-topic-filter').value;
      let source = mode === 'mine' ? mine : entries;
      const draft = readDraft();
      if (mode === 'mine' && draft && (!draft.id || !source.some(item => item.id === draft.id))) source = [{...draft,id:'local-draft',author:'Вы · на устройстве',status:'draft',editorial:admin,can_edit:true,likes:0},...source];
      const filtered = sortFeed(source.filter(item => (category === 'all' || item.category === category) && (mode !== 'editorial' || item.editorial) && (topic === 'all' || item.topic === topic) && (!query || norm([item.title,item.subject,item.author,item.description].join(' ')).includes(query))),mode);
      $('#tl-feed-count').textContent = quantity(filtered.length,['подборка','подборки','подборок']);
      $('#tl-feed').innerHTML = filtered.length ? filtered.slice(0,visible).map(item => cardHTML(item)).join('') : `<div class="tl-empty">${mode === 'mine' ? 'Здесь будут ваши тир-листы и черновики.' : 'Таких подборок пока нет. Попробуйте другую тему или создайте свою.'}${mode === 'mine' && !user && !admin ? '<br><button class="tl-text-link" type="button" data-tl-login>Войти в профиль →</button>' : ''}</div>`;
      $('#tl-feed').setAttribute('aria-busy','false');
      $('#tl-load-more').hidden = filtered.length <= visible;
      document.querySelectorAll('[data-tl-category]').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.tlCategory === category)));
      document.querySelectorAll('[data-tl-feed]').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.tlFeed === mode)));
    }
    const refresh = async () => {
      if (location.protocol === 'file:') { updateConnection(); renderFeed(); return; }
      try {
        const session = await request('tiers/session');
        if (user?.id !== session.user?.id) {
          persist(); user = session.user;
          if (editing || current?.status === 'draft') {
            editing = false; current = null; $('#tl-workspace').hidden = true; $('#tl-hub').hidden = false;
          } else if (current) { current.can_edit = admin; $('#tl-edit').hidden = !admin; }
          syncHeader();
        }
        const [feed, personal] = await Promise.all([request(`${endpoint()}?sort=${mode === 'popular' ? 'popular' : 'latest'}${mode === 'editorial' ? '&editorial=1' : ''}`), user || admin ? request(`${endpoint()}?mine=1`) : Promise.resolve({items:[]})]);
        entries = feed.items.filter(item => item.status === 'published'); mine = personal.items; online = true;
      } catch { online = false; }
      updateConnection(); renderFeed();
    };
    function catalogItems() {
      const catalog = window.KinoDropCatalog;
      const combined = [...seeds.catalog];
      for (const film of catalog?.movies || []) {
        const cached = seeds.catalog.find(item => item.id === `movie:${film.id}`);
        combined.push({...cached,...film,poster:cached?.poster || film.poster,id:`movie:${film.id}`,category:'movies'});
      }
      for (const series of catalog?.series || []) {
        const cached = seeds.catalog.find(item => item.id === `series:${series.id}`);
        combined.push({...cached,...series,poster:cached?.poster || series.poster,id:`series:${series.id}`,category:'series'});
      }
      return [...new Map(combined.map(item => [item.id,item])).values()];
    }
    function matchesSubject(item) {
      const subject = norm(current.subject);
      if (!subject) return true;
      if (['actor','director'].includes(current.topic)) {
        const people = Object.values(window.KinoDropCatalog?.people || {}).filter(person => norm(person.name).includes(subject));
        const field = current.topic === 'actor' ? 'films' : 'directedFilms';
        if (people.some(person => person[field]?.some(film => `movie:${film.id}` === item.id))) return true;
      }
      const value = current.topic === 'genre' ? (item.genres || []).join(' ') : item[current.topic] || item.title;
      return norm(value).includes(subject);
    }
    const rememberChange = () => { lastChange = {items:clone(current.items),ranks:clone(current.ranks),selected}; };
    function openMobileScore() {
      const item = current.items.find(item => item.id === selected);
      if (!item) return;
      $('#tl-mobile-score-title').textContent = item.title;
      $('#tl-mobile-score-card').innerHTML = poster(item,false);
      updateMobileOrder();
      $('#tl-mobile-score details').open = false;
      $('#tl-mobile-score').showModal();
    }
    function closeMobileScore() {
      const previous = selected;
      $('#tl-mobile-score').close(); selected = null; renderBoard();
      [...$('#tl-workspace').querySelectorAll('[data-tl-item]')].find(node => node.dataset.tlItem === previous)?.focus({preventScroll:true});
    }
    function updateBuilder() {
      if (!current) return;
      $('#tl-workspace').dataset.step = editing ? String(builderStep) : 'viewer';
      $('#tl-stepper').hidden = !editing;
      $('#tl-builder-intro').hidden = !editing || builderStep !== 1;
      $('#tl-draft-badge').hidden = !editing;
      $('#tl-save-draft').hidden = !editing;
      $('#tl-draft-badge').textContent = current.status === 'published' ? 'Опубликован' : 'Черновик';
      document.querySelectorAll('[data-tl-step]').forEach(panel => { panel.hidden = editing ? Number(panel.dataset.tlStep) !== builderStep : panel.dataset.tlStep !== '3'; });
      document.querySelectorAll('[data-tl-go]').forEach(button => {
        const step = Number(button.dataset.tlGo);
        if (step === builderStep) button.setAttribute('aria-current','step'); else button.removeAttribute('aria-current');
        button.dataset.complete = String(step < builderStep);
      });
      $('#tl-previous').hidden = builderStep === 1;
      $('#tl-next').hidden = builderStep === 3;
      $('#tl-next').disabled = builderStep === 2 && current.items.length < 2;
      $('#tl-next').textContent = builderStep === 1 ? 'Далее: карточки →' : 'Далее: расстановка →';
      $('#tl-publish').hidden = builderStep !== 3;
      $('#tl-publish').disabled = busy || current.items.length < 2 || current.ranks.pool.length > 0;
      $('#tl-step-hint').textContent = builderStep === 1 ? 'Следующий шаг — выбрать карточки.' : builderStep === 2 ? current.items.length < 2 ? `Выберите ещё ${2-current.items.length} ${current.items.length ? 'карточку' : 'карточки'}, чтобы продолжить.` : `${quantity(current.items.length,['карточка выбрана','карточки выбраны','карточек выбрано'])} — можно расставлять.` : current.ranks.pool.length ? `Осталось распределить ${quantity(current.ranks.pool.length,['карточку','карточки','карточек'])}.` : 'Всё готово. После публикации тир-лист появится в общей ленте.';
      if (editing) $('#tl-workspace-title').textContent = current.title.trim() || 'Новый тир-лист';
      const subjectInfo = {actor:['Имя актёра','Том Хэнкс'],director:['Имя режиссёра','Кристофер Нолан'],studio:['Название студии','FromSoftware'],franchise:['Название франшизы','Властелин колец'],genre:['Жанр','Фантастика'],theme:['Тема подборки','Истории о космосе']}[current.topic] || ['Тема подборки','Истории о космосе'];
      $('#tl-subject-label').textContent = subjectInfo[0]; $('#tl-subject').placeholder = subjectInfo[1];
      $('#tl-match-subject').disabled = !current.subject.trim();
      $('#tl-subject-help').textContent = ['actor','director','studio','genre'].includes(current.topic) ? 'На следующем шаге можно отобрать карточки по этой теме.' : 'Карточки для этой темы вы выберете на следующем шаге.';
      $('#tl-undo').disabled = !lastChange;
      const chosenUndo = $('#tl-chosen-undo'); if (chosenUndo) chosenUndo.hidden = !lastChange;
    }
    function setStep(next, {validate=true,focus=true,persistStep=true} = {}) {
      if (!editing || busy) return;
      let error = '';
      if (current.title.trim()) $('#tl-title').removeAttribute('aria-invalid');
      if (validate && next > 1 && !current.title.trim()) { next = 1; error = 'Добавьте название тир-листа, чтобы продолжить.'; $('#tl-title').setAttribute('aria-invalid','true'); }
      else if (validate && next === 3 && current.items.length < 2) { next = 2; error = 'Выберите хотя бы две карточки. Нажмите на постеры в каталоге.'; }
      builderStep = Math.max(1,Math.min(3,next)); current._step = builderStep;
      $('#tl-step-error').hidden = !error; $('#tl-step-error').textContent = error;
      updateBuilder();
      if (persistStep) markDirty();
      if (focus) {
        const target = error && builderStep === 1 ? $('#tl-title') : $({1:'#tl-theme-heading',2:'#tl-picker-heading',3:'#tl-ranking-heading'}[builderStep]);
        target.focus({preventScroll:true});
        if (error && builderStep === 1) target.scrollIntoView({block:'center',behavior:'instant'});
        else $('#tl-stepper').scrollIntoView({block:'start',behavior:'instant'});
      }
    }
    function renderChosen() {
      $('#tl-items-count').textContent = `${current.items.length} / 60`;
      $('#tl-chosen-list').innerHTML = current.items.length ? current.items.map(item => `<div class="tl-chosen-item">${poster(item)}<span>${escape(item.title)}</span><button type="button" class="tl-chosen-remove" data-tl-remove-chosen="${escape(item.id)}" aria-label="Убрать из подборки: ${escape(item.title)}">×</button></div>`).join('') : '<div class="tl-chosen-empty"><span aria-hidden="true">＋</span><strong>Здесь будут ваши карточки</strong><p>Выберите постеры слева или добавьте свою карточку.</p></div>';
    }
    function renderCatalog() {
      if (!current || !editing) return;
      const query = norm($('#tl-catalog-search').value), only = $('#tl-match-subject').checked;
      const items = catalogItems().filter(item => (current.category === 'mixed' || item.category === current.category) && (!only || matchesSubject(item)) && (!query || norm([item.title,item.originalTitle,item.studio,item.actor,item.director,item.year].join(' ')).includes(query)));
      const focusAdd = document.activeElement?.dataset?.tlAdd;
      $('#tl-catalog-results').innerHTML = items.slice(0,catalogLimit).map(item => `<button class="tl-catalog-item" type="button" data-tl-add="${escape(item.id)}" aria-pressed="${current.items.some(card => card.id === item.id)}" aria-label="${current.items.some(card => card.id === item.id) ? 'Убрать' : 'Добавить'}: ${escape(item.title)}">${poster(item)}<span>${escape(item.title)}</span><small>${current.items.some(card => card.id === item.id) ? 'В подборке' : '＋ Добавить'}</small></button>`).join('') || '<div class="tl-empty">Таких карточек не нашлось. Измените название в поиске или добавьте свою карточку кнопкой выше.</div>';
      $('#tl-catalog-note').textContent = items.length ? `Показано ${Math.min(items.length,catalogLimit)} из ${items.length}` : '';
      $('#tl-library-count').textContent = `${quantity(items.length,['карточка','карточки','карточек'])} в каталоге`;
      $('#tl-catalog-more').hidden = items.length <= catalogLimit;
      renderChosen(); updateBuilder();
      const values = new Set(seeds.catalog.map(item => item[current.topic]).filter(Boolean));
      if (['actor','director'].includes(current.topic)) Object.values(window.KinoDropCatalog?.people || {}).filter(person => (current.topic === 'actor' ? person.films : person.directedFilms)?.length).forEach(person => values.add(person.name));
      $('#tl-subjects').innerHTML = [...values].map(value => `<option value="${escape(value)}"></option>`).join('');
      if (focusAdd) [...$('#tl-catalog-results').querySelectorAll('[data-tl-add]')].find(node => node.dataset.tlAdd === focusAdd)?.focus({preventScroll:true});
    }
    const boardCard = id => {
      const item = current.items.find(item => item.id === id);
      if (!item) return '';
      return editing ? `<button type="button" class="tl-board-card" draggable="true" data-tl-item="${escape(id)}" aria-pressed="${selected === id}" aria-label="${escape(item.title)}" title="${escape(item.title)}">${poster(item)}<span class="tl-board-card-title">${escape(item.title)}</span></button>` : `<span class="tl-board-card" title="${escape(item.title)}" role="img" aria-label="${escape(item.title)}">${poster(item)}<span class="tl-board-card-title">${escape(item.title)}</span></span>`;
    };
    function renderBoard() {
      if (!current) return;
      const focused = document.activeElement;
      const focusItem = focused?.dataset?.tlItem, focusRank = focused?.dataset?.tlMove;
      $('#tl-board').classList.toggle('tl-readonly',!editing);
      $('#tl-board').innerHTML = ranks.slice(0,5).map(rank => `<div class="tl-board-row" data-tl-rank="${rank}">${editing ? `<button type="button" class="tl-rank-button" data-tl-move="${rank}" aria-label="Переместить выбранную карточку в уровень ${rank}: ${rankNames[rank]}">` : '<div class="tl-rank-button">'}<strong>${rank}</strong><span>${rankNames[rank]}</span>${editing ? '</button>' : '</div>'}<div class="tl-dropzone" data-tl-zone="${rank}">${current.ranks[rank].map(boardCard).join('')}</div></div>`).join('');
      $('#tl-pool').innerHTML = current.ranks.pool.map(boardCard).join('');
      $('#tl-board-progress').textContent = `${current.items.length-current.ranks.pool.length} из ${current.items.length} распределено`;
      $('#tl-pool-count').textContent = current.ranks.pool.length;
      $('#tl-pool-done').hidden = current.ranks.pool.length > 0 || current.items.length === 0;
      $('#tl-pool').hidden = current.ranks.pool.length === 0;
      const item = current.items.find(item => item.id === selected);
      const selectedRank = item ? ranks.find(rank => current.ranks[rank].includes(selected)) : null;
      const selectedIndex = item ? current.ranks[selectedRank].indexOf(selected) : -1;
      document.querySelectorAll('.tl-quick-ranks button,.tl-mobile-score-ranks button').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.tlMove === selectedRank)));
      $('#tl-selection').textContent = item ? `«${item.title}» — какую оценку поставите?` : current.ranks.pool.length ? 'Выберите постер из нераспределённых, затем оценку S–D.' : 'Все карточки расставлены. Выберите любую, если хотите изменить оценку.';
      $('#tl-scoring').hidden = !item || matchMedia('(max-width: 700px)').matches;
      ['#tl-move-left','#tl-move-right','#tl-remove-item','#tl-return-pool'].forEach(selector => { $(selector).disabled = !item; });
      $('#tl-move-left').disabled = !item || selectedIndex <= 0;
      $('#tl-move-right').disabled = !item || selectedIndex >= current.ranks[selectedRank].length-1;
      $('#tl-return-pool').disabled = !item || selectedRank === 'pool';
      updateBuilder();
      if (focusItem) [...$('#tl-workspace').querySelectorAll('[data-tl-item]')].find(node => node.dataset.tlItem === focusItem)?.focus({preventScroll:true});
      else if (focusRank) $(`[data-tl-move="${focusRank}"]`)?.focus({preventScroll:true});
    }
    function showWorkspace(entry, edit, updateURL = true) {
      persist(); current = clone(entry); editing = edit; selected = null; dirty = false; lastChange = null; catalogLimit = 18; autoTitle = !current.title.trim();
      builderStep = [1,2,3].includes(current._step) ? current._step : current.items.length >= 2 ? 3 : 1;
      $('#tl-hub').hidden = true; $('#tl-workspace').hidden = false;
      $('#tl-workspace-title').textContent = edit ? (current.id ? 'Редактировать тир-лист' : 'Ваш новый тир-лист') : current.title;
      $('#tl-workspace-mode').textContent = admin ? 'Редакция KinoDrop' : edit ? 'Ваша версия' : `${categoryNames[current.category]} / ${topicNames[current.topic]}`;
      ['#tl-move-tools','#tl-editor-actions','#tl-pool-wrap'].forEach(selector => { $(selector).hidden = !edit; });
      $('#tl-view-actions').hidden = edit; $('#tl-view-description').hidden = edit; $('#tl-author-line').hidden = edit;
      $('#tl-view-description').textContent = current.description;
      $('#tl-author-line').textContent = [current.author, current.subject, current.status === 'draft' ? 'Черновик · виден только вам' : `${current.likes || 0} лайков`].filter(Boolean).join(' · ');
      $('#tl-board-step').textContent = edit ? 'Шаг 3 из 3' : 'Расстановка автора';
      $('#tl-ranking-heading').textContent = edit ? 'Теперь всё по местам' : 'От любимого до «не моё»';
      $('#tl-ranking-help').hidden = !edit;
      $('#tl-edit').hidden = !current.can_edit || !online;
      ['title','category','topic','subject','description'].forEach(key => { $(`#tl-${key}`).value = current[key] || ''; });
      $('#tl-title').required = edit;
      $('#tl-save-draft').textContent = current.status === 'published' ? 'Снять с публикации' : 'Сохранить черновик';
      $('#tl-publish').textContent = current.status === 'published' ? 'Обновить публикацию' : 'Опубликовать тир-лист ↗';
      $('#tl-save-status').textContent = edit ? 'Черновик сохраняется на устройстве.' : '';
      $('#tl-catalog-search').value = ''; $('#tl-match-subject').checked = false;
      $('#tl-step-error').hidden = true; $('#tl-title').removeAttribute('aria-invalid');
      renderCatalog(); renderBoard(); updateBuilder();
      if (updateURL) route(edit ? current.id ? {edit:current.id} : {new:'1'} : {list:current.id});
      scrollTo({top:0,behavior:'instant'}); $('#tl-workspace-title').focus({preventScroll:true});
    }
    async function openList(id, edit = false, updateURL = true) {
      if (id === 'local-draft') { const draft = readDraft(); if (draft) showWorkspace(draft,true,updateURL); return; }
      try {
        const entry = online ? await request(`${endpoint()}/list/${encodeURIComponent(id)}`) : entries.find(item => item.id === id);
        if (!entry) throw new Error('Тир-лист не найден или ещё не опубликован.');
        if (edit && !entry.can_edit) throw new Error('Редактировать тир-лист может только его автор.');
        showWorkspace(entry,edit,updateURL);
      } catch (error) { toast(error.message); }
    }
    const startNew = () => { const draft = readDraft(); showWorkspace(draft || blank(),true); if (draft) toast('Продолжаем ваш сохранённый черновик.'); };
    function applyPreset(id) {
      const preset = initialLists.find(entry => entry.id === id);
      if (!preset) return;
      const previous = editing && current ? clone(current) : readDraft();
      if (!editing || !current) showWorkspace(blank(),true);
      for (const key of ['title','category','topic','subject']) { current[key] = preset[key]; $(`#tl-${key}`).value = preset[key]; }
      autoTitle = false;
      current.items = clone(preset.items).map(item => ({id:item.id,title:item.title,poster:item.poster || ''}));
      current.ranks = Object.fromEntries(ranks.map(rank => [rank,rank === 'pool' ? current.items.map(item => item.id) : []]));
      lastChange = previous && (previous.title.trim() || previous.items.length) ? {entry:previous} : null;
      $('#tl-match-subject').checked = true;
      renderCatalog(); renderBoard(); setStep(2);
    }
    function moveItem(id, rank, beforeId = null) {
      if (!editing || !current.items.some(item => item.id === id) || !ranks.includes(rank)) return;
      if (id === beforeId) return;
      const mobileScore = $('#tl-mobile-score').open;
      if (mobileScore) $('#tl-mobile-score').close();
      rememberChange();
      ranks.forEach(key => { current.ranks[key] = current.ranks[key].filter(value => value !== id); });
      const index = beforeId ? current.ranks[rank].indexOf(beforeId) : -1;
      if (index < 0) current.ranks[rank].push(id); else current.ranks[rank].splice(index,0,id);
      selected = mobileScore ? null : id; markDirty(); renderBoard();
      const item = current.items.find(item => item.id === id); $('#tl-selection').textContent = `«${item.title}» → ${rank === 'pool' ? 'нераспределённые' : `уровень ${rank}`}. Оценку можно изменить.`;
      if (mobileScore) ($('#tl-pool [data-tl-item]') || $('#tl-pool-done')).focus({preventScroll:true});
    }
    function removeItem(id) {
      rememberChange();
      current.items = current.items.filter(item => item.id !== id); ranks.forEach(rank => { current.ranks[rank] = current.ranks[rank].filter(value => value !== id); });
      if (selected === id) selected = null; markDirty(); renderBoard(); renderCatalog();
    }
    function addItem(item) {
      if (current.items.some(entry => entry.id === item.id)) { removeItem(item.id); return; }
      if (current.items.length >= 60) { toast('В одном тир-листе может быть до 60 карточек.'); return; }
      rememberChange();
      current.items.push({id:item.id,title:item.title,poster:item.poster || ''}); current.ranks.pool.push(item.id);
      markDirty(); renderBoard(); renderCatalog();
    }
    function openAuth(callback = null) {
      if (!online) { toast('Публикация сейчас недоступна. Ваш черновик остаётся на устройстве.'); return; }
      afterAuth = callback; authOpener = document.activeElement; $('#tl-auth-error').textContent = ''; $('#tl-auth').showModal();
    }
    function closeAuth() { $('#tl-auth').close(); $('#tl-password').value = ''; afterAuth = null; authOpener?.focus(); }
    async function save(status) {
      if (busy || !current || !editing) return;
      const stepBeforeSave = builderStep;
      if (!$('#tl-title').value.trim()) { setStep(2); return; }
      if (status === 'published' && (builderStep !== 3 || current.items.length < 2)) { setStep(3); return; }
      if (status === 'published' && current.ranks.pool.length) { $('#tl-step-error').textContent = 'Распределите оставшиеся карточки: выберите постер, затем оценку S–D.'; $('#tl-step-error').hidden = false; return; }
      persist();
      if (!online) { toast('Черновик сохранён на устройстве. Опубликуйте его, когда сервис станет доступен.'); return; }
      if (!user && !admin) { openAuth(() => save(status)); return; }
      busy = true; $('#tl-publish').disabled = true; $('#tl-save-draft').disabled = true;
      $('#tl-editor-form').inert = true; $('#tl-back').disabled = true;
      try {
        const result = await request(`${endpoint()}/save`,{...current,status});
        dirty = false; clearTimeout(draftTimer); try { localStorage.removeItem(draftKey()); } catch {}
        current = result; await refresh();
        if (status === 'published') { showWorkspace(result,false); toast('Тир-лист опубликован и появился в последних подборках.'); }
        else { showWorkspace({...result,_step:stepBeforeSave},true); $('#tl-save-status').textContent = 'Черновик сохранён в профиле. В общей ленте его нет.'; toast('Черновик сохранён.'); }
      } catch (error) { $('#tl-save-status').textContent = error.message; toast(error.message); }
      finally { busy = false; $('#tl-save-draft').disabled = false; $('#tl-editor-form').inert = false; $('#tl-back').disabled = false; updateBuilder(); }
    }
    document.addEventListener('click',async event => {
      const create = event.target.closest('[data-tl-create]'); if (create) startNew();
      const preset = event.target.closest('[data-tl-preset]'); if (preset && !busy) applyPreset(preset.dataset.tlPreset);
      const stepButton = event.target.closest('[data-tl-go]'); if (stepButton) setStep(Number(stepButton.dataset.tlGo));
      const removeChosen = event.target.closest('[data-tl-remove-chosen]'); if (removeChosen && editing) { const previousIndex = current.items.findIndex(item => item.id === removeChosen.dataset.tlRemoveChosen); removeItem(removeChosen.dataset.tlRemoveChosen); const buttons = [...$('#tl-chosen-list').querySelectorAll('button')]; (buttons[Math.min(previousIndex,buttons.length-1)] || $('#tl-catalog-search')).focus({preventScroll:true}); }
      if (event.target.closest('[data-tl-undo]') && lastChange && editing) {
        if (lastChange.entry) { const previous = lastChange.entry; lastChange = null; showWorkspace(previous,true); markDirty(); toast('Предыдущая тема и карточки восстановлены.'); return; }
        current.items = clone(lastChange.items); current.ranks = clone(lastChange.ranks); selected = lastChange.selected; lastChange = null;
        markDirty(); renderBoard(); renderCatalog(); toast('Последнее изменение отменено.');
      }
      const open = event.target.closest('[data-tl-open]'); if (open && !event.ctrlKey && !event.metaKey && !event.shiftKey) { event.preventDefault(); openList(open.dataset.tlOpen); }
      if (event.target.closest('[data-tl-login]')) openAuth();
      const filter = event.target.closest('[data-tl-category]'); if (filter) { category = filter.dataset.tlCategory; visible = 9; renderFeed(); }
      const tab = event.target.closest('[data-tl-feed]'); if (tab) { mode = tab.dataset.tlFeed; visible = 9; await refresh(); }
      const add = event.target.closest('[data-tl-add]'); if (add) { const item = catalogItems().find(item => item.id === add.dataset.tlAdd); if (item && editing) addItem(item); }
      const card = event.target.closest('[data-tl-item]');
      if (card && editing) { selected = selected === card.dataset.tlItem ? null : card.dataset.tlItem; renderBoard(); const selectedCard = [...$('#tl-workspace').querySelectorAll('[data-tl-item]')].find(item => item.dataset.tlItem === card.dataset.tlItem); selectedCard?.focus({preventScroll:true}); if (selected && matchMedia('(max-width: 700px)').matches) openMobileScore(); }
      const move = event.target.closest('[data-tl-move]'); if (move && selected) moveItem(selected,move.dataset.tlMove);
      const zone = event.target.closest('[data-tl-zone]'); if (zone && selected && !card) moveItem(selected,zone.dataset.tlZone);
      const like = event.target.closest('[data-tl-like]');
      if (like) {
        if (!online) { toast('Лайки станут доступны после подключения к сервису публикации.'); return; }
        if (!user) { openAuth(); return; }
        like.disabled = true;
        try { const result = await request('tiers/like',{id:like.dataset.tlLike}); for (const entry of [...entries,...mine]) if (entry.id === like.dataset.tlLike) Object.assign(entry,result); renderFeed(); const next = [...document.querySelectorAll('[data-tl-like]')].find(button => button.dataset.tlLike === like.dataset.tlLike); next?.focus({preventScroll:true}); }
        catch (error) { toast(error.message); like.disabled = false; }
      }
    });
    $('#tl-editor-form').addEventListener('submit',event => { event.preventDefault(); builderStep < 3 ? setStep(builderStep+1) : save('published'); });
    $('#tl-next').addEventListener('click',() => setStep(builderStep+1));
    $('#tl-previous').addEventListener('click',() => setStep(builderStep-1));
    $('#tl-save-draft').addEventListener('click',() => { if (!current.title.trim()) { current.title = 'Мой тир-лист'; $('#tl-title').value = current.title; } markDirty(); save('draft'); });
    ['title','category','topic','subject','description'].forEach(key => $(`#tl-${key}`).addEventListener('input',() => {
      if (!editing || !current) return;
      current[key] = $(`#tl-${key}`).value;
      if (key === 'title') autoTitle = false;
      if (autoTitle && ['subject','category'].includes(key)) { current.title = current.subject.trim() ? `${categoryNames[current.category]}: ${current.subject.trim()}`.slice(0,100) : ''; $('#tl-title').value = current.title; }
      if (current.title.trim()) { $('#tl-title').removeAttribute('aria-invalid'); $('#tl-step-error').hidden = true; }
      markDirty(); updateBuilder(); if (['category','topic','subject'].includes(key)) { catalogLimit = 18; renderCatalog(); }
    }));
    $('#tl-open-custom').addEventListener('click',() => { $('#tl-custom-error').textContent = ''; $('#tl-custom-dialog').showModal(); $('#tl-custom-title').focus(); });
    const closeCustom = () => { $('#tl-custom-dialog').close(); $('#tl-open-custom').focus(); };
    $('#tl-close-custom').addEventListener('click',closeCustom);
    $('#tl-custom-dialog').addEventListener('cancel',event => { event.preventDefault(); closeCustom(); });
    $('#tl-custom-form').addEventListener('submit',event => {
      event.preventDefault();
      const title = $('#tl-custom-title'), image = $('#tl-custom-poster');
      if (!title.value.trim()) { title.focus(); $('#tl-custom-error').textContent = 'Введите название карточки.'; return; }
      if (!image.checkValidity() || image.value && !/^https?:\/\//i.test(image.value)) { image.focus(); $('#tl-custom-error').textContent = 'Укажите ссылку на постер, начинающуюся с https:// или http://.'; return; }
      if (current.items.length >= 60) { $('#tl-custom-error').textContent = 'В подборке уже 60 карточек. Уберите одну, чтобы добавить новую.'; return; }
      addItem({id:`custom:${crypto.randomUUID()}`,title:title.value.trim(),poster:image.value.trim()}); title.value = ''; image.value = ''; closeCustom();
    });
    $('#tl-catalog-search').addEventListener('input',() => { catalogLimit = 18; renderCatalog(); }); $('#tl-match-subject').addEventListener('change',renderCatalog);
    $('#tl-catalog-more').addEventListener('click',() => { catalogLimit += 18; renderCatalog(); });
    $('#tl-feed-search').addEventListener('input',() => { visible = 9; renderFeed(); }); $('#tl-topic-filter').addEventListener('change',renderFeed);
    $('#tl-load-more').addEventListener('click',() => { visible += 9; renderFeed(); });
    $('#tl-remove-item').addEventListener('click',() => { if (selected) removeItem(selected); });
    const reorder = delta => { if (!selected) return; const rank = ranks.find(rank => current.ranks[rank].includes(selected)), values = current.ranks[rank], index = values.indexOf(selected), next = index + delta; if (next < 0 || next >= values.length) return; rememberChange(); [values[index],values[next]] = [values[next],values[index]]; markDirty(); renderBoard(); };
    function updateMobileOrder() {
      const rank = ranks.find(rank => current.ranks[rank].includes(selected));
      const position = rank ? current.ranks[rank].indexOf(selected) : -1;
      $('#tl-mobile-left').disabled = position <= 0;
      $('#tl-mobile-right').disabled = position < 0 || position >= current.ranks[rank].length-1;
      $('#tl-mobile-order-note').textContent = rank ? `Место в ${rank === 'pool' ? 'нераспределённых' : `уровне ${rank}`}: ${position+1} из ${current.ranks[rank].length}` : '';
    }
    $('#tl-mobile-left').addEventListener('click',() => { reorder(-1); updateMobileOrder(); });
    $('#tl-mobile-right').addEventListener('click',() => { reorder(1); updateMobileOrder(); });
    $('#tl-return-pool').addEventListener('click',() => { if (selected) moveItem(selected,'pool'); });
    $('#tl-mobile-score-close').addEventListener('click',closeMobileScore);
    $('#tl-mobile-score').addEventListener('cancel',event => { event.preventDefault(); closeMobileScore(); });
    $('#tl-mobile-remove').addEventListener('click',() => { const id = selected; $('#tl-mobile-score').close(); if (id) removeItem(id); ($('#tl-pool [data-tl-item]') || $('#tl-pool-done')).focus({preventScroll:true}); });
    $('#tl-move-left').addEventListener('click',() => reorder(-1)); $('#tl-move-right').addEventListener('click',() => reorder(1));
    $('#tl-workspace').addEventListener('dragstart',event => { const card = event.target.closest('[data-tl-item]'); if (!card || !editing) return; dragged = card.dataset.tlItem; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain',dragged); card.classList.add('tl-dragging'); });
    $('#tl-workspace').addEventListener('dragend',() => { dragged = null; document.querySelectorAll('.tl-drag-over,.tl-dragging').forEach(node => node.classList.remove('tl-drag-over','tl-dragging')); });
    $('#tl-workspace').addEventListener('dragover',event => { const zone = event.target.closest('[data-tl-zone]'); if (zone && dragged && editing) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; zone.classList.add('tl-drag-over'); } });
    $('#tl-workspace').addEventListener('dragleave',event => { const zone = event.target.closest('[data-tl-zone]'); if (zone && !zone.contains(event.relatedTarget)) zone.classList.remove('tl-drag-over'); });
    $('#tl-workspace').addEventListener('drop',event => { const zone = event.target.closest('[data-tl-zone]'); if (!zone || !dragged || !editing) return; event.preventDefault(); const before = event.target.closest('[data-tl-item]'); moveItem(dragged,zone.dataset.tlZone,before?.dataset.tlItem); dragged = null; });
    $('#tl-workspace').addEventListener('keydown',event => { if (event.key === 'Escape' && selected) { selected = null; renderBoard(); } });
    $('#tl-back').addEventListener('click',async () => { persist(); editing = false; $('#tl-workspace').hidden = true; $('#tl-hub').hidden = false; route({}); await refresh(); $('#tl-heading').tabIndex = -1; $('#tl-heading').focus({preventScroll:true}); });
    $('#tl-edit').addEventListener('click',() => showWorkspace(current,true));
    $('#tl-use-template').addEventListener('click',() => { const copy = {...blank(), title:`${current.title}`.slice(0,100), category:current.category, topic:current.topic, subject:current.subject, description:current.description, items:clone(current.items), ranks:Object.fromEntries(ranks.map(rank => [rank,rank === 'pool' ? current.items.map(item => item.id) : []]))}; showWorkspace(copy,true); markDirty(); });
    $('#tl-share').addEventListener('click',async () => { const url = listLink(current.id); try { await navigator.clipboard.writeText(url); toast('Ссылка скопирована.'); } catch { const field = document.createElement('input'); field.value = url; field.className = 'tl-share-fallback'; field.setAttribute('aria-label','Ссылка на тир-лист'); $('#tl-view-actions').append(field); field.select(); toast('Скопируйте выделенную ссылку.'); } });
    // The shared header retains these original buttons as its authentication hooks.
    // Bind directly before DOMContentLoaded replaces the old header.
    const signIn = legacySignIn;
    if (signIn) signIn.addEventListener('click',() => openAuth());
    const signOut = legacySignOut;
    if (signOut) signOut.addEventListener('click',async () => {
      if (busy) return;
      persist();
      try { await request('tiers/logout',{}); user = null; mine = []; editing = false; current = null; $('#tl-workspace').hidden = true; $('#tl-hub').hidden = false; route({}); syncHeader(); await refresh(); toast('Вы вышли из аккаунта.'); }
      catch (error) { toast(error.message); }
    });
    $('#tl-auth-close').addEventListener('click',closeAuth);
    $('#tl-auth').addEventListener('cancel',event => { event.preventDefault(); closeAuth(); });
    $('#tl-auth-switch').addEventListener('click',() => { register = !register; $('#tl-login-fields').hidden = register; $('#tl-register-fields').hidden = !register; $('#tl-login').required = !register; $('#tl-username').required = register; $('#tl-email').required = register; $('#tl-auth-title').textContent = register ? 'Создать аккаунт' : 'Войти в KinoDrop'; $('#tl-auth-submit').textContent = register ? 'Зарегистрироваться' : 'Войти'; $('#tl-auth-switch').textContent = register ? 'Уже есть аккаунт? Войти' : 'Нет аккаунта? Зарегистрироваться'; $('#tl-password').autocomplete = register ? 'new-password' : 'current-password'; $('#tl-auth-error').textContent = ''; $(register ? '#tl-username' : '#tl-login').focus(); });
    $('#tl-auth-form').addEventListener('submit',async event => {
      event.preventDefault(); $('#tl-auth-submit').disabled = true; $('#tl-auth-error').textContent = '';
      try {
        const result = await request(register ? 'tiers/register' : 'tiers/login',{login:$('#tl-login').value, username:$('#tl-username').value, email:$('#tl-email').value, password:$('#tl-password').value});
        const previousKey = draftKey(); user = result.user;
        if (editing && current && !current.id) { dirty = true; persist(); try { localStorage.removeItem(previousKey); } catch {} }
        syncHeader(); const next = afterAuth; closeAuth(); await refresh(); toast(`Вы вошли как ${user.display_name || user.username}.`); if (next) await next();
      } catch (error) { $('#tl-auth-error').textContent = error.message; }
      finally { $('#tl-auth-submit').disabled = false; }
    });
    const readURL = async () => {
      const query = new URL(location.href).searchParams;
      if (query.has('list')) await openList(query.get('list'),false,false);
      else if (query.has('edit')) await openList(query.get('edit'),true,false);
      else if (query.has('new')) showWorkspace(readDraft() || blank(),true,false);
      else { persist(); editing = false; $('#tl-workspace').hidden = true; $('#tl-hub').hidden = false; if (query.has('mine')) mode = 'mine'; renderFeed(); }
    };
    addEventListener('popstate',readURL);
    addEventListener('pagehide',persist);
    document.addEventListener('visibilitychange',() => { if (document.hidden) persist(); else refresh(); });
    addEventListener('focus',() => { refresh(); });
    setInterval(() => { if (!document.hidden && !editing) refresh(); },20000);
    window.KinoDropCatalog?.subscribe(() => { renderCatalog(); });
    const starterEntries = ['editorial-nolan','editorial-hanks','editorial-fromsoftware'].map(id => initialLists.find(entry => entry.id === id)).filter(Boolean);
    $('#tl-starter-list').innerHTML = starterEntries.map(entry => `<button class="tl-starter" type="button" data-tl-preset="${escape(entry.id)}"><span class="tl-starter-posters" aria-hidden="true">${entry.items.slice(0,3).map(item => poster(item)).join('')}</span><span class="tl-starter-copy"><small>${escape(categoryNames[entry.category])} · ${escape(topicNames[entry.topic])}</small><strong>${escape(entry.subject)}</strong><span>${quantity(entry.items.length,['карточка','карточки','карточек'])} · собрать свою версию</span></span><span class="tl-starter-arrow" aria-hidden="true">↗</span></button>`).join('');
    $('#tl-theme-presets').innerHTML = starterEntries.map(entry => `<button type="button" class="tl-theme-preset" data-tl-preset="${escape(entry.id)}"><span><strong>${escape(entry.subject)}</strong><small>${escape(categoryNames[entry.category])} · ${quantity(entry.items.length,['карточка','карточки','карточек'])}</small></span><span aria-hidden="true">→</span></button>`).join('');
    $('#tl-hero-board').innerHTML = miniBoard({...initialLists[0],ranks:{S:['movie:258687','movie:inception'],A:['movie:dark-knight'],B:['movie:oppenheimer'],C:['movie:tenet'],D:[]}});
    (async () => {
      if (location.protocol !== 'file:') {
        try { const session = await request('tiers/session'); user = session.user; online = true; if (wantsAdmin) { await request('admin/tiers'); admin = true; mode = 'mine'; } }
        catch { online = false; }
      }
      syncHeader(); await refresh(); await readURL();
    })();
  }
  document.addEventListener('error',event => {
    if (!(event.target instanceof HTMLImageElement) || !event.target.hasAttribute('data-tl-poster-title')) return;
    const fallback = document.createElement('span'); fallback.className = 'tl-poster-unavailable';
    fallback.textContent = event.target.dataset.tlPosterTitle; fallback.setAttribute('aria-hidden','true');
    event.target.replaceWith(fallback);
  },true);
  if (document.readyState === 'loading' || document.readyState === 'interactive') document.addEventListener('DOMContentLoaded',init,{once:true}); else init();
})();
