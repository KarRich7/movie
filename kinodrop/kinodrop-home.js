(() => {
  'use strict';
  const data = window.KinoDropHomeData;
  if (!data) return;
  const editorial = window.KinoDropHomeEditorial || {items:[],collections:{}};
  const releases = window.KinoDropHomeReleases || {movies:[],series:[]};
  const discovery = window.KinoDropHomeDiscovery || {moods:[],descriptions:{},images:{}};
  const monthly = window.KinoDropHomeMonthly || {movies:[],series:[],features:{}};
  const catalog = window.KinoDropCatalog;
  const account = window.KinoDropAccount;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const storageKey = 'kinodrop-home-plans:v1';
  const labels = {film:'Фильм',series:'Сериал'};
  const groupLabels = {movies:'Фильмы',series:'Сериалы'};
  const $ = selector => document.querySelector(selector);
  const number = value => Number(value).toLocaleString('ru-RU',{minimumFractionDigits:1,maximumFractionDigits:1});
  const safeURL = value => {
    if (typeof value !== 'string' || !value.trim()) return '';
    try { const url = new URL(value,location.href); return ['http:','https:'].includes(url.protocol) || url.protocol === location.protocol && url.origin === location.origin ? url.href : ''; } catch { return ''; }
  };
  const el = (tag,className,text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
  const icons = {plus:'<path d="M12 5v14M5 12h14"/>',check:'<path d="m5 12 4 4L19 6"/>',arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',star:'<path d="m12 2.7 2.9 5.8 6.4.9-4.7 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4L3 9.4l6.2-.9Z"/>'};
  const icon = name => { const svg = document.createElementNS('http://www.w3.org/2000/svg','svg'); svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true'); svg.innerHTML = icons[name] || icons.arrow; return svg; };
  const image = (source,title,className='') => { const img = el('img',className); img.src = safeURL(source); img.alt = title || ''; img.loading = 'lazy'; img.decoding = 'async'; img.addEventListener('error',() => { img.hidden = true; },{once:true}); return img; };
  const enrich = item => ({...item,description:item.description || editorial.descriptions?.[item.id] || discovery.descriptions?.[item.id] || '',image:item.image || editorial.images?.[item.id] || discovery.images?.[item.id] || ''});
  data.movies = data.movies.map(enrich);
  const validItem = item => item && typeof item.id === 'string' && typeof item.title === 'string' && ['film','series'].includes(item.kind);
  let plans = [];
  try { const stored = JSON.parse(localStorage.getItem(storageKey)); plans = Array.isArray(stored) ? stored.filter(item => item && typeof item.id === 'string').slice(0,100) : []; } catch { /* Browsing does not depend on storage. */ }
  const all = () => [...data.movies,...data.series,...editorial.items,...['movies','series'].flatMap(group => releases[group] || []),...plans].filter(validItem).map(enrich);
  const curatedItems = new Map(all().map(item => [item.id,item]));
  const find = id => all().find(item => item.id === id) || curatedItems.get(id);
  const itemURL = item => safeURL(item.href) || `title.html?id=${encodeURIComponent(item.id)}`;
  const planned = id => account ? account.getMark(find(id) || {id},'planned') : plans.some(item => item.id === id);
  let notificationTimer;
  const notify = message => { const status = $('[data-home-status]'); if (!status) return; clearTimeout(notificationTimer); status.textContent = message; notificationTimer = setTimeout(() => status.textContent = '',4200); };
  const score = item => {
    const node = el('span','home-score');
    if (Number.isFinite(item.rating)) { node.append(icon('star'),document.createTextNode(number(item.rating))); node.setAttribute('aria-label',`Оценка ${number(item.rating)} из 10`); }
    return node;
  };
  const planButton = item => {
    const button = el('button','home-plan'); button.type = 'button'; button.dataset.homePlan = item.id;
    button.append(icon('plus'),el('span','', 'В планы')); return button;
  };
  const syncPlans = () => document.querySelectorAll('[data-home-plan]').forEach(button => {
    const item = find(button.dataset.homePlan); if (!item) return;
    const saved = planned(item.id); button.setAttribute('aria-pressed',String(saved));
    button.setAttribute('aria-label',`${saved ? 'Убрать из планов' : 'Добавить в планы'}: ${item.title}`);
    button.replaceChildren(icon(saved ? 'check' : 'plus'),el('span','',saved ? 'В планах' : 'В планы'));
  });
  const card = item => {
    const article = el('article','home-card'); const link = el('a','home-card-target'); link.href = itemURL(item);
    link.setAttribute('aria-label',`${item.title}, ${labels[item.kind]}, ${item.year}${Number.isFinite(item.rating) ? ', оценка '+number(item.rating)+' из 10' : ''}`);
    const art = el('span','home-card-image'); const img = image(item.poster,''); img.width = 300; img.height = 450;
    art.append(el('span','home-poster-fallback',item.title),img);
    if (Number.isFinite(item.rating)) art.append(el('span','home-card-badge',number(item.rating)));
    link.append(art,el('strong','home-card-title',item.title),el('span','home-card-meta',[item.year,item.genre || item.genres?.[0] || labels[item.kind]].filter(Boolean).join(' · ')));
    article.append(link); return article;
  };
  const railButtons = rail => {
    const section = rail.closest('.home-section');
    const prev = section?.querySelector('[data-rail-prev]'), next = section?.querySelector('[data-rail-next]');
    if (prev) prev.disabled = rail.scrollLeft < 3;
    if (next) next.disabled = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 3;
  };
  const renderRail = (selector,items) => {
    const rail = $(selector); if (!rail) return;
    const position = rail.scrollLeft; const focused = rail.contains(document.activeElement) ? document.activeElement?.closest('a')?.getAttribute('href') : null;
    rail.replaceChildren(...items.map(card)); rail.scrollLeft = position; railButtons(rail);
    if (focused) [...rail.querySelectorAll('a')].find(link => link.getAttribute('href') === focused)?.focus({preventScroll:true});
  };
  const renderPlans = () => {
    const section = $('#home-plans');
    if (section) {
      const current = [...all(), ...(catalog?.movies || []).map(item=>({...item,kind:'film'})), ...(catalog?.series || [])];
      const distinct = new Map(current.filter(validItem).map(item=>{
        const key=account?.identity(item) || item;
        return [key.kind+':'+key.id,item];
      }));
      const visible = account ? [...distinct.values()].filter(item=>account.getMark(item,'planned')) : plans.filter(validItem);
      section.hidden = !visible.length;
      renderRail('[data-home-plans]',visible);
    }
    syncPlans();
  };
  const togglePlan = async item => {
    try {
      const value = !planned(item.id);
      if (account) await account.setMark(item,'planned',value);
      const next = value ? [item,...plans.filter(entry=>entry.id!==item.id)].slice(0,100) : plans.filter(entry=>entry.id!==item.id);
      plans=next;
      if (!account?.user) localStorage.setItem(storageKey,JSON.stringify(next));
      renderPlans();
      notify(`${item.title} — ${value ? 'добавлено в планы' : 'убрано из планов'}`);
    } catch (error) { notify(error.message || 'Не удалось сохранить планы.'); }
  };
  addEventListener('kinodrop-account-change',renderPlans);
  document.addEventListener('click',event => { const button = event.target.closest('[data-home-plan]'); if (!button) return; const item = find(button.dataset.homePlan); if (item) togglePlan(item); });
  const renderScoreCards = () => {
    const grid = $('[data-home-scores]'); if (!grid) return;
    const items = data.movies.filter(item => Number.isFinite(item.rating) && item.rating >= 8.5).slice().sort((a,b) => b.rating-a.rating || a.title.localeCompare(b.title,'ru')).slice(0,3);
    grid.replaceChildren(...items.map(item => {
      const article = el('article','score-card'), link = el('a'); link.href = itemURL(item);
      const art = el('span','score-card-art'); art.append(image(item.image || item.poster,''));
      const copy = el('div','score-card-copy'), text = el('div'); text.append(el('h3','',item.title),el('p','',[item.year,item.genre].filter(Boolean).join(' · '))); copy.append(text,score(item));
      link.append(art,copy); article.append(link); return article;
    }));
    grid.closest('.home-section').hidden = items.length === 0;
  };
  const releasePanel = $('[data-release-panel]'); let activeGroup = 'movies', activeRelease = 0, suppressReleaseClickUntil = 0;
  const backdropStates = new WeakMap();
  const updateReleaseBackdrop = item => {
    const theater = releasePanel?.querySelector('[data-release-theater]'); if (!theater) return;
    const layers = [...theater.querySelectorAll('[data-release-atmosphere]')]; if (layers.length < 2) return;
    let state = backdropStates.get(theater);
    if (!state) { state = {index:0,source:layers[0].src,version:0}; backdropStates.set(theater,state); }
    const request = ++state.version, source = safeURL(item.image || item.poster);
    if (!source || source === state.source) return;
    const nextIndex = 1-state.index, next = layers[nextIndex];
    next.hidden = false; next.dataset.artwork = item.image && item.image !== item.poster ? 'scene' : 'poster'; next.src = source;
    const commit = () => {
      if (!theater.isConnected || request !== state.version) return;
      layers.forEach((layer,index) => layer.classList.toggle('is-visible',index === nextIndex));
      state.index = nextIndex; state.source = source;
    };
    if (next.complete && next.naturalWidth) commit();
    else next.decode().then(commit).catch(() => { /* Keep the current artwork if the replacement is unavailable. */ });
  };
  const releaseCopy = item => {
    const copy = el('div','release-copy'); copy.dataset.releaseCopy = '';
    copy.append(el('span','home-label',item.releaseLabel || 'Новая история'),el('h2','',item.title));
    copy.append(el('div','release-meta',[item.year,item.genre].filter(Boolean).join(' · ')),el('p','',item.description || ''));
    const actions = el('div','home-actions'), link = el('a','home-primary','Подробнее'); link.href = itemURL(item); link.setAttribute('aria-label','Подробнее: '+item.title); link.append(icon('arrow'));
    actions.append(link,planButton(item)); copy.append(actions); return copy;
  };
  const selectRelease = (index,announce=false,focus=false) => {
    const items = releases[activeGroup] || []; if (!items.length || !releasePanel) return;
    activeRelease = (index + items.length) % items.length;
    const item = items[activeRelease], current = releasePanel.querySelector('[data-release-copy]');
    current?.replaceWith(releaseCopy(item));
    updateReleaseBackdrop(item);
    releasePanel.querySelectorAll('[data-release-select]').forEach((button,i) => {
      let offset = (i-activeRelease+items.length)%items.length;
      if (offset > items.length/2) offset -= items.length;
      button.style.setProperty('--offset',offset); button.style.setProperty('--distance',Math.abs(offset));
      button.setAttribute('aria-pressed',String(i === activeRelease)); button.tabIndex = i === activeRelease ? 0 : -1;
    });
    releasePanel.querySelectorAll('[data-release-marker]').forEach((marker,i) => marker.classList.toggle('is-active',i === activeRelease));
    if (focus) releasePanel.querySelector(`[data-release-select="${activeRelease}"]`)?.focus({preventScroll:true});
    syncPlans();
    if (announce) $('[data-release-status]').textContent = `${item.title}. ${groupLabels[activeGroup]}.`;
  };
  const renderReleases = (group,announce=false) => {
    if (!releasePanel) return; activeGroup = group;
    const items = releases[group] || [];
    document.querySelectorAll('[data-release-tab]').forEach(button => { const selected = button.dataset.releaseTab === group; button.setAttribute('aria-selected',String(selected)); button.tabIndex = selected ? 0 : -1; });
    releasePanel.setAttribute('aria-labelledby','release-tab-'+group);
    if (!items.length) { releasePanel.replaceChildren(el('p','release-empty','Новинки этого раздела скоро появятся.')); return; }
    const theater = el('article','release-theater'); theater.dataset.releaseTheater = '';
    const backgrounds = [0,1].map(index => { const background = image(items[0].image || items[0].poster,'','release-atmosphere'+(index === 0 ? ' is-visible' : '')); background.loading = 'eager'; background.width = 1200; background.height = 700; background.dataset.releaseAtmosphere = ''; background.dataset.artwork = items[0].image && items[0].image !== items[0].poster ? 'scene' : 'poster'; return background; });
    const gallery = el('div','release-gallery'), stage = el('div','release-scene'); stage.dataset.releaseStage = ''; stage.setAttribute('role','group'); stage.setAttribute('aria-label','Выберите новинку');
    items.forEach((item,index) => {
      const button = el('button','release-poster'); button.type = 'button'; button.dataset.releaseSelect = String(index); button.setAttribute('aria-label','Выбрать: '+item.title);
      const art = el('span','release-poster-art'), img = image(item.poster,''); img.width = 300; img.height = 450; img.loading = 'eager'; img.draggable = false;
      art.append(img); button.append(art); stage.append(button);
    });
    const navigation = el('div','release-navigation');
    const arrows = el('div','release-arrows');
    ['prev','next'].forEach(direction => { const button = el('button','home-round'); button.type = 'button'; button.setAttribute(`data-release-${direction}`,''); button.setAttribute('aria-label',direction === 'prev' ? 'Предыдущая новинка' : 'Следующая новинка'); const svg = icon('arrow'); svg.style.rotate = direction === 'prev' ? '180deg' : '0deg'; button.append(svg); arrows.append(button); });
    navigation.append(el('span','release-caption','Другие новинки'),arrows); gallery.append(stage,navigation);
    const position = el('div','release-position'); position.setAttribute('aria-hidden','true'); items.forEach((_,i) => { const marker = el('i'); marker.dataset.releaseMarker = String(i); position.append(marker); });
    theater.append(...backgrounds,releaseCopy(items[0]),gallery,position); releasePanel.replaceChildren(theater); selectRelease(0);
    if (announce) $('[data-release-status]').textContent = `${groupLabels[group]}: ${items.length} новинки.`;
  };
  document.querySelectorAll('[data-release-tab]').forEach(button => {
    button.addEventListener('click',() => renderReleases(button.dataset.releaseTab,true));
    button.addEventListener('keydown',event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key) || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault(); const tabs = [...document.querySelectorAll('[data-release-tab]')], index = tabs.indexOf(button);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length-1 : (index+(event.key === 'ArrowRight' ? 1 : -1)+tabs.length)%tabs.length;
      tabs[next].focus(); renderReleases(tabs[next].dataset.releaseTab,true);
    });
  });
  releasePanel?.addEventListener('click',event => {
    const poster = event.target.closest('[data-release-select]');
    if (poster) { if (performance.now() < suppressReleaseClickUntil) return; selectRelease(Number(poster.dataset.releaseSelect),true); }
    else if (event.target.closest('[data-release-next]')) selectRelease(activeRelease+1,true);
    else if (event.target.closest('[data-release-prev]')) selectRelease(activeRelease-1,true);
  });
  releasePanel?.addEventListener('keydown',event => {
    if (!event.target.closest('[data-release-stage]') || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key) || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault(); const length = releases[activeGroup].length;
    selectRelease(event.key === 'Home' ? 0 : event.key === 'End' ? length-1 : activeRelease+(event.key === 'ArrowRight' ? 1 : -1),true,true);
  });
  let swipeStart = null;
  releasePanel?.addEventListener('pointerdown',event => { if (event.isPrimary && event.target.closest('[data-release-stage]')) swipeStart = {x:event.clientX,y:event.clientY,id:event.pointerId}; });
  releasePanel?.addEventListener('pointerup',event => {
    if (!swipeStart || event.pointerId !== swipeStart.id) return;
    const dx = event.clientX-swipeStart.x, dy = event.clientY-swipeStart.y; swipeStart = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)*1.3) { suppressReleaseClickUntil = performance.now()+350; selectRelease(activeRelease+(dx < 0 ? 1 : -1),true); }
  });
  releasePanel?.addEventListener('pointercancel',() => swipeStart = null);
  let activeMood = discovery.moods[0]?.id;
  const renderMood = (id,announce=false) => {
    const host = $('[data-mood-result]'), mood = discovery.moods.find(item => item.id === id); if (!host || !mood) return;
    const focused = host.contains(document.activeElement) ? document.activeElement.closest('a')?.getAttribute('href') : '';
    activeMood = id;
    document.querySelectorAll('[data-mood]').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.mood === id)));
    const scene = el('div','mood-scene'), copy = el('div','mood-copy');
    copy.append(el('span','home-label','Твоя волна'),el('h3','',mood.title),el('p','',mood.description));
    const first = find(mood.ids[0]);
    if (first) { const link = el('a','mood-scene-link','Начать с фильма'); link.href = itemURL(first); link.setAttribute('aria-label','Начать с фильма: '+first.title); link.append(icon('arrow')); copy.append(link); }
    const backdrop = image(mood.image,'','mood-scene-image'); backdrop.width = 900; backdrop.height = 700;
    scene.append(backdrop,el('span','mood-scene-caption',mood.sceneLabel),copy);
    const picks = el('div','mood-picks'), heading = el('div','mood-picks-heading'), dot = el('span','mood-picks-dot'); dot.setAttribute('aria-hidden','true');
    heading.append(el('span','','Фильм и сериал под настроение'),dot);
    const cards = el('div','mood-cards');
    mood.ids.map(find).filter(Boolean).forEach(item => { const node = card(item); node.classList.add('mood-card'); node.prepend(el('span','mood-card-kind',labels[item.kind])); cards.append(node); });
    picks.append(heading,cards); host.replaceChildren(scene,picks);
    if (focused) [...host.querySelectorAll('a')].find(link => link.getAttribute('href') === focused)?.focus({preventScroll:true});
    if (announce) { $('[data-mood-status]').textContent = `${mood.label}: ${mood.ids.map(find).filter(Boolean).map(item => item.title).join(', ')}.`; document.dispatchEvent(new CustomEvent('kinodrop:mood-change',{detail:{host}})); }
  };
  document.querySelectorAll('[data-mood]').forEach(button => button.addEventListener('click',() => renderMood(button.dataset.mood,true)));
  let monthlyGroup = 'movies';
  const syncMonthlyScroll = () => {
    const track = $('[data-monthly-track]'); if (!track) return;
    const max = Math.max(0,track.scrollWidth-track.clientWidth), position = Math.abs(track.scrollLeft);
    const prev = $('[data-monthly-prev]'), next = $('[data-monthly-next]');
    if (prev) prev.disabled = position < 3;
    if (next) next.disabled = position >= max-3;
  };
  const moveMonthly = direction => {
    const track = $('[data-monthly-track]'); if (!track) return;
    track.scrollBy({left:track.clientWidth*.8*direction,behavior:reduced.matches ? 'instant' : 'smooth'});
  };
  const renderMonthly = (group,announce=false) => {
    const host = $('[data-monthly-panel]'); if (!host) return;
    const items = (monthly[group] || []).map(find).filter(Boolean); if (!items.length) return;
    const previous = host.querySelector('[data-monthly-track]'), scrollPosition = monthlyGroup === group ? previous?.scrollLeft || 0 : 0;
    const focused = host.contains(document.activeElement) ? document.activeElement.closest('a')?.getAttribute('href') : '';
    monthlyGroup = group;
    document.querySelectorAll('[data-monthly-tab]').forEach(button => { const selected = button.dataset.monthlyTab === group; button.setAttribute('aria-selected',String(selected)); button.tabIndex = selected ? 0 : -1; });
    host.setAttribute('aria-labelledby','monthly-tab-'+group);
    const list = el('ol','monthly-track'); list.id = 'home-monthly-track'; list.dataset.monthlyTrack = ''; list.tabIndex = 0; list.setAttribute('role','list'); list.setAttribute('aria-label',`${groupLabels[group]}: десять историй месяца`);
    items.slice(0,10).forEach((item,index) => {
      const position = index+1, entry = el('li','monthly-entry'), target = el('a','monthly-poster-link'); entry.value = position; entry.dataset.position = String(position); target.href = itemURL(item); target.setAttribute('aria-label',`${position} место: ${item.title}, ${item.year}${Number.isFinite(item.rating) ? ', оценка '+number(item.rating) : ''}`);
      const stage = el('span','monthly-poster-stage');
      const rank = el('span','monthly-rank',String(position)); rank.setAttribute('aria-hidden','true');
      const art = el('span','monthly-poster-art'), poster = image(item.poster,''); poster.width = 300; poster.height = 450;
      art.append(el('span','home-poster-fallback',item.title),poster); if (Number.isFinite(item.rating)) art.append(el('span','home-card-badge',number(item.rating)));
      stage.append(rank,art);
      const text = el('span','monthly-entry-copy'); text.append(el('strong','',item.title),el('span','',[item.year,item.genre].filter(Boolean).join(' · ')));
      target.append(stage,text); const save = planButton(item); save.classList.add('monthly-save'); entry.append(target,save); list.append(entry);
    });
    host.replaceChildren(list); list.scrollLeft = scrollPosition; syncPlans(); syncMonthlyScroll();
    list.addEventListener('scroll',syncMonthlyScroll,{passive:true});
    list.addEventListener('keydown',event => {
      if (event.target !== list || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key) || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      if (event.key === 'Home' || event.key === 'End') list.scrollTo({left:event.key === 'Home' ? 0 : list.scrollWidth,behavior:reduced.matches ? 'instant' : 'smooth'});
      else moveMonthly(event.key === 'ArrowLeft' ? -1 : 1);
    });
    if (focused) [...host.querySelectorAll('a')].find(link => link.getAttribute('href') === focused)?.focus({preventScroll:true});
    if (announce) $('[data-monthly-status]').textContent = `${monthly.label}. ${groupLabels[group]}: ${items.length} историй.`;
  };
  $('[data-monthly-prev]')?.addEventListener('click',() => moveMonthly(-1));
  $('[data-monthly-next]')?.addEventListener('click',() => moveMonthly(1));
  addEventListener('resize',syncMonthlyScroll,{passive:true});
  document.querySelectorAll('[data-monthly-tab]').forEach(button => {
    button.addEventListener('click',() => renderMonthly(button.dataset.monthlyTab,true));
    button.addEventListener('keydown',event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key) || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault(); const tabs = [...document.querySelectorAll('[data-monthly-tab]')], index = tabs.indexOf(button);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length-1 : (index+(event.key === 'ArrowRight' ? 1 : -1)+tabs.length)%tabs.length;
      tabs[next].focus({preventScroll:true}); renderMonthly(tabs[next].dataset.monthlyTab,true);
    });
  });
  const renderCollection = () => {
    const host = $('[data-collection-content]'); if (!host) return;
    const requested = new URLSearchParams(location.search).get('id') || 'logan';
    if (requested === 'indie') { location.replace('index.html'); return; }
    const id = requested === 'spider-man' ? 'logan' : requested, collection = editorial.collections[id];
    if (!collection) { host.replaceChildren(el('h1','','Подборка не найдена'),el('p','collection-empty','Выберите другую подборку на главной.')); return; }
    document.title = collection.title+' — KinoDrop';
    const cover = el('section','collection-cover'), copy = el('div','collection-cover-copy');
    copy.append(el('span','home-label',collection.kicker),el('h1','',collection.title),el('p','',collection.description)); cover.append(image(collection.image,''),copy);
    const section = el('section','home-section'); const heading = el('div','home-heading'); heading.append(el('h2','','В этой подборке')); section.append(heading);
    const list = el('div','collection-list');
    collection.ids.map(find).filter(Boolean).forEach(item => {
      const article = el('article','collection-entry'), description = el('div','collection-entry-description');
      const text = el('div'); text.append(el('h3','',item.title)); const meta = el('div','collection-entry-meta'); meta.append(document.createTextNode([item.year,item.genre || item.genres?.join(', ') || labels[item.kind]].filter(Boolean).join(' · ')),score(item)); text.append(meta); description.append(text); if (item.description) description.append(el('p','',item.description));
      const actions = el('div','collection-entry-actions'), link = el('a','home-primary','Подробнее'); link.href = itemURL(item); actions.append(link,planButton(item)); article.append(image(item.poster,'Постер: '+item.title),description,actions); list.append(article);
    });
    section.append(list); host.replaceChildren(cover,section); syncPlans();
  };
  const renderTitle = () => {
    const host = $('[data-title-content]'); if (!host) return;
    const item = find(new URLSearchParams(location.search).get('id'));
    if (!item) { host.replaceChildren(el('h1','','История не найдена'),el('p','collection-empty','Вернитесь на главную и выберите другую историю.')); return; }
    document.title = item.title+' — KinoDrop';
    const section = el('section','title-feature'), copy = el('div','title-copy');
    section.append(image(item.image || item.poster,'','title-backdrop'),image(item.poster,'Постер: '+item.title,'title-poster'));
    copy.append(el('span','home-label',item.releaseLabel || labels[item.kind]),el('h1','',item.title));
    if (item.originalTitle) copy.append(el('p','title-original',item.originalTitle));
    const meta = el('div','collection-entry-meta'); meta.append(document.createTextNode([item.year,item.genre].filter(Boolean).join(' · ')),score(item)); copy.append(meta);
    if (item.description) copy.append(el('p','title-description',item.description));
    const actions = el('div','home-actions'); actions.append(planButton(item));
    if (item.href) {
      const full = el('a','home-primary','Полная карточка');
      full.href = itemURL(item); full.append(icon('arrow')); actions.prepend(full);
    }
    if (safeURL(item.reference)) { const source = el('a','home-secondary','Официальный сайт ↗'); source.href = safeURL(item.reference); source.target = '_blank'; source.rel = 'noopener noreferrer'; actions.append(source); }
    copy.append(actions); if (item.reference) copy.append(el('p','title-source-note','Материалы и подробности — на официальной странице проекта.')); section.append(copy); host.replaceChildren(section); syncPlans();
  };
  renderRail('[data-home-movies]',data.movies); renderRail('[data-home-series]',data.series); renderPlans(); renderScoreCards(); renderReleases('movies'); renderMood(activeMood); renderMonthly(monthlyGroup); renderCollection(); renderTitle();
  document.querySelectorAll('.home-rail').forEach(rail => {
    const section = rail.closest('.home-section');
    section.querySelectorAll('[data-rail-prev],[data-rail-next]').forEach(button => button.addEventListener('click',() => rail.scrollBy({left:rail.clientWidth*.83*(button.hasAttribute('data-rail-prev') ? -1 : 1),behavior:reduced.matches ? 'instant' : 'smooth'})));
    rail.addEventListener('scroll',() => railButtons(rail),{passive:true});
    rail.addEventListener('keydown',event => { if (event.target !== rail || !['ArrowLeft','ArrowRight'].includes(event.key)) return; event.preventDefault(); rail.scrollBy({left:rail.clientWidth*.7*(event.key === 'ArrowLeft' ? -1 : 1),behavior:reduced.matches ? 'instant' : 'smooth'}); });
    new ResizeObserver(() => railButtons(rail)).observe(rail);
  });
  const updateCatalog = () => {
    if (!catalog?.loaded) return;
    data.movies = catalog.movies.map(movie => { const cache = data.localPosters[movie.id]; return enrich({...movie,id:'film:'+movie.id,kind:'film',poster:cache?.source === movie.poster ? cache.path : movie.poster,genre:movie.genres?.[0]}); });
    renderRail('[data-home-movies]',data.movies); renderScoreCards(); renderMood(activeMood); renderMonthly(monthlyGroup); renderCollection(); renderTitle();
  };
  catalog?.subscribe(updateCatalog); updateCatalog();
  addEventListener('storage',event => { if (event.key !== storageKey) return; try { const stored = JSON.parse(event.newValue); plans = Array.isArray(stored) ? stored.filter(item => item && typeof item.id === 'string').slice(0,100) : []; renderPlans(); } catch { /* Ignore malformed cross-tab values. */ } });
  const params = new URLSearchParams(location.search);
  if (document.body.dataset.homePage === 'home' && params.has('collection')) location.replace('collection.html?id='+encodeURIComponent(params.get('collection') === 'spider-man' ? 'logan' : params.get('collection')));
  const oldAnchors = new Map([
    ['#films', 'movies.html'], ['#series', 'series.html'], ['#games', '#home-releases'],
    ['#rating', '#home-monthly'], ['#ratings', '#home-monthly'], ['#reviews', '#home-monthly'],
    ['#home-games', '#home-releases'], ['#home-find', '#home-releases'], ['#news', '#home-releases'], ['#tier-lists', '#home-releases']
  ]);
  const destination = oldAnchors.get(location.hash);
  if (document.body.dataset.homePage === 'home' && destination) location.replace(destination);
})();
