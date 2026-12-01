(() => {
  'use strict';
  // Imported titles join this page without replacing its curated episode hub.
  const init = () => {
    const catalog = window.KinoDropCatalog, main = document.querySelector('.discover-main');
    if (!catalog || !main) return;
    const section = document.createElement('section');
    section.className = 'discover-shell parsed-series-section'; section.id = 'parsed-series'; section.hidden = true;
    section.setAttribute('aria-labelledby', 'parsed-series-title');
    section.innerHTML = '<div class="shelf-heading"><div><h2 class="shelf-title" id="parsed-series-title">Все сериалы</h2><p class="shelf-caption" data-parsed-count role="status"></p></div></div><div class="parsed-series-grid"></div>';
    main.querySelector('.discover-status').before(section);
    const input = document.querySelector('input[data-search]');
    const track = section.querySelector('.parsed-series-grid');
    const span = (name, value) => { const node = document.createElement('span'); node.className = name; node.textContent = value; return node; };
    function render() {
      const query = input?.value.trim() || '';
      const items = catalog.series.filter(item => catalog.matches(item, query));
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
      section.hidden = catalog.series.length === 0;
      section.querySelector('[data-parsed-count]').textContent = query ? `Найдено: ${items.length}` : `В вашей медиатеке: ${items.length}`;
      if (focused) track.querySelector(`[data-series-id="${focused}"] a`)?.focus({preventScroll:true});
    }
    input?.addEventListener('input', render);
    catalog.subscribe(render); render();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once:true}); else init();
})();
