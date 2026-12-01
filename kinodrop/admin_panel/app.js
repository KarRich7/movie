(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let state, selected, tags = [], featured = [], tagDirty = false, featureDirty = false, uploads = 0;
  const message = text => { $('#admin-message').textContent = text; $('#admin-error').hidden = true; };
  const error = reason => { $('#admin-message').textContent = ''; $('#admin-error').textContent = reason.message || String(reason); $('#admin-error').hidden = false; };
  const request = async (path, body) => {
    const response = await fetch(path, body ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)} : {cache:'no-store'});
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Не удалось сохранить изменения.');
    return data;
  };
  const movie = id => state.movies.find(item => item.id === id);
  let tagKind='movies';
  const tagItems=()=>tagKind==='series'?(state.series||[]):state.movies;
  const tagItem=id=>tagItems().find(item=>item.id===id);
  const mediaUrl = value => /^https?:/.test(value) ? value : value ? state.mediaPrefix + value : '';
  const featureMeta = item => {
    const film = movie(item.film_id), rating = item.rating === '' || item.rating == null ? film.rating : item.rating;
    return [item.year || film.year, item.genres || film.genres, rating == null ? '' : `${rating} / 10`].filter(Boolean).join(' · ');
  };
  const metadataFields = (item, film, index) => `<div class="feature-metadata-fields">
    <div><label for="year-${index}">Год</label><input id="year-${index}" data-feature-field="year" inputmode="numeric" maxlength="4" value="${escape(item.year || film.year)}" placeholder="${escape(film.year)}" aria-describedby="metadata-note-${index}"></div>
    <div><label for="genres-${index}">Жанр</label><input id="genres-${index}" data-feature-field="genres" maxlength="200" value="${escape(item.genres || film.genres)}" placeholder="${escape(film.genres)}" aria-describedby="metadata-note-${index}"></div>
    <div><label for="rating-${index}">Оценка / 10</label><input id="rating-${index}" data-feature-field="rating" inputmode="decimal" maxlength="5" value="${escape(item.rating === '' || item.rating == null ? film.rating ?? '' : item.rating)}" placeholder="${escape(film.rating ?? '0–10')}" aria-describedby="metadata-note-${index}"></div>
    <p id="metadata-note-${index}" class="upload-note">Пустое поле — данные выбранного фильма. Изменения действуют только в карусели.</p>
  </div>`;
  const renderMovies = () => {
    const query = $('#movie-search').value.toLocaleLowerCase('ru').replace(/ё/g,'е');
    const found = tagItems().filter(item => (item.title + ' ' + item.id).toLocaleLowerCase('ru').replace(/ё/g,'е').includes(query));
    $('#movie-list').innerHTML = found.length ? found.map(item => `<button type="button" class="movie-choice" data-movie="${item.id}" aria-pressed="${selected === item.id}"><img src="${escape(item.posterUrl)}" alt="" loading="lazy"><span><strong>${escape(item.title)}</strong><span>${escape(item.year)} · ${item.id}</span></span></button>`).join('') : '<p class="muted">Фильм не найден.</p>';
    $('#movie-count').textContent = state.movies.length+(state.series?.length||0);
    $('#no-movies').hidden = !!tagItems().length;
    if(!found.length)$('#movie-list').innerHTML='<p class="muted">'+(tagKind==='series'?'Сериал не найден.':'Фильм не найден.')+'</p>';
  };
  const renderTags = () => {
    $('#tag-chips').innerHTML = tags.length ? tags.map((tag,index) => `<span class="tag-chip">${escape(tag)}<button type="button" data-remove-tag="${index}" aria-label="Удалить тег: ${escape(tag)}">×</button></span>`).join('') : '<p class="muted">Пока нет тегов.</p>';
    $('#tag-save-note').textContent = tagDirty ? 'Есть несохранённые теги.' : 'Правки сохраняются отдельно от парсинга.';
  };
  const selectMovie = id => {
    if (tagDirty && !confirm('Перейти к другой странице без сохранения тегов?')) return;
    selected = id; tags = [...tagItem(id).tags]; tagDirty = false;
    const item=tagItem(id),series=tagKind==='series';
    $('#tag-editor').hidden = false; $('#selected-title').textContent = item.title;
    $('#selected-poster').src = item.posterUrl; $('#selected-poster').alt = 'Постер: ' + item.title;
    $('#selected-meta').textContent = [item.year, item.genres].filter(Boolean).join(' · ');
    $('#selected-link').href = item.href; $('#selected-link').textContent=series?'Открыть страницу сериала ↗':'Открыть страницу фильма ↗';$('#tag-input').value = '';
    $('#tag-editor-label').textContent=series?'ТЕГИ СЕРИАЛА':'ТЕГИ ФИЛЬМА';$('#tag-chips').setAttribute('aria-label',series?'Теги сериала':'Теги фильма');
    $('#tag-form .hint').textContent='До 30 тегов. Жанры сохраняются отдельно от тегов.';
    renderMovies(); renderTags();
  };
  const addTag = () => {
    const tag = $('#tag-input').value.trim().replace(/\s+/g,' ');
    if (!tag) { $('#tag-input').focus(); return; }
    if (tags.length >= 30) { error(new Error('Можно добавить до 30 тегов.')); return; }
    if (!tags.some(item => item.toLocaleLowerCase('ru').replace(/ё/g,'е') === tag.toLocaleLowerCase('ru').replace(/ё/g,'е'))) { tags.push(tag); tagDirty = true; }
    $('#tag-input').value = ''; renderTags(); $('#tag-input').focus();
  };
  const renderFeatured = () => {
    const available = state.movies.filter(item => !featured.some(entry => entry.film_id === item.id));
    $('#feature-movie').innerHTML = available.map(item => `<option value="${item.id}">${escape(item.title)}</option>`).join('');
    $('#add-feature').disabled = !available.length || featured.length >= 12 || uploads > 0;
    $('#feature-empty').hidden = featured.length > 0;
    $('#feature-save-note').textContent = featureDirty ? 'Есть несохранённые изменения. После сохранения обновите movies.html.' : 'Все поля карточки меняются только в витрине.';
    $('#feature-list').innerHTML = featured.map((item,index) => {
      const film = movie(item.film_id);
      return `<article class="feature-editor" data-feature-index="${index}"><div class="feature-card-header"><span class="feature-number">${String(index+1).padStart(2,'0')}</span><h3>${escape(film.title)}</h3><button type="button" data-feature-move="-1" aria-label="Выше: ${escape(film.title)}" ${index===0?'disabled':''}>↑</button><button type="button" data-feature-move="1" aria-label="Ниже: ${escape(film.title)}" ${index===featured.length-1?'disabled':''}>↓</button><button type="button" class="remove-feature" data-feature-remove aria-label="Убрать из витрины: ${escape(film.title)}">Убрать</button></div><div class="feature-fields"><div class="feature-preview"><img class="feature-cover" src="${escape(mediaUrl(item.poster) || film.coverUrl || film.posterUrl)}" alt="Предпросмотр обложки"><div class="feature-preview-copy"><strong>${escape(item.headline || film.title)}</strong><p class="feature-preview-meta">${escape(featureMeta(item))}</p><p class="feature-preview-description">${escape(item.text)}</p></div></div><div class="feature-form-fields"><div><label for="headline-${index}">Заголовок</label><input id="headline-${index}" data-feature-field="headline" maxlength="140" value="${escape(item.headline)}" placeholder="${escape(film.title)}"></div>${metadataFields(item,film,index)}<div><label for="text-${index}">Текст под заголовком</label><textarea id="text-${index}" data-feature-field="text" maxlength="600" placeholder="Что хочется сказать об этом фильме?">${escape(item.text)}</textarea></div>${['poster','trailer'].map(kind => `<div><label for="${kind}-${index}">${kind==='poster'?'Обложка витрины':'Трейлер'}</label><div class="media-input-row"><input id="${kind}-${index}" data-feature-field="${kind}" value="${escape(item[kind])}" placeholder="${kind==='poster'?'Ссылка или загруженная обложка':'Ссылка или загруженный MP4'}"><label class="upload-label">Загрузить ${kind==='poster'?'обложку':'трейлер'}<input type="file" data-upload="${kind}" accept="${kind==='poster'?'image/jpeg,image/png,image/webp':'video/mp4'}" aria-label="Загрузить ${kind==='poster'?'обложку':'трейлер'} для ${escape(film.title)}"></label></div><p class="upload-note">${kind==='poster'?'Лучше горизонтальная обложка 16:9. JPG, PNG, WebP — до 20 МБ.':'MP4 — до 300 МБ. Если поле пустое, используем трейлер фильма.'}</p><progress class="upload-progress" max="100" value="0" hidden aria-label="Прогресс загрузки"></progress></div>`).join('')}</div></div></article>`;
    }).join('');
  };
  const markFeatureDirty = () => { featureDirty = true; $('#feature-save-note').textContent = 'Есть несохранённые изменения. После сохранения обновите movies.html.'; };
  const upload = (file, kind, progress) => new Promise((resolve,reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/admin/api/admin/upload?' + new URLSearchParams({kind,filename:file.name}));
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.upload.onprogress = event => { if (event.lengthComputable) progress.value = event.loaded / event.total * 100; };
    xhr.onerror = () => reject(new Error('Загрузка прервалась. Повторите ещё раз.'));
    xhr.onload = () => { try { const data = JSON.parse(xhr.responseText); xhr.status < 300 ? resolve(data) : reject(new Error(data.message)); } catch { reject(new Error('Не удалось прочитать ответ при загрузке.')); } };
    xhr.send(file);
  });
  const tabButtons = [...document.querySelectorAll('[role=tab]:not([hidden])')];
  const chooseTab = button => {
    tabButtons.forEach(tab => { const active = tab === button; tab.setAttribute('aria-selected',String(active)); tab.tabIndex = active ? 0 : -1; $('#' + tab.getAttribute('aria-controls')).hidden = !active; });
  };
  const catalogForm = $('#catalog-page-form');
  const catalogKind = $('#catalog-page-kind');
  function showCatalogSettings() {
    const page = catalogKind.value;
    const settings = state?.carousels?.catalogPages?.[page];
    if (!settings) return;
    $('#catalog-page-title').value = settings.title;
    $('#catalog-page-intro').value = settings.intro;
    $('#catalog-page-showcase').checked = settings.showcase;
    $('#catalog-page-preview').href = `/site/${page}.html`;
    $('#catalog-page-save').disabled = false;
  }
  catalogKind.addEventListener('change', showCatalogSettings);
  catalogForm.addEventListener('submit',async event => {
    event.preventDefault();
    const button = $('#catalog-page-save'), note = $('#catalog-save-note');
    button.disabled = true;
    catalogKind.disabled = true;
    try {
      state = await request('/admin/api/admin/save',{action:'catalog-page',page:catalogKind.value,settings:{
        title:$('#catalog-page-title').value, intro:$('#catalog-page-intro').value, showcase:$('#catalog-page-showcase').checked,
      }});
      showCatalogSettings();
      note.textContent = 'Настройки страницы сохранены.';
    } catch (reason) { note.textContent = reason.message; }
    finally { button.disabled = false; catalogKind.disabled = false; }
  });
  addEventListener('message', event => {
    const frame = $('#parser-frame');
    if (event.origin === location.origin && event.source === frame.contentWindow && Number.isFinite(event.data?.parserHeight)) {
      frame.style.height = Math.min(1600, Math.max(570,event.data.parserHeight)) + 'px';
    }
  });
  tabButtons.forEach((button,index) => {
    button.addEventListener('click',() => chooseTab(button));
    button.addEventListener('keydown',event => { if (['ArrowRight','ArrowLeft','Home','End'].includes(event.key)) { event.preventDefault(); const next = event.key==='Home'?0:event.key==='End'?tabButtons.length-1:(index+(event.key==='ArrowRight'?1:-1)+tabButtons.length)%tabButtons.length; chooseTab(tabButtons[next]); tabButtons[next].focus(); } });
  });
  $('#movie-search').addEventListener('input',renderMovies);
  $('#tags-tab').firstChild.textContent='Теги фильмов и сериалов ';
  $('#tag-kind').addEventListener('change',()=>{
    if(tagDirty&&!confirm('Переключить тип без сохранения тегов?')){$('#tag-kind').value=tagKind;return;}
    tagKind=$('#tag-kind').value;selected=null;tagDirty=false;$('#movie-search').value='';$('#tag-editor').hidden=true;
    const series=tagKind==='series';$('#tag-search-label').textContent=series?'Найти сериал':'Найти фильм';$('#tag-list-label').textContent=series?'СОХРАНЁННЫЕ СЕРИАЛЫ':'СОХРАНЁННЫЕ ФИЛЬМЫ';$('#movie-list').setAttribute('aria-label',series?'Выбрать сериал':'Выбрать фильм');
    $('#no-movies').innerHTML=series?'Сначала добавьте сериал через <a href="/?kind=series">парсер</a>.':'Сначала добавьте фильм через <a href="/">парсер</a>.';
    renderMovies();if(tagItems().length)selectMovie(tagItems()[0].id);
  });
  $('#movie-list').addEventListener('click',event => { const button = event.target.closest('[data-movie]'); if (button) selectMovie(button.dataset.movie); });
  $('#add-tag').addEventListener('click',addTag);
  $('#tag-input').addEventListener('keydown',event => { if (event.key==='Enter') { event.preventDefault(); addTag(); } });
  $('#tag-chips').addEventListener('click',event => { const button = event.target.closest('[data-remove-tag]'); if (button) { tags.splice(Number(button.dataset.removeTag),1); tagDirty = true; renderTags(); $('#tag-input').focus(); } });
  $('#tag-form').addEventListener('submit',async event => {
    event.preventDefault(); $('#save-tags').disabled = true;
    try { if ($('#tag-input').value.trim()) addTag(); state = await request('/admin/api/admin/save',{action:'tags',kind:tagKind,...(tagKind==='series'?{series_id:selected}:{film_id:selected}),tags});tags=[...tagItem(selected).tags];tagDirty = false; renderTags(); message('Теги сохранены. Страница '+(tagKind==='series'?'сериала':'фильма')+' обновлена.'); }
    catch(reason) { error(reason); } finally { $('#save-tags').disabled = false; }
  });
  $('#add-feature').addEventListener('click',() => { const id = $('#feature-movie').value; if (!id || featured.length>=12) return; featured.push({film_id:id,headline:'',text:'',poster:'',trailer:''}); markFeatureDirty(); renderFeatured(); });
  $('#feature-list').addEventListener('input',event => {
    const field = event.target.dataset.featureField; if (!field) return;
    const card = event.target.closest('[data-feature-index]'), item = featured[Number(card.dataset.featureIndex)]; item[field] = event.target.value; markFeatureDirty();
    if (field==='headline') card.querySelector('.feature-preview-copy strong').textContent = item.headline || movie(item.film_id).title;
    if (field==='text') card.querySelector('.feature-preview-description').textContent = item.text;
    if (['year','genres','rating'].includes(field)) card.querySelector('.feature-preview-meta').textContent = featureMeta(item);
  });
  $('#feature-list').addEventListener('change',event => { if (event.target.dataset.featureField==='poster') { const card = event.target.closest('[data-feature-index]'); card.querySelector('.feature-cover').src = mediaUrl(event.target.value) || movie(featured[Number(card.dataset.featureIndex)].film_id).coverUrl; } });
  $('#feature-list').addEventListener('click',event => {
    const button = event.target.closest('[data-feature-move],[data-feature-remove]'); if (!button || uploads) return;
    const index = Number(button.closest('[data-feature-index]').dataset.featureIndex);
    if (button.hasAttribute('data-feature-remove')) featured.splice(index,1);
    else { const next = index + Number(button.dataset.featureMove); if (next<0 || next>=featured.length) return; [featured[index],featured[next]] = [featured[next],featured[index]]; }
    markFeatureDirty(); renderFeatured();
  });
  $('#feature-list').addEventListener('change',async event => {
    const input = event.target, kind = input.dataset.upload; if (!kind || !input.files[0]) return;
    const file = input.files[0], card = input.closest('[data-feature-index]'), item = featured[Number(card.dataset.featureIndex)], progress = input.closest('.media-input-row').parentElement.querySelector('progress');
    if (file.size > (kind==='poster'?20:300)*1024*1024) { error(new Error(kind==='poster'?'Обложка должна быть меньше 20 МБ.':'Трейлер должен быть меньше 300 МБ.')); input.value=''; return; }
    uploads++; input.disabled = true; $('#save-featured').disabled = true; progress.hidden = false; message('Загружаем ' + file.name + '…');
    try { const data = await upload(file,kind,progress); item[kind] = data.path; markFeatureDirty(); message('Файл загружен. Сохраните витрину, чтобы опубликовать его.'); }
    catch(reason) { error(reason); } finally { uploads--; $('#save-featured').disabled = uploads>0; renderFeatured(); }
  });
  $('#save-featured').addEventListener('click',async () => {
    if (uploads) return; $('#save-featured').disabled = true;
    try { state = await request('/admin/api/admin/save',{action:'featured',featured}); featureDirty = false; renderFeatured(); message('Витрина сохранена. Обновите movies.html через Ctrl+R.'); }
    catch(reason) { error(reason); } finally { $('#save-featured').disabled = false; }
  });
  addEventListener('beforeunload',event => { if (tagDirty || featureDirty || uploads) { event.preventDefault(); event.returnValue=''; } });
  request('/admin/api/admin/state').then(data => {
    state = data;
    window.KinoDropAdminState = data;
    dispatchEvent(new CustomEvent('kinodrop:admin-state',{detail:data}));
    featured = data.featured || [...state.movies].sort((a,b) => (b.id==='258687')-(a.id==='258687')).slice(0,3).map(item => ({film_id:item.id,headline:'',text:'',poster:'',trailer:''}));
    renderMovies(); renderFeatured(); if (state.movies.length) selectMovie(state.movies[0].id);
    showCatalogSettings();
  }).catch(() => error(new Error('Не удалось подключиться к редактору. Запустите start.cmd в папке admin_panel.')));
})();
