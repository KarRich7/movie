(() => {
  'use strict';
  if (!document.body.classList.contains('series-compact')) return;
  const base = new URL('.',document.currentScript.src);
  const escape = value => String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const safe = value => {if(typeof value!=='string'||!value.trim())return '';try{const url=new URL(value,base);return /^https?:$/.test(url.protocol)||url.protocol===base.protocol&&url.origin===base.origin?url.href:'';}catch{return '';}};
  const read = (key,fallback) => {try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
  const notify = message => {const status=document.querySelector('[data-detail-status]');if(status)status.textContent=message;};
  const trailer=document.querySelector('.series-trailer'),video=trailer?.querySelector('video');
  if(video?.getAttribute('src')){
    const open=trailer.querySelector('#open-trailer-btn'),close=trailer.querySelector('#collapse-trailer-btn'),sound=trailer.querySelector('#trailer-sound-btn');
    const reduced=matchMedia('(prefers-reduced-motion:reduce)');let changed=0,previousY=scrollY,touchY;
    const audioUI=()=>{sound.setAttribute('aria-pressed',String(!video.muted));sound.setAttribute('aria-label',video.muted?'Включить звук':'Выключить звук');sound.querySelector('[data-sound-muted]').hidden=!video.muted;sound.querySelector('[data-sound-on]').hidden=video.muted;};
    const toggle=(expanded,clicked=false)=>{
      changed=performance.now();trailer.classList.toggle('expanded',expanded);document.body.classList.toggle('trailer-is-expanded',expanded);
      const header=document.querySelector('.site-header');
      if(header){header.classList.toggle('trailer-hidden',expanded);header.inert=expanded;}
      open.setAttribute('aria-expanded',String(expanded));open.tabIndex=expanded?-1:0;close.hidden=!expanded;sound.hidden=!expanded;video.controls=false;video.removeAttribute('controls');
      if(expanded){scrollTo({top:0,behavior:reduced.matches?'instant':'smooth'});video.muted=!clicked;video.play().catch(()=>{video.muted=true;audioUI();video.play().catch(()=>{trailer.querySelector('[data-trailer-status]').textContent='Нажмите на видео, чтобы запустить трейлер';});});if(clicked)close.focus({preventScroll:true});}
      else{video.pause();video.muted=true;trailer.querySelector('[data-trailer-status]').textContent='';if(clicked)open.focus({preventScroll:true});}
      audioUI();
    };
    open.addEventListener('click',()=>toggle(true,true));close.addEventListener('click',()=>toggle(false,true));
    sound.addEventListener('click',()=>{video.muted=!video.muted;audioUI();});video.addEventListener('volumechange',audioUI);
    video.addEventListener('click',()=>{if(trailer.classList.contains('expanded')){if(video.paused)video.play().catch(()=>{});else video.muted=!video.muted;audioUI();}});
    addEventListener('wheel',event=>{
      if(performance.now()-changed<650||document.querySelector('dialog[open]')||event.ctrlKey)return;
      if(trailer.classList.contains('expanded')){if(event.deltaY>15)toggle(false);}
      else if(event.deltaY<-8&&scrollY<=60){if(event.cancelable)event.preventDefault();toggle(true);}
    },{passive:false});
    addEventListener('scroll',()=>{const y=scrollY;if(performance.now()-changed>650){if(y<previousY&&y<=24&&!trailer.classList.contains('expanded'))toggle(true);else if(y>120&&trailer.classList.contains('expanded'))toggle(false);}previousY=y;},{passive:true});
    trailer.addEventListener('touchstart',event=>{touchY=event.touches[0]?.clientY;},{passive:true});
    trailer.addEventListener('touchend',event=>{const end=event.changedTouches[0]?.clientY;if(performance.now()-changed>650&&scrollY<=24&&end-touchY>45&&!trailer.classList.contains('expanded'))toggle(true);},{passive:true});
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&trailer.classList.contains('expanded')&&!document.querySelector('dialog[open]'))toggle(false,true);});
    video.addEventListener('error',()=>{trailer.querySelector('[data-trailer-status]').textContent='Не удалось воспроизвести трейлер';});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)video.pause();});
  }
  const dialog=document.querySelector('.series-lightbox');
  let images=[],current=0,returnFocus;
  const showImage=()=>{
    const image=images[current];if(!image)return;
    dialog.querySelector('figure img').src=image.url;dialog.querySelector('figure img').alt=image.label;
    dialog.querySelector('figcaption').textContent=image.label+(images.length>1?` · ${current+1} / ${images.length}`:'');
    dialog.querySelector('[data-lightbox-prev]').hidden=images.length<2;dialog.querySelector('[data-lightbox-next]').hidden=images.length<2;
  };
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-image]');
    if(!trigger||!safe(trigger.dataset.image))return;
    if(trigger.hasAttribute('data-swap-frame')){
      const scope=trigger.closest('.series-best-card,[data-episode-editor]'),primary=scope?.querySelector('.series-best-art [data-image],[data-current-image]');
      if(!primary)return;
      const old={url:primary.dataset.image,label:primary.dataset.imageLabel};
      primary.dataset.image=trigger.dataset.image;primary.dataset.imageLabel=trigger.dataset.imageLabel;
      trigger.dataset.image=old.url;trigger.dataset.imageLabel=old.label;
      for(const button of [primary,trigger]){const img=button.querySelector('img');img.src=safe(button.dataset.image).replace('/t/p/original/','/t/p/w780/').replace(/\._V1_[^.]*\.(jpg|png)$/, '._V1_QL75_UX780_.$1');img.alt=button.dataset.imageLabel;button.setAttribute('aria-label',`${button===primary?'Увеличить':'Показать'}: ${button.dataset.imageLabel}`);}
      return;
    }
    const group=trigger.dataset.imageGroup;
    const buttons=group?[...document.querySelectorAll('[data-image]')].filter(button=>button.dataset.imageGroup===group):[trigger];
    images=[...new Map(buttons.filter(button=>safe(button.dataset.image)).map(button=>[button.dataset.image,{url:safe(button.dataset.image),label:button.dataset.imageLabel||'Кадр'}])).values()];
    current=Math.max(0,images.findIndex(image=>image.url===safe(trigger.dataset.image)));returnFocus=trigger;
    showImage();dialog.showModal();dialog.querySelector('[data-lightbox-close]').focus();
  });
  const move=direction=>{current=(current+direction+images.length)%images.length;showImage();};
  dialog.querySelector('[data-lightbox-close]').onclick=()=>dialog.close();
  dialog.querySelector('[data-lightbox-prev]').onclick=()=>move(-1);
  dialog.querySelector('[data-lightbox-next]').onclick=()=>move(1);
  dialog.addEventListener('keydown',event=>{if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();move(event.key==='ArrowLeft'?-1:1);}});
  dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
  dialog.addEventListener('close',()=>returnFocus?.focus({preventScroll:true}));
  document.querySelectorAll('[data-open-episode]').forEach(button=>button.onclick=()=>{
    document.dispatchEvent(new CustomEvent('kinodrop:choose-episode',{detail:button.dataset.openEpisode}));
    document.querySelector('#episodes').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
    document.querySelector('[data-episode-editor] h3').setAttribute('tabindex','-1');
    document.querySelector('[data-episode-editor] h3').focus({preventScroll:true});
  });
  const relatedCards=[...document.querySelectorAll('#series-atmosphere [data-series-topics]')],resetRelated=document.querySelector('[data-related-reset]');
  const relatedTopics=card=>{try{return JSON.parse(card.dataset.seriesTopics);}catch{return [];}};
  const filterRelated=tag=>{let shown=0;relatedCards.forEach(card=>{const match=!tag||relatedTopics(card).includes(tag);card.hidden=!match||shown>=4;if(!card.hidden)shown++;});document.querySelector('[data-related-empty]').hidden=shown>0;resetRelated.hidden=!tag;document.querySelector('[data-related-caption]').textContent=tag?'Тема: '+tag:'';document.querySelectorAll('[data-series-tag]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.seriesTag===tag)));};
  document.querySelectorAll('[data-series-tag]').forEach(button=>button.addEventListener('click',()=>{filterRelated(button.dataset.seriesTag);document.querySelector('#series-atmosphere').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});}));
  resetRelated?.addEventListener('click',()=>filterRelated(null));
  const popover=document.querySelector('#film-person-popover');
  const people=window.KinoDropFilmData?.people||{},catalog=window.KinoDropCatalog;
  let anchor,closeTimer;
  let followed=read('kinodrop-person-follows:v1',{});
  if(!followed||typeof followed!=='object'||Array.isArray(followed))followed={};
  const hide=()=>{clearTimeout(closeTimer);popover.hidden=true;anchor?.setAttribute('aria-expanded','false');};
  const position=()=>{if(!anchor||popover.hidden)return;const a=anchor.getBoundingClientRect(),r=popover.getBoundingClientRect();popover.style.left=Math.max(12,Math.min(innerWidth-r.width-12,a.left))+'px';popover.style.top=(a.bottom+r.height+12<innerHeight?a.bottom+8:Math.max(12,a.top-r.height-8))+'px';};
  const schedule=()=>{clearTimeout(closeTimer);closeTimer=setTimeout(()=>{if(!popover.matches(':hover')&&!popover.contains(document.activeElement)&&document.activeElement!==anchor)hide();},180);};
  const show=target=>{
    clearTimeout(closeTimer);if(anchor!==target)anchor?.setAttribute('aria-expanded','false');anchor=target;
    const id=target.dataset.person,local=people[id]||{},known=catalog?.people[id]||{};
    const person={...known,...local};if(!person.name)return;
    const works=[...new Map([...(known.films||[]),...(local.films||[])].map(work=>[work.id,work])).values()];
    const workLinks=works.filter(work=>safe(work.href)).map(work=>`<a href="${escape(safe(work.href))}">${escape(work.title)}</a>`).join(', ');
    popover.setAttribute('aria-label',person.name);
    popover.innerHTML=`${person.image?`<img class="film-person-portrait" src="${escape(safe(person.image))}" alt="${escape(person.name)}" width="108" height="176">`:''}<div class="film-person-copy"><h3>${escape(person.name)}</h3><p class="film-person-role">${escape(person.role||'Актёр')}</p><button class="film-person-follow" type="button" data-follow-person="${escape(id)}" aria-pressed="${followed[id]===true}">${followed[id]?'Подписаны':'Подписаться'}</button>${workLinks?`<p class="film-person-works"><strong>В медиатеке:</strong> <span class="film-person-films">${workLinks}</span></p>`:''}${safe(person.url)?`<a class="film-person-page" href="${escape(safe(person.url))}" target="_blank" rel="noopener noreferrer">Страница актёра ↗</a>`:''}</div>`;
    popover.hidden=false;target.setAttribute('aria-expanded','true');position();
  };
  document.querySelectorAll('[data-person]').forEach(target=>{
    target.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch')show(target);});target.addEventListener('pointerleave',schedule);
    target.addEventListener('focus',()=>show(target));target.addEventListener('blur',schedule);
    target.addEventListener('click',event=>{event.preventDefault();show(target);});
    target.addEventListener('keydown',event=>{if(event.key==='ArrowDown'){event.preventDefault();show(target);popover.querySelector('button,a')?.focus();}});
  });
  popover.addEventListener('pointerenter',()=>clearTimeout(closeTimer));popover.addEventListener('pointerleave',schedule);popover.addEventListener('focusout',schedule);
  popover.addEventListener('click',event=>{const button=event.target.closest('[data-follow-person]');if(!button)return;const id=button.dataset.followPerson,next=!followed[id];try{localStorage.setItem('kinodrop-person-follows:v1',JSON.stringify({...followed,[id]:next}));followed[id]=next;button.setAttribute('aria-pressed',String(next));button.textContent=next?'Подписаны':'Подписаться';}catch{notify('Не удалось сохранить подписку. Проверьте настройки браузера.');}});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!popover.hidden){event.preventDefault();const target=anchor;hide();target?.focus({preventScroll:true});hide();}});
  document.addEventListener('pointerdown',event=>{if(!popover.contains(event.target)&&!event.target.closest('[data-person]'))hide();});
  addEventListener('resize',position);addEventListener('scroll',()=>{if(popover.contains(document.activeElement)||document.activeElement===anchor||anchor?.matches(':hover')||popover.matches(':hover'))position();else hide();},{passive:true});
  const history=()=>{
    const stored=read('kinodrop-view-history:v1',[]),id=`series:${document.body.dataset.mediaId}`;
    const entries=(Array.isArray(stored)?stored:[]).filter(item=>item&&item.id!==id&&typeof item.title==='string'&&safe(item.href)&&safe(item.poster)).slice(0,8);
    document.querySelector('[data-series-history]').innerHTML=entries.map(item=>`<a class="film-history-card" href="${escape(safe(item.href))}"><div class="film-history-art"><img src="${escape(safe(item.poster))}" alt="${escape(item.title)}" width="160" height="240" loading="lazy"><span>${item.kind==='series'?'Сериал':item.kind==='film'?'Фильм':'Игра'}</span></div><h3>${escape(item.title)}</h3><p>${escape(item.year||'')}</p></a>`).join('');
  };
  addEventListener('storage',history);addEventListener('kinodrop:history',history);history();
})();
