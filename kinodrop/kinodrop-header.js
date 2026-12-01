(() => {
  const header = document.querySelector('#site-header');
  if (!header) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const wraps = [...header.querySelectorAll('.nav-dropdown-wrap')];
  const profileTrigger = header.querySelector('#profile-trigger'), profileMenu = header.querySelector('#profile-menu');
  profileTrigger?.setAttribute('aria-label','Мой профиль — открыть меню');
  const profileWrap = header.querySelector('#profile-dropdown-wrap'), auth = header.querySelector('#header-auth-btn');
  const searchWrap = header.querySelector('#action-search-wrap'), input = header.querySelector('#action-search-input');
  const searchButton = header.querySelector('#action-search-btn'), results = header.querySelector('#action-search-dropdown'), list = header.querySelector('#action-search-list');
  let loggedIn = true, selected = -1;
  try { loggedIn = localStorage.getItem('kinodrop_logged_in') !== 'false'; } catch (_) {}
  const closeNav = () => wraps.forEach(w => {w.querySelector('.nav-dropdown-menu').hidden = true;const t=w.querySelector('.nav-dropdown-trigger');t.classList.remove('is-open');t.setAttribute('aria-expanded','false');});
  const closeProfile = () => {if(profileMenu)profileMenu.hidden=true;profileTrigger?.setAttribute('aria-expanded','false');profileTrigger?.classList.remove('is-open');};
  const closeSearch = () => {if(results)results.hidden=true;input?.setAttribute('aria-expanded','false');input?.removeAttribute('aria-activedescendant');searchWrap?.classList.remove('is-search-open');selected=-1;};
  const syncAuth = () => {if(auth)auth.hidden=loggedIn;if(profileWrap)profileWrap.hidden=!loggedIn;closeProfile();};
  const saveAuth = () => {try{localStorage.setItem('kinodrop_logged_in',String(loggedIn));}catch(_){}syncAuth();};
  wraps.forEach(w => {
    const t=w.querySelector('.nav-dropdown-trigger'),m=w.querySelector('.nav-dropdown-menu');t.setAttribute('aria-controls',m.id);
    t.addEventListener('click',()=>{const opening=m.hidden;closeNav();closeProfile();closeSearch();m.hidden=!opening;t.setAttribute('aria-expanded',String(opening));t.classList.toggle('is-open',opening);});
  });
  profileTrigger?.addEventListener('click',()=>{const opening=profileMenu.hidden;closeNav();closeSearch();closeProfile();profileMenu.hidden=!opening;profileTrigger.setAttribute('aria-expanded',String(opening));profileTrigger.classList.toggle('is-open',opening);});
  header.querySelector('#profile-signout')?.addEventListener('click',()=>{loggedIn=false;saveAuth();auth?.focus();});
  auth?.addEventListener('click',()=>{loggedIn=true;saveAuth();profileTrigger?.focus();});syncAuth();
  const basePath = window.KINODROP_BASE_PATH || '';
  const entries = [{title:'Фильмы',description:'Каталог фильмов',href: basePath + 'movies.html'},{title:'Сериалы',description:'Каталог сериалов',href: basePath + 'series.html'},{title:'Игры',description:'Каталог игр',href: basePath + 'games.html'},{title:'Тир-листы',description:'Составить свой список',href: basePath + 'tier-lists.html'},{title:'Оскар',description:'Победители премии Оскар',href: basePath + 'oscars.html'},...[...document.querySelectorAll('.winner-card')].map(card=>({title:card.querySelector('.winner-name')?.textContent.trim(),description:card.querySelector('.winner-year')?.textContent.trim(),href:card.querySelector('.winner-name a')?.getAttribute('href')}))];
  const select = index => {const options=[...list.querySelectorAll('a')];selected=index;options.forEach((e,i)=>{e.classList.toggle('is-selected',i===index);e.setAttribute('aria-selected',String(i===index));});if(index>=0&&options[index])input.setAttribute('aria-activedescendant',options[index].id);else input.removeAttribute('aria-activedescendant');};
  const renderSearch = () => {
    if(!input||!list||!results)return;closeNav();closeProfile();list.replaceChildren();
    const q=input.value.trim().toLocaleLowerCase('ru');
    const found=entries.filter(e=>e.title&&(!q||(e.title+' '+e.description).toLocaleLowerCase('ru').includes(q))).slice(0,7);
    found.forEach((entry,i)=>{const a=document.createElement('a');a.className='action-item';a.href=entry.href;a.id='archive-result-'+i;a.setAttribute('role','option');a.setAttribute('aria-selected','false');const text=document.createElement('span');text.className='action-text';const title=document.createElement('span');title.className='action-label';title.textContent=entry.title;const description=document.createElement('span');description.className='action-desc';description.textContent=entry.description;text.append(title,description);a.append(text);list.append(a);});
    if(!found.length){const m=document.createElement('li');m.className='action-empty';m.textContent='Ничего не найдено — попробуйте другое название';list.append(m);}
    results.hidden=false;input.setAttribute('aria-expanded','true');select(-1);
  };
  input?.setAttribute('aria-controls','action-search-list');input?.addEventListener('input',renderSearch);input?.addEventListener('focus',renderSearch);
  input?.addEventListener('keydown',event=>{if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();if(results.hidden)renderSearch();const options=[...list.querySelectorAll('a')];select(event.key==='ArrowDown'?Math.min(options.length-1,selected+1):Math.max(0,selected-1));}if(event.key==='Enter'){event.preventDefault();const options=[...list.querySelectorAll('a')];options[selected<0?0:selected]?.click();}});
  searchButton?.addEventListener('click',()=>{searchWrap.classList.add('is-search-open');input.focus();renderSearch();});list?.addEventListener('click',closeSearch);
  document.addEventListener('click',event=>{if(!header.contains(event.target)){closeNav();closeProfile();closeSearch();}});
  document.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();searchWrap.classList.add('is-search-open');input.focus();renderSearch();}if(event.key==='Escape'){const trigger=header.querySelector('[aria-expanded="true"]');closeNav();closeProfile();closeSearch();if(trigger===input)searchButton?.focus();else trigger?.focus();}});
  const scrolled=()=>header.classList.toggle('scrolled',scrollY>20);addEventListener('scroll',scrolled,{passive:true});scrolled();
  if(!reduced.matches&&typeof window.anime?.animate==='function'){
    const animate=window.anime.animate;
    animate(header,{opacity:[0,1],translateY:[-12,0],duration:620,ease:'outCubic'});
    animate(header.querySelectorAll('.header-left > *, .header-right > *'),{opacity:[0,1],translateY:[-8,0],delay:(_,i)=>180+i*55,duration:440,ease:'outCubic'});
    animate(header.querySelectorAll('.brand-mark i'),{opacity:[0,1],scale:[0,1],translateY:[-9,0],delay:(_,i)=>110+i*90,duration:520,ease:'outBack'});
    animate(header.querySelector('.brand-word'),{opacity:[0,1],translateX:[-10,0],filter:['blur(7px)','blur(0px)'],delay:360,duration:620,ease:'outCubic'});
  }
})();
