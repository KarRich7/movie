(() => {
  'use strict';
  const base = new URL('.',document.currentScript.src);
  const url = path => new URL(path,base).href;
  const escape = value => String(value ?? '').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function init() {
    const awards = document.body.dataset.detail === 'film' ? window.KinoDropFilmData?.awards || window.KinoAwards : window.KinoAwards;
    if (!awards) return;
    const icon = name => window.KinoDetailData?.icons?.[name] || '';
    const awardGrid = document.querySelector('.film-awards-switcher');
    if (awardGrid) {
      const cards = [...awardGrid.querySelectorAll('[data-award-card]')];
      const compactList = awardGrid.querySelector('.award-compact-list');
      const motion = matchMedia('(prefers-reduced-motion: reduce)');
      const layout = window.anime?.createLayout?.(awardGrid, {
        children: '.film-award-card', duration: 420, ease: 'outCubic',
        properties: ['borderRadius', 'backgroundColor'], swapAt: {opacity: 0},
      });
      let transition;
      const select = id => {
        const selected = cards.find(card => card.dataset.awardCard === id);
        if (!selected || selected.classList.contains('is-featured')) return;
        // Finish the current exchange before measuring another one, so rapid
        // clicks never leave a card transformed or an inaccessible clone behind.
        transition?.complete();
        const update = () => {
          for (const card of cards) {
            const active = card === selected;
            card.classList.toggle('is-featured', active);
            card.querySelector('.award-expanded').hidden = !active;
            const button = card.querySelector('[data-award-select]');
            button.hidden = active;
            button.setAttribute('aria-expanded', String(active));
          }
          awardGrid.prepend(selected);
          for (const card of cards) if (card !== selected) (compactList || awardGrid).append(card);
        };
        const revealSelectedCard = () => {
          const rect = selected.getBoundingClientRect();
          const headerBottom = document.querySelector('.kd-header')?.getBoundingClientRect().bottom || 72;
          if (selected.classList.contains('is-featured') && (rect.top < headerBottom + 12 || rect.top > innerHeight * .7)) {
            selected.scrollIntoView({behavior: motion.matches ? 'auto' : 'smooth', block: 'start'});
          }
        };
        if (layout && !motion.matches) {
          transition = layout.update(update);
          transition.then(revealSelectedCard);
        } else { update(); revealSelectedCard(); }
        selected.querySelector('h3').focus({preventScroll:true});
        document.querySelector('.award-selection-status').textContent = `Выбрана премия «${awards[id].name}». ${awards[id].summary}`;
      };
      // Layout transitions replace frozen descendants; delegation keeps every
      // compact card interactive after any number of exchanges.
      awardGrid.addEventListener('click', event => {
        const button = event.target.closest('[data-award-select]');
        if (button && awardGrid.contains(button)) select(button.dataset.awardSelect);
      });
      motion.addEventListener('change', () => transition?.complete());
      window.addEventListener('resize', () => transition?.complete(), {passive:true});
    }
    const collection = document.querySelector('#award-collection');
    const filmHref = url('страница с оцениванием фильмов/film_258687.html');
    if (collection) {
      const id = new URLSearchParams(location.search).get('award') || 'bafta', award = awards[id];
      if (!award) {
        collection.innerHTML = `<div class="detail-shell award-not-found"><h1>Премия не найдена</h1><a href="${filmHref}#film-awards">Вернуться к наградам фильма</a></div>`;
        return;
      }
      document.title = `Коллекция «${award.name}» — KinoDrop`;
      const films = award.films || [];
      collection.innerHTML = `<div class="detail-shell"><a class="award-back" href="${filmHref}#film-awards">${icon('arrow-left')}К наградам «Интерстеллара»</a><nav class="award-switcher" aria-label="Коллекции кинопремий">${Object.entries(awards).map(([key,item]) => `<a href="${url(item.collection)}" ${key === id ? 'aria-current="page"' : ''}>${escape(item.name)}</a>`).join('')}</nav><section class="award-collection-hero" aria-labelledby="award-page-title"><div class="award-hero-copy"><p class="award-eyebrow">Коллекция KinoDrop · Кинопремии</p><h1 id="award-page-title">${escape(award.name)}</h1><p class="award-hero-intro">${escape(award.intro)}</p><div class="award-feature-film"><span>«Интерстеллар» на церемонии 2015 года</span><p>${escape(award.summary)}</p><button type="button" data-award-open="${id}">Победы и номинации фильма ${icon('arrow-up-right')}</button></div></div><figure class="award-hero-photo award-photo-${award.art}"><img src="${url(award.image)}" alt="Статуэтка премии ${escape(award.name)}" fetchpriority="high"><figcaption><a href="${url(award.photoSource)}" target="_blank" rel="noopener noreferrer">${escape(award.photoCredit)}</a></figcaption></figure></section><section class="award-film-collection" aria-labelledby="award-films-title"><div class="award-collection-heading"><h2 id="award-films-title">Избранные фильмы церемонии 2015</h2><a href="${award.source}" target="_blank" rel="noopener noreferrer">Официальные результаты ${icon('arrow-up-right')}</a></div><div class="award-film-list">${films.map((film,index) => `<a class="award-film-row" href="${url(film.href)}" ${film.href.startsWith('http') ? 'target="_blank" rel="noopener noreferrer"' : ''}><span class="award-film-number">${String(index + 1).padStart(2,'0')}</span><div><h3>${escape(film.title)}</h3><p>${film.year} · ${escape(film.category)}</p></div><span class="award-status ${film.status === 'Победа' ? 'is-winner' : ''}">${film.status}</span>${icon('arrow-up-right')}</a>`).join('')}</div></section></div>`;
    }
    const openers = [...document.querySelectorAll('[data-award-open]')];
    if (!openers.length) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'film-award-dialog'; dialog.className = 'award-dialog';
    dialog.setAttribute('aria-labelledby','award-dialog-title');
    document.body.append(dialog);
    let opener;
    const close = () => dialog.close();
    const open = (id,button) => {
      const award = awards[id];
      if (!award) return;
      opener = button;
      dialog.innerHTML = `<div class="award-dialog-shell"><div class="award-dialog-heading"><div><p class="award-eyebrow">Интерстеллар · Итоги церемонии 2015</p><h2 id="award-dialog-title">${escape(award.name)}</h2></div><button class="award-dialog-close" type="button" aria-label="Закрыть карточку премии" autofocus>${icon('plus')}</button></div><p class="award-dialog-summary">${escape(award.summary)}</p><div class="award-dialog-layout"><figure class="award-dialog-photo award-photo-${award.art}"><img src="${url(award.image)}" alt="Статуэтка премии ${escape(award.name)}"><figcaption><a href="${url(award.photoSource)}" target="_blank" rel="noopener noreferrer">${escape(award.photoCredit)}</a></figcaption></figure><ul class="award-results">${award.results.map(result => `<li><div><span class="award-status ${result.status === 'Победа' ? 'is-winner' : ''}">${result.status}</span><h3>${escape(result.category)}</h3><p><span>${result.status === 'Победа' ? 'Награду получили:' : 'Номинированы:'}</span> ${escape(result.people)}</p></div></li>`).join('')}</ul></div><div class="award-dialog-footer"><a class="award-collection-link" href="${url(award.collection)}">Открыть коллекцию «${escape(award.name)}» ${icon('arrow-up-right')}</a><a href="${award.source}" target="_blank" rel="noopener noreferrer">Результаты на сайте премии</a></div></div>`;
      dialog.querySelector('.award-dialog-close').addEventListener('click',close);
      document.documentElement.classList.add('award-dialog-open');
      dialog.showModal();
    };
    openers.forEach(button => button.addEventListener('click',() => open(button.dataset.awardOpen,button)));
    dialog.addEventListener('close',() => { document.documentElement.classList.remove('award-dialog-open'); opener?.focus({preventScroll:true}); });
    dialog.addEventListener('click',event => { const rect = dialog.getBoundingClientRect(); if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) close(); });
    dialog.addEventListener('wheel',event => event.stopPropagation(),{passive:true});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init,{once:true}); else init();
})();
