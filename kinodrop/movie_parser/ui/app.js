(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  if (new URLSearchParams(location.search).has('embedded') && parent !== window) {
    document.documentElement.dataset.embedded = '';
    new ResizeObserver(() => parent.postMessage({parserHeight: document.body.offsetHeight},location.origin)).observe(document.body);
  }
  const form = $('#parser-form');
  let busy = false, timer, lastState, config, category, categoryRequest = false;
  const seriesSelected = () => form.elements.kind.value === 'series';
  const names = {idle:'Ожидание',running:'В работе',stopping:'Остановка',stopped:'Остановлено',completed:'Готово',partial:'Частично',failed:'Ошибка'};
  const headings = {idle:'Всё готово к запуску',running:'Собираем фильмы',stopping:'Останавливаем парсер',stopped:'Парсинг остановлен',completed:'Фильмы готовы',partial:'Завершено с ошибками',failed:'Не удалось завершить'};
  const symbols = {idle:'· · ·',running:'↻',stopping:'· · ·',stopped:'■',completed:'✓',partial:'!',failed:'!'};
  const apiPrefix = location.pathname.startsWith('/admin/parser/') ? '/admin' : '';
  async function api(path, body) {
    const response = await fetch(apiPrefix + path, body === undefined ? {cache:'no-store'} : {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const data = await response.json();
    if (!response.ok) throw data;
    return data;
  }
  function clearErrors() {
    form.querySelectorAll('[aria-invalid]').forEach(input => input.removeAttribute('aria-invalid'));
    form.querySelectorAll('.field-error,.form-error').forEach(error => { error.hidden = true; error.textContent = ''; });
  }
  function showError(error) {
    const field = error.field && document.getElementById(error.field);
    const output = field && document.getElementById(error.field + '-error') || $('#form-error');
    output.textContent = error.message || 'Не удалось связаться с панелью. Проверьте, что gui.py запущен в VS Code.';
    output.hidden = false;
    if (field) { field.setAttribute('aria-invalid','true'); field.focus(); }
    else output.focus();
  }
  function syncKind() {
    const series = seriesSelected();
    $('label[for=count]').textContent = series ? 'Количество сериалов' : 'Сколько импортировать';
    $('label[for=movie]').textContent = series ? 'Ссылка на сериал или ID' : 'Ссылка на фильм или ID';
    $('#movie').placeholder = series ? '687595 или tt0944947' : 'Например, 447301';
    $('#movie-hint').textContent = series ? 'Числовой ID — Кинопоиск. ID с tt — IMDb. Можно вставить ссылку с любого из этих сайтов.' : 'Подойдёт ID или полный адрес фильма на Кинопоиске.';
    $('#single-fields .source-note').textContent = series ? 'Создадим страницу сериала с сезонами, эпизодами и личными оценками.' : 'Создадим страницу только для выбранного фильма.';
    $('#list_url-hint').textContent = series ? 'Подойдёт список сериалов Кинопоиска или IMDb Top TV.' : 'Вставьте ссылку на подборку Кинопоиска. Пустое поле откроет топ-250.';
    syncMode();
  }
  function syncMode() {
    const mode = form.elements.mode.value;
    const local = mode === 'local', single = mode === 'single', list = mode === 'list';
    $('#local-note').hidden = !local;
    $('#kind-fields').hidden = local;
    $('#kind-fields').disabled = local || busy;
    $('#list-fields').hidden = !list;
    $('#list-fields').disabled = !list || busy;
    $('#single-fields').hidden = !single;
    $('#single-fields').disabled = !single || busy;
    form.querySelectorAll('[name=mode]').forEach(input => { input.disabled = busy; });
    $('.force-option').hidden = local;
    $('#force').disabled = local || busy;
    $('.start-note').hidden = local;
    $('.start-note').textContent = single && !$('#force').checked
      ? 'Если запись уже сохранена, панель соберёт HTML из JSON. Для новой записи откроется Chrome.'
      : 'Для загрузки данных откроется Chrome.';
    const filmList = list && !seriesSelected();
    $('#category-preview-tools').hidden = !filmList;
    $('#list-page-field').hidden = filmList;
    $('#scan-category').disabled = busy || !config;
    $('#count').disabled = filmList && !category;
    if (filmList && category) $('#count').max = category.count;
    else $('#count').removeAttribute('max');
    $('#start-button').disabled = busy || !config || (filmList && !category);
    $('#start-button span:first-child').textContent = busy ? 'Парсер работает…' : local ? 'Собрать каталог' : 'Начать парсинг';
  }
  function render(state) {
    lastState = state;
    busy = state.status === 'running' || state.status === 'stopping';
    if (categoryRequest && !busy) {
      categoryRequest = false;
      category = state.status === 'completed' ? state.category : undefined;
      $('#category-result').textContent = category ? state.message : '';
      if (category) $('#count').value = Math.min(10, category.count);
    }
    syncMode();
    $('.activity').dataset.state = state.status;
    $('#status-chip').textContent = names[state.status] || 'Ожидание';
    const label = {series: ['Собираем сериалы','Сериалы готовы'], catalog: ['Собираем каталог','Каталог готов'],
      category: ['Проверяем список','Список проверен']}[state.kind];
    $('#status-title').textContent = label && state.status === 'running' ? label[0] : label && state.status === 'completed' ? label[1] : headings[state.status] || headings.idle;
    $('#status-symbol').textContent = symbols[state.status] || symbols.idle;
    $('#status-message').textContent = state.status === 'idle' ? 'Выберите режим и запустите сборку.' : state.message;
    $('#stop-button').hidden = !busy;
    $('#stop-button').textContent = state.kind === 'category' ? 'Остановить проверку' : 'Остановить парсинг';
    $('#stop-button').disabled = state.status === 'stopping';
    $('#progress-wrap').hidden = !busy;
    const progress = $('#progress');
    progress.classList.toggle('indeterminate',!state.progress);
    if (state.progress) {
      progress.setAttribute('aria-valuemin','0');
      progress.setAttribute('aria-valuemax',String(state.progress.total));
      progress.setAttribute('aria-valuenow',String(state.progress.current));
      progress.querySelector('i').style.width = (state.progress.current / state.progress.total * 100) + '%';
      $('#progress-label').textContent = `${state.kind === 'series' ? 'Сериал' : 'Фильм'} ${state.progress.current} из ${state.progress.total}`;
    } else {
      progress.removeAttribute('aria-valuenow');
      progress.querySelector('i').style.removeProperty('width');
      $('#progress-label').textContent = 'Ход работы появится в журнале.';
    }
    const log = $('#logs'), nearEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 35;
    const content = state.logs.join('\n') || 'Здесь появятся сообщения парсера.';
    if (log.textContent !== content) { log.textContent = content; if (nearEnd) log.scrollTop = log.scrollHeight; }
    $('#log-count').textContent = state.logs.length;
    if (state.status === 'failed' || state.status === 'partial') $('#log-details').open = true;
    $('#open-catalog').hidden = !state.pages.length;
    $('#open-catalog').href = state.kind === 'series' ? config.series_catalog_url : state.kind === 'catalog' ? '/site/movies.html#genre-results' : config.catalog_url;
    $('#result-pages').hidden = !state.pages.length;
    const links = $('#page-links');
    if (links.dataset.names !== state.pages.map(page => page.name).join(',')) {
      links.dataset.names = state.pages.map(page => page.name).join(',');
      links.replaceChildren(...state.pages.map(page => { const li = document.createElement('li'), a = document.createElement('a'); a.textContent = page.name + ' ↗'; a.href = page.url; a.target = '_blank'; a.rel = 'noopener'; li.append(a); return li; }));
    }
    clearTimeout(timer);
    if (busy) timer = setTimeout(poll,1000);
  }
  async function poll() {
    try {
      const state = await api('/api/status');
      if (state.status === 'running' || state.status === 'stopping') {
        if (state.kind === 'catalog') form.elements.mode.value = 'local';
        else if (state.kind !== 'category') form.elements.kind.value = state.kind;
        syncKind();
      }
      render(state);
    }
    catch (error) { $('#status-message').textContent = 'Потеряна связь с панелью. Проверьте, запущен ли сервер.'; timer = setTimeout(poll,3000); }
  }
  form.querySelectorAll('[name=mode]').forEach(input => input.addEventListener('change', () => { clearErrors(); syncMode(); }));
  form.querySelectorAll('[name=kind]').forEach(input => input.addEventListener('change', () => { clearErrors(); syncKind(); }));
  $('#movie').addEventListener('input', syncMode);
  $('#list_url').addEventListener('input', () => {
    category = undefined;
    $('#category-result').textContent = '';
    try {
      const page = Number(new URL($('#list_url').value).searchParams.get('page'));
      $('#page').value = Number.isInteger(page) && page > 0 ? page : 1;
    } catch { $('#page').value = 1; }
    syncMode();
  });
  $('#scan-category').addEventListener('click', async () => {
    if (busy) return;
    clearErrors();
    category = undefined;
    categoryRequest = busy = true;
    $('#category-result').textContent = '';
    syncMode();
    try {
      render(await api('/api/start', {mode:'category-preview', list_url:$('#list_url').value.trim()}));
    } catch (error) {
      categoryRequest = busy = false;
      syncMode();
      showError(error);
    }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    clearErrors();
    const listUrl = $('#list_url').value.trim();
    const data = {kind:form.elements.kind.value,mode:form.elements.mode.value,list_url:listUrl,page:$('#page').value,count:$('#count').value,movie:$('#movie').value,force:$('#force').checked};
    if (data.mode === 'list' && data.kind === 'movies') {
      if (!category) return;
      if (!$('#count').checkValidity() || !data.count) {
        return showError({field:'count', message:`Введите число от 1 до ${category.count}.`});
      }
      data.category_id = category.id;
    }
    if (listUrl) data.source = 'custom';
    const oldState = lastState;
    busy = true; syncMode();
    try { render(await api('/api/start',data)); }
    catch (error) { busy = false; syncMode(); if (oldState) render(oldState); showError(error); }
  });
  $('#stop-button').addEventListener('click', async () => { try { render(await api('/api/stop',{})); } catch (error) { showError(error); } });
  $('#force').addEventListener('change',syncMode);
  $('#open-folder').addEventListener('click', async () => { try { await api('/api/open-folder',{}); } catch (error) { showError(error); } });
  async function init() {
    try {
      config = await api('/api/config');
      if (new URLSearchParams(location.search).get('kind') === 'series') {
        form.elements.kind.value = 'series';
        form.elements.mode.value = 'single';
      }
      $('#output-name').textContent = config.output_name;
      $('#open-folder').hidden = !config.local_folders;
      $('#open-catalog').href = config.catalog_url;
      form.querySelectorAll('.field-error').forEach(error => error.setAttribute('role','alert'));
      syncKind();
      await poll();
    } catch (error) { showError(error); }
  }
  init();
})();
