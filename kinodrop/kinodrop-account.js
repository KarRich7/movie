(() => {
  'use strict';
  const base = new URL('.', document.currentScript.src);
  const origin = window.KinoDropAPIOrigin || location.origin;
  const enabled = /^https?:/.test(origin);
  const tokenKey = 'kinodrop-account-token:v1';
  const guestKey = 'kinodrop-library:v1';
  const flags = {planned: 1, favorite: 2, watched: 4};
  const empty = () => ({marks: [], collections: []});
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const put = (key, value) => { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch {} };
  const parse = (key, fallback) => { try { return JSON.parse(read(key)) ?? fallback; } catch { return fallback; } };
  const identity = item => {
    const href = String(item?.href ?? '');
    let path = href;
    try { path = decodeURIComponent(new URL(href, base).pathname); } catch {}
    const detail = path.match(/\/(film|series)_([\w]+)\.html$/);
    const kind = detail?.[1] || (item?.kind === 'series' ? 'series' : 'film');
    const id = detail?.[2] || String(item?.id ?? '');
    return {kind, id};
  };
  const same = (left, right) => left.kind === right.kind && left.id === right.id;
  let token = read(tokenKey) || '', user = null, library = empty(), mutation = Promise.resolve();
  let lastError = '';
  const guest = () => {
    const stored = parse(guestKey, empty());
    return {marks: Array.isArray(stored.marks) ? stored.marks : [], collections: []};
  };
  const notify = () => {
    put('kinodrop_logged_in', String(Boolean(user)));
    put('kinodrop-profile:v1', user ? JSON.stringify({displayName: user.display_name || user.username}) : null);
    dispatchEvent(new Event('kinodrop-account-change'));
  };
  async function request(name, body, auth = token) {
    if (!enabled) throw Error('Для входа и сохранения в аккаунте запустите KinoDrop через сервер.');
    const headers = {Accept:'application/json'};
    if (auth) headers.Authorization = 'Bearer ' + auth;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(new URL('/api/account/' + name, origin), {
      method: body === undefined ? 'GET' : 'POST',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(Error(result.message || 'Сервер KinoDrop недоступен.'), {status: response.status});
    return result;
  }
  const current = () => user ? library : guest();
  async function refresh() {
    if (!(enabled && token)) { user = null; library = empty(); notify(); return; }
    const pending = token;
    try {
      const state = await request('session');
      if (pending !== token) return;
      if (!state.user) {
        token = '';
        put(tokenKey, null);
        user = null;
        library = empty();
      } else {
        const saved = await request('library');
        if (pending !== token) return;
        user = state.user;
        library = saved;
      }
      lastError = '';
    } catch { lastError = 'Не удалось связаться с сервером аккаунтов.'; }
    notify();
  }
  function localFlag(item, flag) {
    const stored = guest().marks.find(entry => same(entry,item));
    if (stored) return Boolean(stored.flags & flags[flag]);
    const previous = parse(`kinodrop-detail:${item.kind}:${item.id}:v1`, {});
    if (previous?.[flag]) return true;
    if (flag === 'planned') {
      const plans = parse('kinodrop-home-plans:v1', []);
      return Array.isArray(plans) && plans.some(entry => same(identity(entry), item));
    }
    return false;
  }
  function getMark(item, flag) {
    const key = identity(item);
    return user ? Boolean(library.marks.find(entry => same(entry,key))?.flags & flags[flag]) : localFlag(key,flag);
  }
  function change(action, data) {
    const previous = token;
    const next = mutation.then(async () => {
      if (!user || previous !== token) throw Error('Войдите в аккаунт.');
      const result = await request(action, data, previous);
      if (previous === token) { library = result; notify(); }
      return result;
    });
    mutation = next.catch(() => {});
    return next;
  }
  async function setMark(item, flag, value) {
    const key = identity(item);
    if (user) return change('mark', {...key, flag, value});
    const saved = guest();
    const entry = saved.marks.find(entry => same(entry,key));
    const previous = Object.entries(flags).reduce((bits,[name,mask]) => bits | (localFlag(key,name) ? mask : 0),0);
    const bits = value ? previous | flags[flag] : previous & ~flags[flag];
    if (entry) entry.flags = bits;
    else saved.marks.push({...key, flags:bits});
    put(guestKey, JSON.stringify(saved));
    notify();
    return saved;
  }
  const api = {
    base, enabled, identity, flags, request, getMark, setMark, change, refresh,
    apiURL: path => new URL(path, origin),
    authHeaders: () => token ? {Authorization:'Bearer '+token} : {},
    get user() { return user; },
    get library() { return current(); },
    get error() { return lastError; },
    async signIn(kind, credentials) {
      const state = await request(kind, credentials);
      token = state.token;
      put(tokenKey, token);
      lastError = '';
      user = state.user;
      library = await request('library');
      notify();
    },
    async signOut() {
      if (token) await request('logout', {});
      token = '';
      user = null;
      library = empty();
      put(tokenKey, null);
      notify();
    }
  };
  window.KinoDropAccount = api;
  api.ready = refresh();
  addEventListener('storage', event => {
    if (event.key === tokenKey) {
      token = read(tokenKey) || '';
      user = null;
      library = empty();
      refresh();
    } else if (event.key === guestKey) notify();
  });
  addEventListener('pageshow', event => { if (event.persisted) refresh(); });
})();
