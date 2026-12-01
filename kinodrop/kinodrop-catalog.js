(() => {
  'use strict';
  const base = new URL('.', document.currentScript.src);
  const source = new URL('страница с оцениванием фильмов/catalog.json', base);
  const snapshot = new URL('catalog-data.js', source);
  const normalize = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  let pending, lastRequest = 0;
  const listeners = new Set();
  const loadSnapshot = () => new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const url = new URL(snapshot); url.searchParams.set('refresh', String(Date.now()));
    script.src = url.href;
    window.KinoDropParsedCatalog = undefined;
    const finish = () => { script.onload = null; script.onerror = null; script.remove(); };
    script.onload = () => {
      const data = window.KinoDropParsedCatalog;
      finish();
      if (Array.isArray(data?.movies)) resolve(data);
      else reject(new Error('Некорректные сохранённые данные фильмов'));
    };
    script.onerror = () => { finish(); reject(new Error('Не удалось загрузить сохранённые фильмы')); };
    document.head.append(script);
  });
  const loadData = async () => {
    // Classic local scripts work when the page is opened with file://;
    // fetching a neighbouring JSON file is blocked by the browser.
    if (base.protocol === 'file:') return loadSnapshot();
    try {
      const response = await fetch(source, {cache: 'no-store'});
      if (!response.ok) throw new Error('Не удалось загрузить каталог фильмов');
      const data = await response.json();
      if (!Array.isArray(data?.movies)) throw new Error('Некорректный каталог фильмов');
      return data;
    } catch { return loadSnapshot(); }
  };
  const catalog = {
    movies: [], series: [], people: {}, featured: [], error: null, loaded: false,
    url: path => new URL(path, base).href,
    normalize,
    matches(movie, query) {
      const haystack = normalize([movie.title, movie.originalTitle, movie.year, movie.id, ...(movie.genres || [])].join(' '));
      return normalize(query).split(' ').filter(Boolean).every(word => haystack.includes(word));
    },
    search(query, limit = 8) {
      const value = normalize(query);
      return [...this.movies, ...this.series].filter(movie => this.matches(movie, value)).sort((a, b) => {
        const rank = movie => normalize(movie.title).startsWith(value) || normalize(movie.originalTitle).startsWith(value) ? 1 : 0;
        return rank(b) - rank(a) || (b.rating ?? -1) - (a.rating ?? -1) || a.title.localeCompare(b.title, 'ru');
      }).slice(0, limit);
    },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    async refresh(force = false) {
      if (pending) return pending;
      if (!force && Date.now() - lastRequest < 5000) return this.movies;
      lastRequest = Date.now();
      pending = (async () => {
        try {
          const data = await loadData();
          const movies = data.movies.filter(movie => {
            if (!movie || !/^\d+$/.test(String(movie.id)) || typeof movie.title !== 'string' || !movie.title.trim() || typeof movie.href !== 'string') return false;
            try { const link = new URL(movie.href, base); return link.protocol === base.protocol && link.origin === base.origin && link.pathname.endsWith(`/film_${movie.id}.html`); } catch { return false; }
          }).map(movie => ({...movie,
            year: String(movie.year ?? ''), originalTitle: String(movie.originalTitle ?? ''),
            genres: Array.isArray(movie.genres) ? movie.genres.filter(genre => typeof genre === 'string') : [],
            rating: Number.isFinite(movie.rating) && movie.rating >= 0 && movie.rating <= 10 ? movie.rating : null,
          }));
          const filmsById = new Map(movies.map(movie => [movie.id, movie]));
          const series = (Array.isArray(data.series) ? data.series : []).filter(item => {
            if (!item || !/^(?:(kp|tvmaze|tmdb)_[1-9]\d*|imdb_tt\d{7,10})$/.test(item.id) || typeof item.title !== 'string' || !item.title.trim() || typeof item.href !== 'string') return false;
            try { const link = new URL(item.href, base); return link.protocol === base.protocol && link.origin === base.origin && link.pathname.endsWith(`/series_${item.id}.html`); } catch { return false; }
          }).map(item => ({...item, kind:'series', year:String(item.year ?? ''), originalTitle:String(item.originalTitle ?? ''),
            genres:Array.isArray(item.genres) ? item.genres.filter(value => typeof value === 'string') : [],
            rating:Number.isFinite(item.rating) && item.rating >= 0 && item.rating <= 10 ? item.rating : null}));
          const worksById = new Map([...movies,...series].map(work => [work.id,work]));
          const people = Object.fromEntries(Object.entries(data.people || {}).filter(([id, person]) => /^(?:\d+|person-[0-9a-f]{12})$/.test(id) && person && typeof person.name === 'string').map(([id, person]) => {
            const films = field => [...new Set((Array.isArray(person[field]) ? person[field] : []).map(film => String(film?.id ?? '')))]
              .filter(filmId => worksById.has(filmId)).map(filmId => {
                const movie = worksById.get(filmId);
                return {id: movie.id, title: movie.title, year: movie.year, href: movie.href};
              });
            return [id, {name: person.name, image: typeof person.image === 'string' ? person.image : '', films: films('films'), directedFilms: films('directedFilms')}];
          }));
          const media = path => {
            try { const link = new URL(path, base); return /^https?:$/.test(link.protocol) || link.protocol === base.protocol && link.origin === base.origin ? link.href : ''; } catch { return ''; }
          };
          const featured = (Array.isArray(data.featured) ? data.featured : []).filter(item => filmsById.has(item?.id)).map(item => ({
            ...filmsById.get(item.id), title: String(item.title || filmsById.get(item.id).title), text: String(item.text || ''),
            year: String(item.year ?? filmsById.get(item.id).year),
            rating: Number.isFinite(item.rating) && item.rating >= 0 && item.rating <= 10 ? item.rating : filmsById.get(item.id).rating,
            trailerDuration: Number.isFinite(item.trailerDuration) && item.trailerDuration > 0 ? item.trailerDuration : null,
            poster: media(item.poster), trailer: item.trailer ? media(item.trailer) : '', genres: String(item.genres || ''),
          }));
          const changed = JSON.stringify(movies) !== JSON.stringify(this.movies) || JSON.stringify(series) !== JSON.stringify(this.series) || JSON.stringify(people) !== JSON.stringify(this.people) || JSON.stringify(featured) !== JSON.stringify(this.featured) || !this.loaded || this.error;
          this.movies = movies; this.series = series; this.people = people; this.featured = featured; this.error = null; this.loaded = true;
          if (changed) listeners.forEach(listener => listener(this));
        } catch (error) {
          this.error = error;
          listeners.forEach(listener => listener(this));
        } finally { pending = null; }
        return this.movies;
      })();
      return pending;
    },
  };
  window.KinoDropCatalog = catalog;
  catalog.ready = catalog.refresh(true);
  const refresh = () => { if (!document.hidden) catalog.refresh(); };
  addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', refresh);
  setInterval(refresh, 20000);
})();
