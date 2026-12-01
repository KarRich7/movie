(() => {
  const account = window.KinoDropAccount, catalog = window.KinoDropCatalog;
  const $ = selector => document.querySelector(selector);
  const auth = $('#profile-auth-form'), status = $('#profile-status');
  const labels = {planned:'смотреть позже', favorite:'любимое', watched:'просмотрено'};
  const keyOf = item => item.kind + ':' + item.id;
  const element = (tag, text) => { const node = document.createElement(tag); if (text) node.textContent = text; return node; };
  let mode = 'login', filter = 'planned', busy = false;
  const opened = new Set();
  const titles = () => [...catalog.movies.map(item=>({...item,kind:'film'})),...catalog.series];
  const safe = url => /^https?:/.test(url) || location.protocol === 'file:' && url.startsWith('file:');
  const mutate = async (action, data) => {
    if (busy) return false;
    busy = true;
    try { await account.change(action,data); status.textContent = 'Сохранено.'; return true; }
    catch (error) { status.textContent = error.message; return false; }
    finally { busy = false; }
  };
  function button(label, click) {
    const node = element('button',label);
    node.type = 'button';
    node.onclick = click;
    return node;
  }
  function card(title, remove) {
    const article = element('article');
    article.className = 'profile-card';
    const link = element('a'), frame = element('span'), art = element('img');
    frame.className = 'profile-card-art';
    const fallback = element('span','Постер недоступен');
    fallback.className = 'profile-card-art-fallback';
    fallback.setAttribute('aria-hidden','true');
    frame.append(fallback);
    const href = catalog.url(title.href), poster = title.poster ? catalog.url(title.poster) : '';
    if (safe(href)) link.href = href;
    if (poster && safe(poster)) {
      art.onerror = () => art.remove();
      art.loading = 'lazy'; art.alt = ''; art.src = poster;
      frame.append(art);
    }
    link.append(frame,element('strong',title.title));
    article.append(link);
    if (remove) article.append(button('Убрать',remove));
    return article;
  }
  function render() {
    const user = account.user;
    $('#profile-auth').hidden = Boolean(user);
    $('#profile-library').hidden = !user;
    auth.querySelector('[type=submit]').disabled = !account.enabled;
    if (!user) {
      status.textContent = account.error || (account.enabled ? '' : 'Откройте KinoDrop через сервер, чтобы войти.');
      return;
    }
    $('#profile-username').textContent = user.display_name || user.username;
    const items = titles();
    const byId = new Map(items.map(item=>[keyOf(item),item]));
    const saved = account.library.marks.filter(item => item.flags & account.flags[filter])
      .map(item=>byId.get(keyOf(item))).filter(Boolean);
    $('#profile-marks').replaceChildren(...(saved.length
      ? saved.map(item=>card(item,async()=>{try{await account.setMark(item,filter,false);}catch(error){status.textContent=error.message;}}))
      : [element('p', `Пока ничего в разделе «${labels[filter]}».`)]));
    const collections = account.library.collections.map(collection => {
      const details=element('details'), summary=element('summary',collection.name);
      details.className='profile-collection';
      details.open=opened.has(collection.id);
      details.addEventListener('toggle',()=>{ if (details.open) opened.add(collection.id); else opened.delete(collection.id); });
      details.append(summary);
      const add=element('form'), select=element('select'), placeholder=element('option','Выберите фильм или сериал');
      add.className='profile-actions';
      select.required=true; select.setAttribute('aria-label','Фильм или сериал для подборки');
      placeholder.value=''; select.append(placeholder);
      const existing = new Set(collection.items.map(keyOf));
      for (const item of items.filter(item=>!existing.has(keyOf(item)))) {
        const option=element('option',`${item.title}${item.year ? ' · '+item.year : ''}`);
        option.value=keyOf(item); select.append(option);
      }
      add.append(select,element('button','Добавить'));
      add.onsubmit=event=>{event.preventDefault(); const title=byId.get(select.value); if(title) mutate('collection',{action:'add',collection:collection.id,id:title.id,kind:title.kind});};
      const grid=element('div'); grid.className='profile-grid';
      for (const item of collection.items) {
        const title=byId.get(keyOf(item));
        if (title) grid.append(card(title,()=>mutate('collection',{action:'remove',collection:collection.id,...item})));
      }
      if (!grid.children.length) grid.append(element('p','В подборке пока нет фильмов.'));
      const rename=element('form'), name=element('input');
      rename.className='profile-actions'; name.value=collection.name; name.required=true; name.maxLength=60;
      name.setAttribute('aria-label','Название подборки');
      rename.append(name,element('button','Переименовать'),button('Удалить подборку',()=>{
        if(confirm(`Удалить подборку «${collection.name}»?`)) mutate('collection',{action:'delete',collection:collection.id});
      }));
      rename.onsubmit=event=>{event.preventDefault();mutate('collection',{action:'rename',collection:collection.id,name:name.value});};
      details.append(add,grid,rename);
      return details;
    });
    $('#profile-collections').replaceChildren(...(collections.length ? collections : [element('p','Создайте первую подборку.')]));
  }
  $('#profile-mode').onclick = () => {
    mode=mode==='login'?'register':'login';
    const isNew=mode==='register';
    $('#profile-auth-title').textContent=isNew?'Новый аккаунт':'Вход в KinoDrop';
    $('#profile-mode').textContent=isNew?'Уже есть аккаунт':'Создать аккаунт';
    $('#profile-email').hidden=!isNew;
    $('#profile-email').required=isNew;
    $('#profile-email-label').hidden=!isNew;
    $('#profile-login-label').textContent=isNew?'Имя пользователя':'Имя пользователя или почта';
    auth.elements.login.maxLength=isNew?50:200;
    auth.elements.password.autocomplete=isNew?'new-password':'current-password';
    auth.querySelector('[type=submit]').textContent=isNew?'Зарегистрироваться':'Войти';
    $('#profile-auth-error').textContent='';
    auth.elements.login.focus();
  };
  auth.onsubmit = async event => {
    event.preventDefault();
    const submit=auth.querySelector('[type=submit]');
    submit.disabled=true;
    $('#profile-auth-error').textContent='';
    const credentials={password:auth.elements.password.value};
    if(mode==='login') credentials.login=auth.elements.login.value;
    else { credentials.username=auth.elements.login.value; credentials.email=auth.elements.email.value; }
    try {
      await account.signIn(mode,credentials);
      auth.reset();
      $('.profile-page h1').focus({preventScroll:true});
      window.scrollTo({top:0,behavior:'instant'});
    }
    catch(error) { $('#profile-auth-error').textContent=error.message; }
    finally { submit.disabled=false; }
  };
  $('#profile-exit').onclick = async () => { try { await account.signOut(); } catch(error) {status.textContent=error.message;} };
  $('#profile-new-list').onsubmit = async event => {
    event.preventDefault();
    if(await mutate('collection',{action:'create',name:event.currentTarget.elements.name.value})) $('#profile-new-list').reset();
  };
  document.querySelectorAll('[data-library-filter]').forEach(node=>node.onclick=()=>{
    filter=node.dataset.libraryFilter;
    document.querySelectorAll('[data-library-filter]').forEach(button=>button.setAttribute('aria-pressed',String(button===node)));
    render();
  });
  addEventListener('kinodrop-account-change',render);
  catalog.subscribe(render);
  account.ready.then(render);
})();
