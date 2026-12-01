(() => {
  'use strict';
  const root = document.querySelector('.award-directory-page'); if (!root) return;
  const cards = [...root.querySelectorAll('[data-award-kinds]')];
  const filters = [...root.querySelectorAll('[data-award-filter]')];
  const count = root.querySelector('[data-award-count]');
  const status = root.querySelector('[data-award-status]');
  const forms = new Intl.PluralRules('ru');
  const totalLabel = total => `${total} ${{one:'премия',few:'премии',many:'премий',other:'премии'}[forms.select(total)]}`;
  const select = (kind,announce=false) => {
    if (!filters.some(button => button.dataset.awardFilter === kind)) kind = 'all';
    let visible = 0;
    cards.forEach(card => { card.hidden = kind !== 'all' && !card.dataset.awardKinds.split(' ').includes(kind); if (!card.hidden) visible++; });
    filters.forEach(button => button.setAttribute('aria-pressed',String(button.dataset.awardFilter === kind)));
    count.textContent = totalLabel(visible);
    if (announce) status.textContent = `Показано: ${totalLabel(visible)}.`;
  };
  filters.forEach(button => button.addEventListener('click',() => select(button.dataset.awardFilter,true)));
  select(new URLSearchParams(location.search).get('kind') || 'all');
  const dialog = root.querySelector('#award-coming-dialog');
  let opener;
  root.querySelectorAll('[data-award-preview]').forEach(button => button.addEventListener('click',() => {
    opener = button;
    dialog.querySelector('[data-coming-title]').textContent = button.querySelector('.award-card-copy strong').textContent;
    dialog.querySelector('[data-coming-image]').src = button.querySelector('.award-card-art img').getAttribute('src');
    dialog.showModal(); document.documentElement.classList.add('award-preview-open');
  }));
  dialog.querySelector('[data-close-award]').addEventListener('click',() => dialog.close());
  dialog.addEventListener('close',() => { document.documentElement.classList.remove('award-preview-open'); opener?.focus({preventScroll:true}); });
  dialog.addEventListener('click',event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
})();
