(() => {
  'use strict';
  // Imported titles join this page without replacing its curated episode hub.
  const init = () => {
    const catalog = window.KinoDropCatalog, main = document.querySelector('.discover-main');
    if (!catalog || !main) return;
    const toolbar = main.querySelector('.catalog-toolbar');
    const filters = window.KinoDropCatalogFilters.mount(toolbar, 'series', () => render(true));
    const reset = toolbar.querySelector('[data-catalog-reset]');
    const parameters = new URLSearchParams(location.search);
    const section = document.createElement('section');
    section.className = 'discover-shell parsed-series-section'; section.id = 'parsed-series'; section.hidden = true;
    section.setAttribute('aria-labelledby', 'parsed-series-title');
    section.innerHTML = '<div class="shelf-heading"><div><h2 class="shelf-title" id="parsed-series-title">Все сериалы</h2><p class="discover-a11y" data-parsed-count role="status" aria-atomic="true"></p></div></div><div class="parsed-series-grid"></div><p class="parsed-empty" hidden></p>';
    main.querySelector('.discover-status').before(section);
    const input = document.querySelector('input[data-search]');
    const track = section.querySelector('.parsed-series-grid');
    const span = (name, value) => { const node = document.createElement('span'); node.className = name; node.textContent = value; return node; };
    function render(updateURL = false) {
      const query = input?.value.trim() || '';
      const items = filters.apply(catalog.series.filter(item => catalog.matches(item, query)));
      const focused = document.activeElement?.closest('[data-series-id]')?.dataset.seriesId;
      track.replaceChildren(...items.map(item => {
        const card = document.createElement('article'); card.className = 'shelf-card'; card.dataset.seriesId = item.id;
        const link = document.createElement('a'); link.className = 'shelf-poster'; link.href = catalog.url(item.href);
        link.setAttribute('aria-label', `Открыть сериал ${item.title}, ${item.year}`);
        const image = document.createElement('img'); image.src = catalog.url(item.poster); image.alt = item.title;
        image.loading = 'lazy'; image.width = 400; image.height = 600;
        image.addEventListener('error', () => { image.hidden = true; link.prepend(span('poster-unavailable', item.title)); }, {once:true});
        const info = span('poster-info', ''); info.append(span('poster-title', item.title));
        const meta = span('poster-meta', ''); meta.append(span('', item.year), span('poster-score', item.rating == null ? 'Без оценки' : `${item.rating} · ${item.ratingSource}`));
        info.append(meta, span('poster-genre', item.genres.join(', '))); link.append(image, info); card.append(link); return card;
      }));
      section.hidden = !catalog.loaded && !catalog.error;
      reset.parentElement.hidden = !filters.hasFilters() && !query;
      section.querySelector('[data-parsed-count]').textContent = `Найдено: ${items.length}`;
      const empty = section.querySelector('.parsed-empty');
      empty.hidden = items.length > 0;
      empty.textContent = catalog.error && !catalog.loaded ? 'Не удалось загрузить сериалы.' : 'По этим условиям сериалы не найдены.';
      if (updateURL && location.protocol !== 'file:') {
        const url = new URL(location.href);
        filters.updateURL(url);
        if (query) url.searchParams.set('q', query); else url.searchParams.delete('q');
        history.replaceState(null, '', url);
      }
      if (focused) track.querySelector(`[data-series-id="${focused}"] a`)?.focus({preventScroll:true});
    }
    if (input && parameters.has('q')) {
      input.value = parameters.get('q');
      input.dispatchEvent(new Event('input', {bubbles:true}));
    }
    input?.addEventListener('input', () => render(true));
    reset.addEventListener('click', () => {
      filters.reset();
      if (input) {
        input.value = '';
        input.dispatchEvent(new Event('input', {bubbles:true}));
      } else {
        render(true);
      }
      toolbar.querySelector('select').focus({preventScroll:true});
    });
    function refresh() {
      filters.updateOptions(catalog.series);
      render();
    }
    catalog.subscribe(refresh);
    refresh();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once:true}); else init();
})();
