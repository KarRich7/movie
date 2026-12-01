/* Game library, detail ratings and the same inline trailer interaction as films. */
(() => {
  'use strict';
  if (!document.body.classList.contains('game-detail')) return;
  const api = window.KinoGameDetail;
  if (!api) return;
  const {state,save,notify,ratingControl,validRating,number} = api;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const jump = element => element.scrollIntoView({behavior:motion.matches?'instant':'smooth',block:'start'});

  // The film page expands its header in place, hides navigation, and pauses on collapse.
  const trailer = document.querySelector('.game-trailer');
  const video = trailer.querySelector('video');
  const openTrailer = trailer.querySelector('#open-trailer-btn');
  const closeTrailer = trailer.querySelector('#collapse-trailer-btn');
  const sound = trailer.querySelector('#trailer-sound-btn');
  const feedback = trailer.querySelector('[data-trailer-status]');
  let changed = 0;
  let hasPlayed = false;
  let touchStart;
  const expanded = () => trailer.classList.contains('expanded');
  const audioUI = () => {
    sound.setAttribute('aria-pressed',String(!video.muted));
    sound.setAttribute('aria-label',video.muted?'Включить звук':'Выключить звук');
    sound.querySelector('[data-sound-muted]').hidden = !video.muted;
    sound.querySelector('[data-sound-on]').hidden = video.muted;
  };
  const play = async userClick => {
    if (!hasPlayed) { video.currentTime = 0; hasPlayed = true; }
    video.muted = !userClick;
    try { await video.play(); }
    catch {
      if (!expanded()) return;
      video.muted = true;
      try { await video.play(); }
      catch { if(expanded()) feedback.textContent = 'Нажмите на видео, чтобы запустить трейлер.'; }
    }
    if (!expanded()) { video.pause(); video.muted = true; }
    audioUI();
  };
  const toggleTrailer = (next,userClick=false) => {
    if (!video.getAttribute('src') || next === expanded()) return;
    changed = performance.now();
    trailer.classList.toggle('expanded',next);
    document.body.classList.toggle('trailer-is-expanded',next);
    const header = document.querySelector('.site-header');
    if (header) {
      header.inert = next;
      header.classList.toggle('trailer-hidden',next);
      if (next) {
        header.querySelectorAll('.kd-popover').forEach(popover => popover.hidden=true);
        header.querySelectorAll('[aria-expanded="true"]').forEach(button => button.setAttribute('aria-expanded','false'));
      }
    }
    openTrailer.setAttribute('aria-expanded',String(next));
    openTrailer.tabIndex = next ? -1 : 0;
    closeTrailer.hidden = sound.hidden = !next;
    if (next) {
      feedback.textContent = video.readyState < 3 ? 'Загрузка трейлера…' : '';
      window.scrollTo({top:0,behavior:motion.matches?'instant':'smooth'});
      play(userClick);
      if(userClick) closeTrailer.focus({preventScroll:true});
    } else {
      video.pause(); video.muted = true; feedback.textContent = '';
      if(userClick) openTrailer.focus({preventScroll:true});
    }
    audioUI();
  };
  openTrailer.addEventListener('click',event=>{event.stopPropagation();toggleTrailer(true,true);});
  trailer.querySelector('.game-hero-copy').addEventListener('click',()=>toggleTrailer(true,true));
  closeTrailer.addEventListener('click',()=>toggleTrailer(false,true));
  sound.addEventListener('click',()=>{video.muted=!video.muted;audioUI();});
  video.addEventListener('volumechange',audioUI);
  video.addEventListener('canplay',()=>{if(expanded())feedback.textContent='';});
  video.addEventListener('error',()=>{if(expanded())feedback.textContent='Не удалось загрузить трейлер. Попробуйте открыть его ещё раз.';});
  video.addEventListener('click',()=>{if(expanded()){if(video.paused)play(true);else if(video.muted){video.muted=false;audioUI();}else video.pause();}});
  addEventListener('wheel',event=>{
    if(performance.now()-changed<750||event.ctrlKey||document.querySelector('dialog[open]'))return;
    if(expanded()&&event.deltaY>15)toggleTrailer(false);
    else if(!expanded()&&event.deltaY<-8&&(scrollY<=60||trailer.contains(event.target))){if(event.cancelable&&scrollY<=10)event.preventDefault();toggleTrailer(true);}
  },{passive:false});
  trailer.addEventListener('touchstart',event=>{touchStart=event.touches[0]?.clientY;},{passive:true});
  trailer.addEventListener('touchend',event=>{if(performance.now()-changed>750&&scrollY<=24&&event.changedTouches[0]?.clientY-touchStart>45)toggleTrailer(true);},{passive:true});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&expanded()&&!document.querySelector('dialog[open]'))toggleTrailer(false,true);});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)video.pause();});

  const statuses = {planned:'Не начинал',playing:'Играю',finished:'Пройдена',complete:'На 100%'};
  state.session = state.session && typeof state.session === 'object' && !Array.isArray(state.session) ? state.session : {};
  state.dna = state.dna && typeof state.dna === 'object' && !Array.isArray(state.dna) ? state.dna : {};
  if (!state.session.status && state.watched) state.session.status = 'finished';
  const statusOf = () => Object.hasOwn(statuses,state.session.status) ? state.session.status : 'planned';
  const renderLibrary = () => {
    const status = statusOf();
    document.querySelector('[data-session-title]').textContent = statuses[status];
    document.querySelector('[data-session-icon]').innerHTML = window.KinoDetailData.icons[['finished','complete'].includes(status)?'check':'gamepad-2'];
    document.querySelector('[data-session-hours]').innerHTML = `${Number.isFinite(state.session.hours)?number(state.session.hours):'—'}<small> ч</small>`;
    document.querySelector('[data-session-platform]').textContent = state.session.platform || 'PC';
    document.querySelector('[data-state="watched"]').setAttribute('aria-pressed',String(state.watched===true));
  };
  const sessionDialog = document.querySelector('.game-session-dialog');
  const sessionForm = sessionDialog.querySelector('form');
  let sessionOpener;
  let draftStatus;
  const draftUI = () => sessionDialog.querySelectorAll('[data-game-status]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.gameStatus===draftStatus)));
  document.querySelectorAll('[data-open-session]').forEach(button=>button.addEventListener('click',()=>{
    sessionOpener = button; draftStatus = statusOf(); draftUI();
    sessionForm.elements.hours.value = Number.isFinite(state.session.hours)?state.session.hours:'';
    sessionForm.elements.platform.value = state.session.platform || 'PC';
    if(!sessionForm.elements.platform.value)sessionForm.elements.platform.selectedIndex=0;
    sessionDialog.showModal();
  }));
  sessionDialog.querySelectorAll('[data-game-status]').forEach(button=>button.addEventListener('click',()=>{draftStatus=button.dataset.gameStatus;draftUI();}));
  sessionDialog.querySelectorAll('[data-close-session]').forEach(button=>button.addEventListener('click',()=>sessionDialog.close()));
  sessionDialog.addEventListener('close',()=>sessionOpener?.focus({preventScroll:true}));
  sessionForm.addEventListener('submit',event=>{
    event.preventDefault();
    state.session = {...state.session,status:draftStatus,platform:sessionForm.elements.platform.value,hours:sessionForm.elements.hours.value===''?null:Number(sessionForm.elements.hours.value)};
    state.watched = ['finished','complete'].includes(draftStatus);
    if(save()){renderLibrary();sessionDialog.close();notify('Прохождение сохранено');}
  });
  document.querySelector('[data-state="watched"]').addEventListener('click',()=>{state.session.status=state.watched?'finished':'playing';renderLibrary();save();});
  document.querySelector('.game-library-note').addEventListener('click',event=>{event.preventDefault();jump(document.querySelector('#game-diary'));document.querySelector('#detail-note').focus({preventScroll:true});});
  renderLibrary();

  const countAspects = () => document.querySelector('[data-aspect-count]').textContent = `Оценено ${Object.values(state.dna).filter(validRating).length} из 4`;
  document.querySelectorAll('[data-game-aspect]').forEach(container=>{
    const name = container.dataset.gameAspect;
    container.dataset.rated = String(validRating(state.dna[name]));
    ratingControl(container,state.dna[name],value=>{state.dna[name]=value;container.dataset.rated=String(validRating(value));countAspects();if(save())notify(value?'Оценка сохранена':'Оценка снята');},container.querySelector('h3').textContent,'Без оценки');
  });
  countAspects();
  const memory = document.querySelector('[data-game-moment]');
  memory.querySelector('textarea').value = typeof state.moment==='string'?state.moment:'';
  memory.addEventListener('submit',event=>{event.preventDefault();state.moment=memory.querySelector('textarea').value.trim();if(save())notify(state.moment?'Момент сохранён':'Момент очищен');});
  const related = [...document.querySelectorAll('[data-game-topics]')];
  const resetRelated = document.querySelector('[data-related-reset]');
  const filter = tag => {
    let count=0;
    related.forEach(card=>{card.hidden=!!tag&&!JSON.parse(card.dataset.gameTopics).includes(tag);if(!card.hidden)count++;});
    document.querySelector('[data-related-caption]').textContent=tag?'Жанр: '+tag:'Ещё игры для вашей библиотеки';
    document.querySelector('[data-related-empty]').hidden=count>0;
    resetRelated.hidden=!tag;
    document.querySelectorAll('[data-game-tag]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.gameTag===tag)));
  };
  document.querySelectorAll('[data-game-tag]').forEach(button=>button.addEventListener('click',()=>{filter(button.dataset.gameTag);jump(document.querySelector('#game-related'));}));
  resetRelated.addEventListener('click',()=>filter(null));

  const dialog = document.querySelector('.game-lightbox');
  const triggers = [...document.querySelectorAll('[data-game-image]')];
  const gallery = triggers.filter(button => button.hasAttribute('data-game-gallery'));
  let selected = null;
  let opener = null;
  const showImage = button => {
    selected = button;
    const image = dialog.querySelector('img');
    image.src = button.dataset.gameImage;
    image.alt = button.dataset.imageCaption;
    dialog.querySelector('figcaption').textContent = button.dataset.imageCaption;
    dialog.querySelectorAll('[data-game-lightbox-prev],[data-game-lightbox-next]').forEach(control => control.hidden = !gallery.includes(button) || gallery.length < 2);
  };
  const move = direction => {
    const index = gallery.indexOf(selected);
    if (index >= 0 && gallery.length > 1) showImage(gallery[(index + direction + gallery.length) % gallery.length]);
  };
  triggers.forEach(button => button.addEventListener('click', () => {
    opener = button;
    showImage(button);
    dialog.showModal();
  }));
  dialog.querySelector('[data-game-lightbox-close]').addEventListener('click', () => dialog.close());
  dialog.querySelector('[data-game-lightbox-prev]').addEventListener('click', () => move(-1));
  dialog.querySelector('[data-game-lightbox-next]').addEventListener('click', () => move(1));
  dialog.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      move(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => opener?.focus());
})();
