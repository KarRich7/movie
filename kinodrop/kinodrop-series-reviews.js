(() => {
  const section = document.querySelector('#series-reviews');
  const account = window.KinoDropAccount;
  if (!section || !account) return;
  const media = {kind:'series',id:document.body.dataset.mediaId};
  const form = section.querySelector('form'), feed = section.querySelector('[data-series-review-feed]');
  const status = section.querySelector('[role=status]'), gate = section.querySelector('[data-series-review-gate]');
  const escape = value => String(value ?? '').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  let version = 0;
  const draw = reviews => {
    feed.innerHTML = reviews.length ? reviews.map(review => {
      const body = escape(review.body);
      return `<article class="series-review"><h3>${escape(review.author)}${review.rating ? ' · '+Number(review.rating).toLocaleString('ru')+' / 5' : ''}</h3>
        ${review.spoiler ? '<details><summary>Показать отзыв со спойлерами</summary><p>'+body+'</p></details>' : '<p>'+body+'</p>'}
        ${review.mine ? '<button type="button" data-remove-review>Удалить свой отзыв</button>' : ''}</article>`;
    }).join('') : '<p>Здесь появятся отзывы зрителей.</p>';
  };
  async function load() {
    const request = ++version;
    form.hidden = !account.user;
    gate.hidden = Boolean(account.user);
    if (!account.enabled) return;
    try {
      const result = await account.request('reviews?' + new URLSearchParams(media));
      if (request === version) draw(result.reviews);
    } catch (error) { status.textContent = error.message; }
  }
  form.onsubmit = async event => {
    event.preventDefault();
    const button = form.querySelector('button'), fields = new FormData(form);
    button.disabled = true;
    try {
      const result = await account.request('review',{...media,body:fields.get('body'),
        rating:fields.get('rating') ? Number(fields.get('rating')) : null,spoiler:fields.has('spoiler')});
      draw(result.reviews); form.reset(); status.textContent = 'Отзыв сохранён.';
    } catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  };
  feed.onclick = async event => {
    const button = event.target.closest('[data-remove-review]');
    if (!button) return;
    button.disabled = true;
    try { draw((await account.request('review',{...media,action:'remove'})).reviews); status.textContent = 'Отзыв удалён.'; }
    catch(error) { status.textContent=error.message; }
    finally { button.disabled=false; }
  };
  addEventListener('kinodrop-account-change',load);
  account.ready.then(load);
})();
