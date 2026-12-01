(() => {
  'use strict';
  const base = new URL('.', document.currentScript.src);
  const href = path => new URL(path, base).href;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const icons = {
    home:'<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/>',
    film:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    series:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="m8 3 4 4 4-4"/>',
    award:'<path d="M8 3h8v6a4 4 0 0 1-8 0zM8 5H4v3a4 4 0 0 0 4 4M16 5h4v3a4 4 0 0 1-4 4M12 13v5M8 21h8M9 18h6v3"/>',
    star:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3l-5.5 2.9 1-6.2L3 9.6l6.2-.9Z"/>',
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    close:'<path d="m5 5 14 14M19 5 5 19"/>',
    arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',
    back:'<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    chevron:'<path d="m9 5 7 7-7 7"/>'
  };
  const svg = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;
  const logo = () => `<a class="kd-logo" href="${href('index.html')}" aria-label="KinoDrop — на главную"><span class="kd-logo-mark" aria-hidden="true"><i></i><i></i><i></i></span><span>KinoDrop</span></a>`;
  const routes = [
    ['home','Главная','index.html'],['film','Фильмы','movies.html'],['series','Сериалы','series.html'],
    ['award','Коллекция наград','award-collections.html']
  ];
  const active = path => (new URL(path, base).pathname === location.pathname || path === 'index.html' && new URL('.', base).pathname === location.pathname) && !path.includes('#');
  const current = path => active(path) ? ' aria-current="page"' : '';
  function rememberMediaPage() {
    const film = decodeURIComponent(location.pathname).match(/film_(\d+)\.html$/);
    const kind = document.body.dataset.detail || (film ? 'film' : '');
    if (!['film','series'].includes(kind)) return;
    const title = document.querySelector('#media-title') || document.querySelector('main h1');
    const poster = document.querySelector('.detail-poster img') || document.querySelector('[data-purpose="movie-primary-details"] img');
    if (!title || !poster) return;
    const id = `${kind}:${document.body.dataset.mediaId || film?.[1] || location.pathname}`;
    const mediaYear = [...document.querySelectorAll('.detail-meta>span')].map(span => span.textContent.trim()).find(value => /^(?:19|20)\d{2}$/.test(value)) || '';
    const entry = {id,kind,title:title.textContent.trim(),poster:poster.src,href:location.pathname,year:mediaYear,viewedAt:Date.now()};
    try {
      const stored = JSON.parse(localStorage.getItem('kinodrop-view-history:v1'));
      const previous = Array.isArray(stored) ? stored.filter(item => item && item.id !== id && typeof item.title === 'string' && typeof item.href === 'string') : [];
      localStorage.setItem('kinodrop-view-history:v1',JSON.stringify([entry,...previous].slice(0,20)));
      window.dispatchEvent(new Event('kinodrop:history'));
    } catch { /* Browsing works normally when local storage is unavailable. */ }
  }
  const categoryMenu = suffix => `<div class="kd-category-wrap"><button type="button" class="kd-category-button" data-kd-categories aria-expanded="false" aria-controls="kd-categories-${suffix}">Категории</button><div class="kd-popover" id="kd-categories-${suffix}" hidden>${routes.filter(([id]) => id === 'film' || id === 'series').map(([id,label,path])=>`<a href="${href(path)}"${current(path)}>${svg(id)}<span>${label}</span></a>`).join('')}</div></div>`;
  const nav = suffix => `<a class="kd-nav-link" href="${href('index.html')}"${current('index.html')}>Главная</a>${categoryMenu(suffix)}`;
  function init() {
    const original = document.querySelector('header.site-header');
    if (!original || original.hasAttribute('data-kd-header')) return;
    const account = window.KinoDropAccount;
    const catalogInput = document.body.dataset.catalog ? original.querySelector('input[data-search]') : null;
    const header = document.createElement('header'); header.className='site-header kd-header';header.id='site-header';header.dataset.kdHeader='1';
    header.innerHTML=`<div class="kd-header-main"><div class="kd-toolbar-left"><button class="kd-icon-button" id="kd-menu-button" type="button" aria-label="Открыть меню" aria-expanded="false" aria-controls="kd-navigation"><span class="kd-hamburger" aria-hidden="true"><i></i><i></i><i></i></span></button><nav class="kd-primary-nav" aria-label="Основная навигация">${nav('desktop')}</nav></div>${logo()}<div class="kd-toolbar-right"><div class="kd-search"><div class="kd-search-field"><input class="kd-search-input" id="kd-search-input" type="search" placeholder="Поиск по архиву" aria-label="Поиск по архиву" autocomplete="off" spellcheck="false"><button class="kd-icon-button kd-search-clear" type="button" aria-label="Очистить поиск" hidden>${svg('close')}</button><button class="kd-icon-button kd-search-toggle" type="button" aria-label="Открыть поиск">${svg('search')}</button></div><div class="kd-popover kd-search-results" id="kd-search-results" role="listbox" aria-label="Результаты поиска" hidden></div></div><button class="kd-signin" id="kd-signin" type="button" hidden>Войти</button><div class="kd-profile-wrap"><button class="kd-profile-button" id="kd-profile-button" type="button" aria-label="Мой профиль — открыть меню" aria-expanded="false" aria-controls="kd-profile-menu"><span class="kd-profile-copy"><b>Мой профиль</b></span><span class="kd-avatar" aria-hidden="true">К</span>${svg('chevron')}</button><div class="kd-popover kd-profile-menu" id="kd-profile-menu" hidden><a href="${href('profile.html')}">Сохранённое и подборки</a><button type="button" id="kd-signout">Выйти</button></div></div></div></div><nav class="kd-mobile-nav" aria-label="Основная навигация на телефоне">${nav('mobile')}</nav>`;
    if(document.body.dataset.detail==='film'){
      header.querySelector('.kd-toolbar-left').insertAdjacentHTML('afterbegin',`<a class="kd-back-button" href="${href('movies.html')}" aria-label="Назад">${svg('back')}</a>`);
      header.querySelector('.kd-back-button').addEventListener('click',event=>{
        if(document.referrer && history.length>1 && new URL(document.referrer).origin===location.origin){event.preventDefault();history.back();}
      });
    }
    if(catalogInput){
      const replacement=header.querySelector('#kd-search-input');
      catalogInput.className='kd-search-input';catalogInput.id='kd-search-input';catalogInput.autocomplete='off';catalogInput.spellcheck=false;
      replacement.replaceWith(catalogInput); // Preserve the existing catalog filter listener and its state.
    }
    original.replaceWith(header);document.documentElement.classList.add('kd-shared-ui');
    rememberMediaPage();
    const dialog=document.createElement('dialog');dialog.className='kd-drawer';dialog.id='kd-navigation';dialog.setAttribute('aria-labelledby','kd-drawer-title');
    const drawerLink = r => `<a class="kd-drawer-link" href="${href(r[2])}"${current(r[2])}>${svg(r[0])}<span>${r[1]}</span></a>`;
    dialog.innerHTML=`<div class="kd-drawer-layout"><div class="kd-drawer-top"><button class="kd-icon-button kd-drawer-close" id="kd-menu-close" type="button" aria-label="Закрыть меню" autofocus>${svg('close')}</button>${logo()}<h2 class="kd-visually-hidden" id="kd-drawer-title">Меню KinoDrop</h2></div><div class="kd-drawer-scroll"><p class="kd-drawer-heading">Разделы</p><nav class="kd-drawer-nav" aria-label="Разделы сайта">${routes.map(drawerLink).join('')}<button class="kd-drawer-link" type="button" id="kd-drawer-search">${svg('search')}<span>Поиск по архиву</span></button></nav></div></div>`;
    document.body.append(dialog);
    const animate=window.anime?.animate, running=new Set();
    const play=(target,params)=>{
      if(motion.matches||!animate){params.onComplete?.();return null;}
      const complete=params.onComplete;let animation;
      animation=animate(target,{...params,onComplete:()=>{running.delete(animation);complete?.();}});running.add(animation);return animation;
    };
    const categories=[...header.querySelectorAll('[data-kd-categories]')];
    const search=header.querySelector('.kd-search'), input=header.querySelector('#kd-search-input'), searchResults=header.querySelector('#kd-search-results'), searchButton=header.querySelector('.kd-search-toggle'), clearButton=header.querySelector('.kd-search-clear');
    const profile=header.querySelector('#kd-profile-button'), profileMenu=header.querySelector('#kd-profile-menu'), profileWrap=header.querySelector('.kd-profile-wrap'), signin=header.querySelector('#kd-signin');
    const menuButton=header.querySelector('#kd-menu-button');
    let selected=-1, closing=false, drawerMotion;
    const closeCategories=()=>categories.forEach(button=>{button.setAttribute('aria-expanded','false');header.querySelector('#'+button.getAttribute('aria-controls')).hidden=true;});
    const closeProfile=()=>{profile.setAttribute('aria-expanded','false');profileMenu.hidden=true;};
    const closeSearch=()=>{search.classList.remove('kd-search-open');searchResults.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');selected=-1;};
    const closeAll=()=>{closeCategories();closeProfile();closeSearch();};
    categories.forEach(button=>button.addEventListener('click',()=>{
      const opening=button.getAttribute('aria-expanded')!=='true';closeAll();
      if(opening){const popover=header.querySelector('#'+button.getAttribute('aria-controls'));popover.hidden=false;button.setAttribute('aria-expanded','true');play(popover,{opacity:[0,1],translateY:[-6,0],duration:230,ease:'outCubic'});}
    }));
    profile.addEventListener('click',()=>{const opening=profileMenu.hidden;closeAll();if(opening){profileMenu.hidden=false;profile.setAttribute('aria-expanded','true');play(profileMenu,{opacity:[0,1],translateY:[-6,0],duration:230,ease:'outCubic'});}});
    const syncAuth=()=>{
      const user=account?.user;
      signin.hidden=Boolean(user);
      profileWrap.hidden=!user;
      if (user) profile.querySelector('.kd-avatar').textContent=(user.display_name || user.username).slice(0,1).toUpperCase();
      else closeProfile();
    };
    signin.addEventListener('click',()=>location.assign(href('profile.html')));
    header.querySelector('#kd-signout').addEventListener('click',async()=>{
      try { await account?.signOut(); signin.focus(); }
      catch { location.assign(href('profile.html')); }
    });
    addEventListener('kinodrop-account-change',syncAuth);syncAuth();
    if(new URL(location.href).searchParams.has('signin')&&!account?.user)location.assign(href('profile.html'));
    const entries=[...routes.map(r=>({title:r[1],detail:'Раздел KinoDrop',url:href(r[2])})),
      {title:'Игра престолов',detail:'Сериал · 8 сезонов',url:href('rate-series.html')}];
    const catalog=window.KinoDropCatalog;
    input.setAttribute('aria-label',input.placeholder||'Поиск по архиву');
    input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-controls',searchResults.id);input.setAttribute('aria-expanded','false');
    const selectResult=index=>{const results=[...searchResults.querySelectorAll('a')];selected=index;results.forEach((a,i)=>a.setAttribute('aria-selected',String(i===index)));if(results[index])input.setAttribute('aria-activedescendant',results[index].id);else input.removeAttribute('aria-activedescendant');};
    const renderSearch=()=>{
      clearButton.hidden=!input.value;closeCategories();closeProfile();
      const query=input.value.trim().toLocaleLowerCase('ru');searchResults.replaceChildren();
      const films=(catalog?.search(query,8)||[]).map(movie=>({title:movie.title,detail:[movie.kind==='series'?'Сериал':'Фильм',movie.year].filter(Boolean).join(' · '),url:catalog.url(movie.href)}));
      const sections=entries.filter(entry=>!query||(entry.title+' '+entry.detail).toLocaleLowerCase('ru').includes(query));
      const results=(query?[...films,...sections]:[...sections,...films]).slice(0,8);
      results.forEach((entry,index)=>{const a=document.createElement('a');a.href=entry.url;a.id='kd-result-'+index;a.setAttribute('role','option');a.setAttribute('aria-selected','false');const title=document.createElement('span'),detail=document.createElement('small');title.textContent=entry.title;detail.textContent=entry.detail;a.append(title,detail);searchResults.append(a);});
      if(!results.length){const empty=document.createElement('p');empty.className='kd-search-empty';empty.textContent=catalog?.error?'Не удалось загрузить фильмы. Попробуйте ещё раз.':catalog&&!catalog.loaded?'Загружаем фильмы…':'Ничего не найдено — попробуйте другое название';searchResults.append(empty);}
      searchResults.hidden=false;input.setAttribute('aria-expanded','true');selectResult(-1);
    };
    const openSearch=()=>{closeAll();search.classList.add('kd-search-open');input.focus({preventScroll:true});renderSearch();};
    searchButton.addEventListener('click',openSearch);input.addEventListener('input',renderSearch);input.addEventListener('focus',renderSearch);
    input.addEventListener('focus',()=>catalog?.refresh());
    catalog?.subscribe(()=>{if(document.activeElement===input||!searchResults.hidden)renderSearch();});
    clearButton.addEventListener('click',()=>{input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();});
    input.addEventListener('keydown',event=>{
      const results=[...searchResults.querySelectorAll('a')];
      if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();selectResult(event.key==='ArrowDown'?Math.min(results.length-1,selected+1):Math.max(0,selected-1));}
      if(event.key==='Enter'&&results.length){event.preventDefault();results[selected<0?0:selected].click();}
    });
    const closeDrawer=after=>{
      if(!dialog.open||closing)return;closing=true;
      drawerMotion?.pause();running.delete(drawerMotion);
      const finish=()=>{dialog.close();dialog.style.removeProperty('transform');dialog.style.removeProperty('opacity');document.documentElement.classList.remove('kd-menu-open');menuButton.setAttribute('aria-expanded','false');closing=false;menuButton.focus({preventScroll:true});if(typeof after==='function')after();};
      drawerMotion=play(dialog,{translateX:'-100%',opacity:.85,duration:210,ease:'inCubic',onComplete:finish});
    };
    menuButton.addEventListener('click',()=>{closeAll();dialog.showModal();document.documentElement.classList.add('kd-menu-open');menuButton.setAttribute('aria-expanded','true');dialog.querySelector('#kd-menu-close').focus({preventScroll:true});drawerMotion=play(dialog,{translateX:['-100%',0],opacity:[.85,1],duration:360,ease:'outCubic'});play(dialog.querySelectorAll('.kd-drawer-link'),{opacity:[0,1],translateX:[-10,0],delay:(_,index)=>80+Math.min(index*24,200),duration:310,ease:'outCubic'});});
    dialog.querySelector('#kd-menu-close').addEventListener('click',()=>closeDrawer());
    dialog.querySelector('#kd-drawer-search').addEventListener('click',()=>closeDrawer(openSearch));
    dialog.addEventListener('cancel',event=>{event.preventDefault();closeDrawer();});
    dialog.addEventListener('keydown',event=>{
      if(event.key!=='Tab')return;
      const focusable=[...dialog.querySelectorAll('a[href],button:not([disabled])')].filter(el=>el.getClientRects().length);
      const first=focusable[0],last=focusable.at(-1);
      if((event.shiftKey&&document.activeElement===first)||(!event.shiftKey&&document.activeElement===last)){
        event.preventDefault();(event.shiftKey?last:first)?.focus();
      }
    });
    dialog.addEventListener('click',event=>{const box=dialog.getBoundingClientRect();if(event.target===dialog&&(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom))closeDrawer();});
    dialog.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{dialog.close();document.documentElement.classList.remove('kd-menu-open');menuButton.setAttribute('aria-expanded','false');}));
    document.addEventListener('click',event=>{if(!header.contains(event.target)&&!dialog.contains(event.target))closeAll();});
    document.addEventListener('keydown',event=>{
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();dialog.open?closeDrawer(openSearch):openSearch();}
      if(event.key==='Escape'&&!dialog.open){const expanded=header.querySelector('[aria-expanded=true]');const searchOpen=search.classList.contains('kd-search-open');closeAll();if(searchOpen)searchButton.focus();else expanded?.focus();}
    });
    const scrolled=()=>header.classList.toggle('scrolled',scrollY>20);addEventListener('scroll',scrolled,{passive:true});scrolled();
    const headerGroups=header.querySelectorAll('.kd-toolbar-left,.kd-logo,.kd-toolbar-right,.kd-mobile-nav');
    play(headerGroups,{opacity:[.85,1],translateY:[-3,0],duration:220,ease:'outCubic',onComplete:()=>headerGroups.forEach(el=>{el.style.removeProperty('opacity');el.style.removeProperty('transform');})});
    // Page-owned scroll scenes and existing reveal groups retain their own motion.
    const owned='.scroll-scene,[data-reveal],.rating-layout,.media-card,.oscar-page main,.rating-feature-copy,.tier-row,[role=status],[aria-live],button,form';
    const copy=[...document.querySelectorAll('main h1,main h2,main h3,main p,main .eyebrow,main .section-badge,.trailer-overlay h1,.trailer-overlay>div:first-child,.trailer-text,footer p')].filter(el=>el.textContent.trim()&&!el.closest(owned));
    const reveal=elements=>elements.forEach((el,index)=>{
      if(el.dataset.kdTextReady)return;el.dataset.kdTextReady='1';
      const previous={opacity:el.style.opacity,translate:el.style.translate,filter:el.style.filter};
      play(el,{opacity:[.72,1],translate:['0 7px','0 0'],delay:Math.min(index*20,80),duration:260,ease:'outCubic',onComplete:()=>Object.entries(previous).forEach(([key,value])=>{el.style[key]=value;})});
    });
    let observer;
    if(!motion.matches&&animate&&'IntersectionObserver' in window){observer=new IntersectionObserver(entries=>{const visible=entries.filter(entry=>entry.isIntersecting);reveal(visible.map(entry=>entry.target));visible.forEach(entry=>observer.unobserve(entry.target));},{threshold:.12});copy.forEach(el=>observer.observe(el));}
    else copy.forEach(el=>el.dataset.kdTextReady='1');
    motion.addEventListener('change',()=>{if(motion.matches){observer?.disconnect();[...running].forEach(animation=>animation.complete());}});
  }
  if(document.readyState==='loading'||document.readyState==='interactive')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
