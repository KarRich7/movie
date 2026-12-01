(() => {
  'use strict';
  document.addEventListener('error', event => {
    if (event.target.matches?.('.kd-credit-photo img, .film-person-portrait')) event.target.hidden = true;
  }, true);
  for (const image of document.querySelectorAll('.kd-credit-photo img')) {
    if (image.complete && !image.naturalWidth) image.hidden = true;
  }
  const data = window.KinoDetailData;
  if (!data || !document.body.classList.contains('detail-page')) return;
  const kind = document.body.dataset.detail, id = document.body.dataset.mediaId;
  const account = ['film','series'].includes(kind) ? window.KinoDropAccount : null;
  const key = `kinodrop-detail:${kind}:${id}:v1`;
  const read = (name, fallback) => { try { return JSON.parse(localStorage.getItem(name)) ?? fallback; } catch { return fallback; } };
  const storedState = read(key, null) ?? (data.legacyMediaId ? read(`kinodrop-detail:${kind}:${data.legacyMediaId}:v1`,{}) : {});
  const state = storedState && typeof storedState === 'object' && !Array.isArray(storedState) ? storedState : {};
  const icon = name => data.icons[name] || '';
  const escape = text => String(text ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const status = document.querySelector('[data-detail-status]');
  let statusTimer;
  const notify = text => { clearTimeout(statusTimer); status.textContent = text; statusTimer = setTimeout(() => status.textContent = '', 3500); };
  const save = () => { try { localStorage.setItem(key, JSON.stringify(state)); return true; } catch { notify('Не удалось сохранить. Проверьте свободное место и настройки браузера.'); return false; } };
  const number = value => Number(value).toLocaleString('ru-RU', {minimumFractionDigits:kind==='series'?0:1,maximumFractionDigits:1});
  const validRating = value => Number.isFinite(value) && value >= .5 && value <= 5 && Number.isInteger(value * 2);
  if (!validRating(state.rating)) {
    const legacy = data.imported ? null : read(`kinodrop-rating-${kind}`, null);
    state.rating = validRating(legacy) ? legacy : null;
  }
  document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));
  document.querySelectorAll('[data-state]').forEach(button => {
    const name = button.dataset.state;
    const draw = () => button.setAttribute('aria-pressed', String(account ? account.getMark({kind,id},name) : state[name] === true));
    draw();
    if (account) {
      addEventListener('kinodrop-account-change',draw);
      button.addEventListener('click',async()=>{
        const value=!account.getMark({kind,id},name);
        button.disabled=true;
        try {
          await account.setMark({kind,id},name,value);
          button.dispatchEvent(new CustomEvent('kinodrop-mark-saved',{detail:{value}}));
          notify(value ? button.dataset.onMessage : button.dataset.offMessage);
        } catch (error) { notify(error.message); }
        finally { button.disabled=false; }
      });
    } else button.addEventListener('click', () => { state[name] = !state[name]; draw(); if (save()) notify(state[name] ? button.dataset.onMessage : button.dataset.offMessage); });
  });
  document.querySelectorAll('[data-journal]').forEach(form => {
    const field = form.querySelector('textarea');
    field.value = typeof state.note === 'string' ? state.note : '';
    form.addEventListener('submit', event => { event.preventDefault(); state.note = field.value.trim(); if (save()) notify(state.note ? 'Заметка сохранена на этом устройстве' : 'Заметка очищена'); });
  });
  function ratingControl(container, value, onChange, label = 'Оценка', emptyLabel = 'Пока без оценки') {
    const output = container.querySelector('[data-score]');
    const stars = container.querySelector('[data-stars]');
    stars.replaceChildren();
    const paint=next=>{
      stars.querySelectorAll('.detail-star').forEach((star,index)=>star.querySelector('.detail-star-fill').style.width=`${Math.max(0,Math.min(1,(next||0)-index))*100}%`);
    };
    const draw = next => {
      value = validRating(next) ? next : null;
      output.textContent = value ? `${number(value)} / 5` : emptyLabel;
      paint(value);
      stars.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.value) === value)));
      container.querySelector('[data-clear-rating]').disabled = !value;
      container.querySelectorAll('[data-rating-step]').forEach(button=>button.disabled=Number(button.dataset.ratingStep)<0?!value:value>=5);
    };
    const commit=next=>{draw(next);onChange(validRating(next)?next:null);};
    const starIcon=kind==='series'?'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>':icon('star');
    for (let i = 1; i <= 5; i++) {
      const star = document.createElement('div'); star.className = 'detail-star';
      star.innerHTML = `${starIcon}<span class="detail-star-fill">${starIcon}</span>`;
      for (const score of [i - .5, i]) {
        const button = document.createElement('button'); button.type = 'button'; button.className = 'detail-half'; button.dataset.value = score;
        button.setAttribute('aria-label', `${label}: ${number(score)} из 5`);
        button.addEventListener('click', () => commit(score));button.addEventListener('pointerenter',()=>paint(score));
        button.addEventListener('keydown',event=>{const steps={ArrowLeft:-.5,ArrowDown:-.5,ArrowRight:.5,ArrowUp:.5};if(event.key in steps||event.key==='Home'||event.key==='End'){event.preventDefault();commit(event.key==='Home'?null:event.key==='End'?5:Math.max(0,Math.min(5,(value||0)+steps[event.key])));}});star.append(button);
      }
      stars.append(star);
    }
    container.querySelector('[data-clear-rating]').onclick = () => { draw(null); onChange(null); };
    stars.onpointerleave=()=>paint(value);
    container.querySelectorAll('[data-rating-step]').forEach(button=>button.onclick=()=>commit(Math.max(0,Math.min(5,(value||0)+Number(button.dataset.ratingStep)))));
    draw(value);
    return draw;
  }
  const overall = document.querySelector('[data-overall-rating]');
  if (overall) ratingControl(overall, state.rating, value => { state.rating = value; if (save()) notify(value ? `Оценка сохранена: ${number(value)} из 5` : 'Оценка снята'); }, kind === 'series' ? 'Оценка всего сериала' : 'Оценка игры');

  if (kind === 'film') {
    // Film stars are native buttons managed by the shared film rating controller.
    // Existing lightboxes remain available to mouse, keyboard, and touch users.
    document.querySelectorAll('[onclick^="openLightbox"], [onclick^="openPostersGallery"], [onclick^="openStillsGallery"]').forEach(el => {
      if (el.tagName === 'BUTTON') return;
      el.tabIndex = 0; el.setAttribute('role', 'button'); el.setAttribute('aria-label', el.title || 'Открыть изображение');
      el.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); el.click(); } });
    });
  }

  if (kind === 'series') {
    const episodes = Array.isArray(data.episodes) ? data.episodes : [];
    if (!episodes.length) return;
    const seasons = [...new Set(episodes.map(episode => episode.season))].sort((a,b) => a-b);
    const columns = Math.max(...seasons.map(s => episodes.filter(e => e.season === s).length));
    state.episodes = state.episodes && typeof state.episodes === 'object' ? state.episodes : {};
    let season = episodes[0].season, selected = episodes[0], mode = data.ratingSource === 'IMDb' ? 'community' : 'site';
    let siteRatings = {}, syncError = '', drawEpisodeRating;
    const edited = new Set();
    const liveRatings = /^https?:$/.test(location.protocol);
    const map = document.querySelector('[data-episode-map]'), chart = document.querySelector('[data-episode-chart]'), list = document.querySelector('[data-episode-list]');
    map.style.setProperty('--episode-columns', columns);
    const ownScore = episode => validRating(state.episodes[episode.id]) ? state.episodes[episode.id] : null;
    const siteScore = episode => siteRatings[episode.id]?.average ?? null;
    const shownScore = episode => mode === 'site' ? siteScore(episode) : episode.rating?.average;
    const ratingSource = data.ratingSource || 'TVmaze';
    const episodeLabel = episode => episode.number == null ? 'Спецвыпуск' : `Эпизод ${episode.number}`;
    const tone=(score,personal=false)=>!Number.isFinite(score)||score<=0?'unrated':score*(personal?2:1)>=8?'good':score*(personal?2:1)>=6?'mixed':'low';
    const scoreOf=episode=>Number.isFinite(episode.rating?.average)&&episode.rating.average>0?episode.rating.average:null;
    const mean=values=>{const scores=values.filter(value=>Number.isFinite(value)&&value>0);return scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:null;};
    const dateText=value=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return '';return new Date(value+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'short',year:'numeric'}).replace(' г.','');};
    const withFocus = render => {
      const active = document.activeElement, context = active?.dataset.focusKey;
      render();
      if (context) document.querySelector(`[data-focus-key="${context}"]`)?.focus({preventScroll:true});
    };
    const choose = episode => { selected = episode; season = episode.season; withFocus(() => { render(); renderEditor(); }); };
    function render() {
      map.innerHTML = `<div class="episode-heat-row episode-map-axis" aria-hidden="true"><span>Эпизод</span>${Array.from({length:columns},(_,i)=>`<span>${String(i+1).padStart(2,'0')}</span>`).join('')}</div>`;
      for (const s of seasons) {
        const row = document.createElement('div'); row.className = 'episode-heat-row';
        const label = document.createElement('button'); label.className = 'season-map-label'; label.type = 'button'; label.textContent = `${s} сезон`; label.dataset.focusKey = `season-${s}`;
        label.setAttribute('aria-label', `Открыть сезон ${s}`); label.setAttribute('aria-pressed',String(season === s));
        if (s === 0) label.textContent = 'Спецвыпуски';
        label.onclick = () => choose(episodes.find(e => e.season === s)); row.append(label);
        episodes.filter(e => e.season === s).forEach(episode => {
          const score = shownScore(episode), button = document.createElement('button');
          button.type = 'button'; button.className = `episode-cell${score ? ' is-rated' : ''}${selected.id === episode.id ? ' is-selected' : ''}`;
          button.textContent = score ? number(score) : '—'; button.dataset.focusKey = `map-${episode.id}`;
          button.dataset.tone=tone(score,mode==='site');
          button.setAttribute('aria-label', `Сезон ${s}, ${episodeLabel(episode)}. ${episode.name}. ${mode === 'site' ? 'KinoDrop' : episode.ratingSource||ratingSource}: ${score ? number(score) + ' из ' + (mode === 'site' ? '5' : '10') : 'без оценки'}`);
          button.title = button.getAttribute('aria-label'); button.setAttribute('aria-pressed',String(selected.id === episode.id)); button.onclick = () => {choose(episode);document.querySelector('[data-episode-editor]').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth',block:'start'});}; row.append(button);
        });
        map.append(row);
      }
      const seasonEpisodes = episodes.filter(e => e.season === season);
      const siteAverage=mean(seasonEpisodes.map(siteScore)),externalAverage=mean(seasonEpisodes.map(scoreOf));
      document.querySelector('[data-season-title]').textContent = `${season === 0 ? 'Спецвыпуски' : season + ' сезон'} · ${seasonEpisodes.length} серий`;
      document.querySelector('[data-season-select]').value = season;
      const seasonAverage=document.querySelector('[data-season-average]');
      seasonAverage.title='Средняя оценка серий сезона';
      seasonAverage.innerHTML=`<span data-season-score="site">KinoDrop <b>${siteAverage?number(siteAverage):'—'}</b><small>/ 5</small></span><span data-season-score="community">${escape(ratingSource)} <b>${externalAverage?number(externalAverage):'—'}</b><small>/ 10</small></span>`;
      document.querySelector('.series-map').dataset.ratingMode=mode;
      document.querySelector('[data-map-caption]').textContent = mode === 'site' ? 'KinoDrop · из 5' : `${ratingSource} · из 10`;
      document.querySelectorAll('.series-map-legend [data-tone]').forEach(label=>label.textContent=(mode==='site'?{good:'4–5',mixed:'3–3,9',low:'0–2,9'}:{good:'8–10',mixed:'6–7,9',low:'0–5,9'})[label.dataset.tone]);
      const mapSummary=document.querySelector('[data-map-summary]');if(mapSummary)mapSummary.textContent=mode==='site'?(syncError?'KinoDrop · оценки временно недоступны':!liveRatings?'KinoDrop · откройте сайт через локальный сервер':episodes.some(siteScore)?'Оценки зрителей KinoDrop':`Оценки зрителей · ${episodes.length} серий · пока нет голосов`):`${ratingSource} · ${episodes.length} серий`;
      const guide=document.querySelector('[data-season-guide]');
      if(guide){guide.replaceChildren(...seasons.map(s=>{const group=episodes.filter(e=>e.season===s),scores=group.map(scoreOf).filter(Boolean),avg=scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:null,year=group.find(e=>e.airdate)?.airdate?.slice(0,4)||'';const button=document.createElement('button');button.type='button';button.dataset.guideSeason=s;button.setAttribute('aria-current',String(s===season));button.innerHTML=`<span><strong>${s?s+' сезон':'Спецвыпуски'}</strong><small>${year?year+' · ':''}${group.length} серий</small></span><b data-tone="${tone(avg)}">${avg?number(avg):'—'}</b>`;button.onclick=()=>{choose(group[0]);document.querySelector('#episodes').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});};return button;}));}
      chart?.replaceChildren(); list.replaceChildren();
      seasonEpisodes.forEach(episode => {
        const score=scoreOf(episode),site=siteScore(episode),personal=ownScore(episode),row=document.createElement('button');row.type='button';row.className='episode-list-row';row.dataset.focusKey=`list-${episode.id}`;
        row.setAttribute('aria-current',String(selected.id===episode.id));
        row.innerHTML=`<span class="episode-number">${episode.number==null?'СП':String(episode.number).padStart(2,'0')}</span><span class="episode-row-copy"><strong>${escape(episode.name)}</strong><small>${escape([dateText(episode.airdate),episode.runtime?episode.runtime+' мин':''].filter(Boolean).join(' · '))}</small>${personal?`<span class="episode-personal-score">Моя оценка · ${number(personal)} / 5</span>`:''}</span><span class="episode-row-scores"><span class="episode-row-rating episode-row-site" data-tone="${tone(site,true)}" aria-label="KinoDrop: ${site?number(site)+' из 5':'пока нет голосов'}"><strong>${site?number(site):'—'}</strong><small>KinoDrop</small></span><span class="episode-row-rating" data-tone="${tone(score)}" aria-label="${escape(episode.ratingSource||ratingSource)}: ${score?number(score)+' из 10':'без оценки'}"><strong>${score?number(score):'—'}</strong><small>${escape(episode.ratingSource||ratingSource)}</small></span></span>`;
        row.onclick=()=>choose(episode);
        list.append(row);
      });
    }
    function renderEditor() {
      const editor = document.querySelector('[data-episode-editor]');
      editor.querySelector('[data-episode-code]').textContent = `Сезон ${selected.season} / ${episodeLabel(selected)}`;
      editor.querySelector('h3').textContent = selected.name;
      const imageButton = editor.querySelector('[data-current-image]');
      const img = imageButton.querySelector('img');
      const context = window.KinoDetailData.episodeContext;
      const cover = typeof selected.image === 'string' ? selected.image : selected.image?.original;
      const exact = [...new Set([cover, selected.image?.medium, ...(selected.stills || [])].filter(Boolean))];
      const candidates = [...exact, ...(context?.url && !exact.includes(context.url) ? [context.url] : [])];
      let candidate = 0;
      const setImage = () => {
        const url = candidates[candidate];
        const contextLabel = candidate >= exact.length ? context.label : '';
        const label = contextLabel || `Кадр из эпизода «${selected.name}»`;
        imageButton.dataset.image = url;
        imageButton.dataset.imageLabel = label;
        imageButton.dataset.artContext = contextLabel;
        imageButton.setAttribute('aria-label', `Увеличить: ${label}`);
        img.alt = label;
        img.src = url.replace('/t/p/original/', '/t/p/w780/').replace(/\._V1_[^.]*\.(jpg|png)$/, '._V1_QL75_UX780_.$1');
      };
      img.hidden = true;
      imageButton.classList.toggle('is-unavailable', !candidates.length);
      imageButton.classList.toggle('is-loading', !!candidates.length);
      imageButton.dataset.artContext = '';
      imageButton.dataset.imageGroup = String(selected.id);
      imageButton.disabled = !candidates.length;
      img.onload = () => {
        img.hidden = false;
        imageButton.classList.remove('is-loading');
      };
      img.onerror = () => {
        if (++candidate < candidates.length) {
          setImage();
        } else {
          img.hidden = true;
          imageButton.disabled = true;
          imageButton.classList.remove('is-loading');
          imageButton.classList.add('is-unavailable');
        }
      };
      if (candidates.length) setImage();
      else img.removeAttribute('src');
      const summary = editor.querySelector('[data-episode-summary]');
      if (summary) summary.textContent = selected.summary || 'Описание ещё не добавлено в источник.';
      const summaryToggle=editor.querySelector('[data-episode-summary-toggle]');if(summaryToggle){summaryToggle.hidden=(selected.summary||'').length<350;summary.classList.remove('is-expanded');summaryToggle.textContent='Читать полностью';summaryToggle.setAttribute('aria-expanded','false');summaryToggle.onclick=()=>{const open=summaryToggle.getAttribute('aria-expanded')!=='true';summaryToggle.setAttribute('aria-expanded',String(open));summary.classList.toggle('is-expanded',open);summaryToggle.textContent=open?'Свернуть':'Читать полностью';};}
      const headerScore=editor.querySelector('[data-episode-header-rating]');if(headerScore){headerScore.dataset.tone=tone(scoreOf(selected));headerScore.textContent=scoreOf(selected)?number(scoreOf(selected)): '—';}
      const meta=editor.querySelector('[data-episode-meta]');if(meta)meta.textContent=[dateText(selected.airdate),selected.runtime?selected.runtime+' мин':''].filter(Boolean).join(' · ');
      const stills = editor.querySelector('[data-episode-stills]');
      if (stills) stills.replaceChildren(...[...new Set(selected.stills || [])].filter(url=>url!==imageButton?.dataset.image).map((url,index) => {
        const button=document.createElement('button'); button.type='button';button.dataset.image=url;button.dataset.swapFrame='';
        button.dataset.imageLabel=`${selected.name} · кадр ${index+1}`;button.dataset.imageGroup=String(selected.id);
        button.setAttribute('aria-label',`Показать кадр ${index+1}: ${selected.name}`);
        const image=document.createElement('img'); image.src=url.replace('/t/p/original/','/t/p/w300/'); image.alt='';image.loading='lazy';button.append(image);return button;
      }));
      const episodeId = selected.id;
      drawEpisodeRating=ratingControl(editor.querySelector('[data-episode-rating]'), ownScore(selected), value => {
        state.episodes[episodeId] = value;
        edited.add(String(episodeId));
        save(); withFocus(render); submitVote(episodeId,value);
      }, `Оценка: ${episodeLabel(selected)}`);
      editor.querySelector('[data-community-score]').textContent = selected.rating?.average ? number(selected.rating.average) : '—';
      const sourceLink = editor.querySelector('[data-episode-source]');
      const episodeURL = selected.rating_url || selected.url;
      if (episodeURL) sourceLink.href = episodeURL; else sourceLink.removeAttribute('href');
      sourceLink.textContent = selected.ratingSource || ratingSource;
      renderSiteScore();
    }
    function renderSiteScore() {
      const score=siteScore(selected),count=siteRatings[selected.id]?.count||0;
      document.querySelector('[data-site-score]').textContent=score?number(score):'—';
      const votes=new Intl.PluralRules('ru').select(count);
      document.querySelector('[data-site-votes]').textContent=syncError?'Нет соединения':!liveRatings?'Доступно на локальном сервере':count?`${count} ${{one:'голос',few:'голоса',many:'голосов',other:'голоса'}[votes]}`:'Пока нет голосов';
      const feedback=document.querySelector('[data-rating-sync]');
      feedback.textContent=syncError;feedback.hidden=!syncError;
    }
    async function requestRatings(options) {
      const path=`/api/series/ratings?series=${encodeURIComponent(id)}`;
      const response=await fetch(account?.apiURL(path) || path,{credentials:'same-origin',cache:'no-store',...options,
        headers:{Accept:'application/json',...options?.headers,...account?.authHeaders()},signal:AbortSignal.timeout(10000)});
      const result=await response.json();
      if(!response.ok||!result.episodes||typeof result.episodes!=='object')throw new Error(result.message||'Нет соединения');
      siteRatings=result.episodes;syncError='';
      return result;
    }
    async function refreshRatings() {
      if(!liveRatings)return;
      try {
        await requestRatings();
        let changed=false;
        for(const episode of episodes){const own=siteRatings[episode.id]?.own;if(validRating(own)&&!edited.has(String(episode.id))&&state.episodes[episode.id]!==own){state.episodes[episode.id]=own;changed=true;}}
        if(changed){save();drawEpisodeRating?.(ownScore(selected));}withFocus(render);renderSiteScore();
      } catch {syncError='Оценки KinoDrop временно недоступны. Ваша оценка сохранена на устройстве.';render();renderSiteScore();}
    }
    // Serialize edits so a slow response cannot overwrite a later vote.
    let voteQueue=Promise.resolve();
    function submitVote(episode,score) {
      if(!liveRatings){syncError='Оценка сохранена на устройстве. Для голоса KinoDrop откройте сайт через локальный сервер.';renderSiteScore();return;}
      voteQueue=voteQueue.then(async()=>{
        try {await requestRatings({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({series:id,episode,score})});render();renderSiteScore();notify(score?`Оценка KinoDrop сохранена: ${number(score)} из 5`:'Оценка KinoDrop снята');}
        catch {syncError='Голос KinoDrop не отправлен. Оценка сохранена на устройстве — нажмите на звезду ещё раз.';renderSiteScore();}
      });
    }
    document.querySelector('[data-season-select]').onchange = event => choose(episodes.find(e => e.season === Number(event.target.value)));
    document.addEventListener('kinodrop:choose-episode', event => {
      const episode=episodes.find(item=>String(item.id)===String(event.detail));
      if(episode)choose(episode);
    });
    document.querySelectorAll('[data-chart-mode]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.chartMode === mode));
      button.onclick = () => {
        mode = button.dataset.chartMode;
        document.querySelectorAll('[data-chart-mode]').forEach(b => b.setAttribute('aria-pressed',String(b === button)));
        withFocus(render);
      };
    });
    window.addEventListener('storage',event=>{if(event.key===key){const fresh=read(key,{});state.episodes=fresh.episodes||{};render();renderEditor();voteQueue=voteQueue.then(refreshRatings);}});
    render(); renderEditor();
    voteQueue=refreshRatings();
  }

  if (kind === 'game' && document.body.classList.contains('game-detail')) {
    window.KinoGameDetail = {state, save, notify, ratingControl, validRating, number};
    return;
  }
  if (kind === 'game') {
    state.session = state.session && typeof state.session === 'object' ? state.session : {};
    if (!state.session.status && state.watched) state.session.status = 'finished';
    const tabs = [...document.querySelectorAll('[data-console-tab]')];
    const panels = [...document.querySelectorAll('[data-console-panel]')];
    const activate = (tab, focus = false) => { tabs.forEach(t => {t.setAttribute('aria-selected',String(t === tab));t.tabIndex = t === tab ? 0 : -1;}); panels.forEach(panel => panel.hidden = panel.id !== tab.getAttribute('aria-controls')); if(focus)tab.focus(); };
    tabs.forEach((tab,index) => { tab.onclick = () => activate(tab); tab.onkeydown = event => { let target; if (event.key === 'ArrowRight') target = tabs[(index+1)%tabs.length]; if(event.key === 'ArrowLeft') target = tabs[(index+tabs.length-1)%tabs.length]; if(event.key === 'Home')target=tabs[0]; if(event.key === 'End')target=tabs.at(-1); if(target){event.preventDefault();activate(target,true);} }; });
    const statuses = {planned:'Не начинал',playing:'Играю',finished:'Пройдена',complete:'На 100%'};
    const updateSession = () => {
      const status = Object.hasOwn(statuses,state.session.status) ? state.session.status : 'planned';
      document.querySelectorAll('[data-game-status]').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.gameStatus === status)));
      const ring = document.querySelector('[data-game-ring]'); ring.dataset.status = status; ring.querySelector('span').innerHTML = status === 'complete' ? '100%' : icon(status === 'finished' ? 'check' : 'gamepad-2');
      document.querySelector('[data-game-progress-title]').textContent = statuses[status];
      const hours = Number(state.session.hours) || 0;
      document.querySelector('[data-game-progress-note]').textContent = hours ? `${hours.toLocaleString('ru-RU')} ч в игре · ${state.session.platform || 'PC'}` : 'Запишите время и сохраните свой путь';
    };
    document.querySelectorAll('[data-game-status]').forEach(button => button.onclick = () => { state.session.status = button.dataset.gameStatus; state.watched = ['finished','complete'].includes(state.session.status); document.querySelector('[data-state=watched]').setAttribute('aria-pressed',String(state.watched)); updateSession(); if(save())notify(`Статус сохранён: ${statuses[state.session.status]}`); });
    document.querySelector('[data-state=watched]').addEventListener('click',()=>{state.session.status=state.watched?'finished':'playing';updateSession();save();});
    const form = document.querySelector('[data-game-session]');
    form.querySelector('[name=hours]').value = state.session.hours ?? '';
    form.querySelector('[name=platform]').value = state.session.platform || 'PC';
    form.onsubmit = event => {event.preventDefault();const hours=form.querySelector('[name=hours]').value;state.session.hours=hours===''?null:Number(hours);state.session.platform=form.querySelector('[name=platform]').value;updateSession();if(save())notify('Прохождение сохранено');};
    state.dna = state.dna && typeof state.dna === 'object' ? state.dna : {};
    document.querySelectorAll('[data-dna]').forEach(input => { const name=input.dataset.dna; const output=document.querySelector(`[data-dna-output=${name}]`); input.value=validRating(state.dna[name])?state.dna[name]:3; output.textContent=validRating(state.dna[name])?`${number(state.dna[name])} / 5`:'Без оценки'; input.oninput=()=>output.textContent=`${number(Number(input.value))} / 5`; input.onchange=()=>{state.dna[name]=Number(input.value);if(save())notify('Профиль впечатлений сохранён');}; });
    document.querySelector('[data-clear-dna]').onclick = () => { state.dna = {}; document.querySelectorAll('[data-dna]').forEach(input => {input.value = 3;document.querySelector(`[data-dna-output=${input.dataset.dna}]`).textContent = 'Без оценки';}); if(save())notify('Оценки профиля сняты'); };
    const moments=document.querySelector('[data-game-moment]'); moments.querySelector('textarea').value=typeof state.moment==='string'?state.moment:'';
    moments.onsubmit=event=>{event.preventDefault();state.moment=moments.querySelector('textarea').value.trim();if(save())notify(state.moment?'Момент сохранён':'Момент очищен');};
    updateSession();
  }
})();
