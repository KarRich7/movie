(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const titles = {movies:['Новинки','Скоро в кино'],series:['Новинки','Скоро выйдут'],games:['Новинки','Скоро выйдут']};
  const slots = ['new','soon'];
  const dirty = new Set();
  let state, collections, uploading = false;
  const page = () => $('#collection-page').value;
  const slot = () => $('#collection-slot').value || 'new';
  const key = () => page() + ':' + slot();
  const current = () => collections.pages[page()][slot()];
  const original = item => state.carouselLibrary[page()].find(entry => entry.sourceId === item.sourceId) || {};
  const message = text => { $('#admin-message').textContent=text; $('#admin-error').hidden=true; };
  const error = reason => { $('#admin-message').textContent=''; $('#admin-error').textContent=reason.message || String(reason); $('#admin-error').hidden=false; };
  const note = () => { $('#collection-save-note').textContent=dirty.has(key())?'Есть несохранённые изменения в этой подборке.':'Изменения сохраняются для выбранной подборки.'; };
  const markDirty = () => { dirty.add(key()); note(); };
  const siteUrl = value => {
    if (!value) return '';
    try { const url = new URL(value, location.origin + '/site/'); return /^https?:$/.test(url.protocol) ? url.href : ''; } catch { return ''; }
  };
  const field = (item, index, name, label, placeholder='', limit=140, type='text') => `<div><label for="collection-${name}-${index}">${label}</label><input id="collection-${name}-${index}" data-collection-field="${name}" type="${type}" maxlength="${limit}" value="${escape(item[name] ?? '')}" placeholder="${escape(placeholder)}" ${name==='rating'?'inputmode="decimal"':''} ${name==='year'?'inputmode="numeric"':''} ${name==='title'&&!item.sourceId?'required':''}></div>`;
  const trailersFor = item => Array.isArray(item.trailers) ? item.trailers : (item.trailer || original(item).trailer ? [{title:'',src:item.trailer || original(item).trailer}] : []);
  const editTrailers = item => item.trailers ||= structuredClone(trailersFor(item));
  const trailerEditor = (item,index,title) => {
    const clips=trailersFor(item);
    return `<div class="collection-trailers"><div class="collection-media-heading"><label>Трейлеры</label><span>${clips.length} / 8</span></div><p class="upload-note">Ролики идут в этом порядке перед фотографиями. MP4 — до 300 МБ каждый.</p><div class="collection-trailer-list">${clips.map((clip,i)=>`<div class="collection-trailer" data-trailer-index="${i}"><div class="collection-trailer-heading"><span>Трейлер ${i+1}</span><div><button type="button" data-trailer-move="-1" aria-label="Поднять трейлер ${i+1}" ${i===0?'disabled':''}>↑</button><button type="button" data-trailer-move="1" aria-label="Опустить трейлер ${i+1}" ${i===clips.length-1?'disabled':''}>↓</button><button type="button" data-trailer-remove aria-label="Убрать трейлер ${i+1}">Убрать</button></div></div><label class="sr-only" for="clip-title-${index}-${i}">Название трейлера ${i+1}</label><input id="clip-title-${index}-${i}" data-trailer-field="title" maxlength="100" value="${escape(clip.title)}" placeholder="Название — например, игровой процесс"><label class="sr-only" for="clip-src-${index}-${i}">Файл или ссылка трейлера ${i+1}</label><div class="media-input-row"><input id="clip-src-${index}-${i}" data-trailer-field="src" required value="${escape(clip.src)}" placeholder="Ссылка или путь к MP4"><label class="upload-label">Загрузить MP4<input type="file" data-collection-upload="trailers" accept="video/mp4" aria-label="Загрузить трейлер ${i+1}: ${escape(title)}"></label></div><progress class="upload-progress" max="100" value="0" hidden aria-label="Прогресс загрузки трейлера ${i+1}"></progress></div>`).join('')}</div><button class="collection-add-trailer" type="button" data-trailer-add ${clips.length>=8?'disabled':''}>+ Добавить трейлер</button></div>`;
  };
  const episodes=window.KinoDropSeriesEpisodes.create({list:$('#collection-list'),getItem:card=>current().items[Number(card.dataset.collectionIndex)],original,escape,siteUrl,markDirty,renderItems:()=>renderItems(),isBusy:()=>uploading});
  const renderItems = () => {
    const opened=new Set([...$('#collection-list').querySelectorAll('details[open]')].map(card=>Number(card.dataset.collectionIndex)));
    const items = current().items;
    const available = state.carouselLibrary[page()].filter(entry => !items.some(item => item.sourceId===entry.sourceId));
    $('#collection-item').innerHTML=available.length?available.map(entry => `<option value="${escape(entry.sourceId)}">${escape(entry.title)}${entry.year?' · '+escape(entry.year):''}</option>`).join(''):'<option value="">Всё из каталога уже добавлено</option>';
    $('#collection-add').disabled=!available.length || items.length>=24 || uploading;
    $('#collection-manual').disabled=items.length>=24 || uploading;
    $('#collection-empty').hidden=!!items.length;
    $('#collection-list').innerHTML=items.map((item,index) => {
      const source=original(item), title=item.title || source.title || 'Новая карточка';
      const image=siteUrl(item.image || source.image || source.poster),poster=siteUrl(item.poster || source.poster || item.image);
      return `<details class="collection-editor" data-collection-index="${index}" ${opened.has(index) || index===0 || !item.sourceId && !item.title ? 'open' : ''}><summary class="feature-card-header"><span class="feature-number">${String(index+1).padStart(2,'0')}</span><h3>${escape(title)}</h3><button type="button" data-collection-move="-1" aria-label="Выше: ${escape(title)}" ${index===0?'disabled':''}>↑</button><button type="button" data-collection-move="1" aria-label="Ниже: ${escape(title)}" ${index===items.length-1?'disabled':''}>↓</button><button type="button" class="remove-feature" data-collection-remove aria-label="Убрать: ${escape(title)}">Убрать</button></summary><div class="collection-card-body"><div><div class="collection-preview">${image?`<img src="${escape(image)}" alt="Предпросмотр карточки">`:''}<strong>${escape(title)}</strong></div>${page()==='games'?`<div class="collection-tile-preview"><div>${poster?`<img src="${escape(poster)}" alt="Плашка игры">`:''}</div><span>${escape(title)}</span></div>`:''}<p class="upload-note">${item.sourceId?'Карточка из каталога. Пустые поля используют её данные.':'Карточка анонса. Ссылка необязательна: её можно добавить позже.'}</p></div><div class="collection-card-fields">${field(item,index,'title','Название',source.title || 'Название фильма, сериала или игры')}
      <div class="feature-metadata-fields ${slot()==='soon'?'collection-upcoming-meta':''}">${field(item,index,'year','Год',slot()==='soon'?(item.releaseDate?.slice(0,4)||'2026'):(source.year||'2026'),4)}${field(item,index,'genres','Жанры',source.genres || 'Необязательно',200)}${slot()==='soon'?'':field(item,index,'rating','Оценка / 10',source.rating==null?'Необязательно':String(source.rating),5)}</div>
      <div><label for="collection-image-${index}">${page()==='games'?'Большой фон':'Обложка'}</label><div class="media-input-row"><input id="collection-image-${index}" data-collection-field="image" value="${escape(item.image || '')}" placeholder="${escape(source.image || 'Ссылка или путь к изображению')}"><label class="upload-label">Загрузить обложку<input type="file" data-collection-upload="image" accept="image/jpeg,image/png,image/webp" aria-label="Загрузить обложку: ${escape(title)}"></label></div><p class="upload-note">Горизонтальное изображение 16:9. JPG, PNG, WebP — до 20 МБ.</p><progress class="upload-progress" max="100" value="0" hidden aria-label="Прогресс загрузки"></progress></div>
      ${page()==='games'?`<div><label for="collection-poster-${index}">Обложка плашки игры</label><div class="media-input-row"><input id="collection-poster-${index}" data-collection-field="poster" value="${escape(item.poster || '')}" placeholder="${escape(source.poster || 'Ссылка или путь к изображению')}"><label class="upload-label">Загрузить плашку<input type="file" data-collection-upload="poster" accept="image/jpeg,image/png,image/webp" aria-label="Загрузить плашку: ${escape(title)}"></label></div><p class="upload-note">Квадратное изображение от 256 × 256. Меняет только маленькую плашку переключения игры.</p><progress class="upload-progress" max="100" value="0" hidden aria-label="Прогресс загрузки плашки"></progress></div>${trailerEditor(item,index,title)}`:`<div><label for="collection-trailer-${index}">Трейлер</label><div class="media-input-row"><input id="collection-trailer-${index}" data-collection-field="trailer" value="${escape(item.trailer || '')}" placeholder="${escape(source.trailer || 'assets/trailers/movies/название.mp4')}"><label class="upload-label">Загрузить MP4<input type="file" data-collection-upload="trailer" accept="video/mp4" aria-label="Загрузить трейлер: ${escape(title)}"></label></div><p class="upload-note">MP4 — до 300 МБ. ${page()==='series'?'Запускается по кнопке Play на постере.':'Сначала обложка 3 секунды, затем ролик до конца.'}</p><progress class="upload-progress" max="100" value="0" hidden aria-label="Прогресс загрузки трейлера"></progress></div>`}
      <div class="collection-link-fields">${field(item,index,'releaseDate','Дата выхода','',10,'date')}${field(item,index,'href','Ссылка «Подробнее»',source.href || 'game.html?id=название',2000)}</div>
      ${slot()==='soon'?'<p class="upload-note">Дата запускает обратный отсчёт до 00:00 по Екатеринбургу (UTC+5). Оценки в анонсах не показываются.</p>':''}
      ${field(item,index,'note','Короткий текст','Например: новый сезон или дата премьеры',300)}</div>${page()==='series'?episodes.render(item,index,source):''}</div></details>`;
    }).join('');
    note();
  };
  const render = () => {
    const collection=current();
    $('#collection-site-link').href='/site/'+page()+'.html';
    $('#collection-title').value=collection.title;
    $('#collection-description').value=collection.description || '';
    $('#collection-interval').value=collection.interval || 0;
    $('#collection-enabled').checked=collection.enabled;
    renderItems();
  };
  const renderSlots = () => {
    const previous=slot();
    $('#collection-slot').innerHTML=slots.map((value,index) => `<option value="${value}">${titles[page()][index]}</option>`).join('');
    $('#collection-slot').value=previous;
  };
  const busy = value => {
    uploading=value;
    ['#collection-page','#collection-slot','#collection-save','#collection-title','#collection-description','#collection-interval','#collection-enabled'].forEach(selector => { $(selector).disabled=value; });
    $('#collection-form').querySelectorAll('.collection-editor button,.collection-editor input,.collection-editor select,.collection-editor textarea').forEach(element => { element.disabled=value; });
    $('#collection-add').disabled=value; $('#collection-manual').disabled=value;
  };
  const initialize = data => {
    state=data;
    if (collections) return;
    collections=structuredClone(data.carousels);renderSlots();render();
  };
  addEventListener('kinodrop:admin-state',event => initialize(event.detail));
  if (window.KinoDropAdminState) initialize(window.KinoDropAdminState);
  $('#collection-page').addEventListener('change',() => { renderSlots(); render(); });
  $('#collection-slot').addEventListener('change',render);
  const options={'collection-title':'title','collection-description':'description','collection-interval':'interval','collection-enabled':'enabled'};
  $('#collection-form').addEventListener('input',event => {
    const name=options[event.target.id];
    if (name) { current()[name]=name==='enabled'?event.target.checked:name==='interval'?Number(event.target.value):event.target.value;markDirty(); }
    const clipField=event.target.dataset.trailerField;
    if(clipField){const card=event.target.closest('[data-collection-index]'),item=current().items[Number(card.dataset.collectionIndex)];editTrailers(item)[Number(event.target.closest('[data-trailer-index]').dataset.trailerIndex)][clipField]=event.target.value;markDirty();return;}
    const field=event.target.dataset.collectionField;if (!field) return;
    const card=event.target.closest('[data-collection-index]'),item=current().items[Number(card.dataset.collectionIndex)];
    item[field]=event.target.value;markDirty();
    if (field==='title') { const title=item.title || original(item).title || 'Новая карточка';card.querySelector('h3').textContent=title;card.querySelector('.collection-preview strong').textContent=title;const caption=card.querySelector('.collection-tile-preview span');if(caption)caption.textContent=title; }
  });
  $('#collection-list').addEventListener('change',event => {
    const field=event.target.dataset.collectionField;if(!['image','poster'].includes(field))return;
    const card=event.target.closest('[data-collection-index]'),item=current().items[Number(card.dataset.collectionIndex)],source=original(item);
    const update=(selector,url)=>{const host=card.querySelector(selector);if(!host)return;let element=host.querySelector('img');if(!element&&url){element=document.createElement('img');element.alt=selector.includes('tile')?'Плашка игры':'Предпросмотр карточки';host.prepend(element);}if(element){if(url)element.src=url;else element.remove();}};
    update('.collection-preview',siteUrl(item.image || source.image || source.poster));
    update('.collection-tile-preview>div',siteUrl(item.poster || source.poster || item.image));
  });
  $('#collection-list').addEventListener('click',event=>{
    const button=event.target.closest('[data-trailer-add],[data-trailer-move],[data-trailer-remove]');if(!button||uploading)return;
    event.preventDefault();const cardIndex=Number(button.closest('[data-collection-index]').dataset.collectionIndex),item=current().items[cardIndex],clips=editTrailers(item);
    let target=0;
    if(button.hasAttribute('data-trailer-add')){if(clips.length>=8)return;clips.push({title:'',src:''});target=clips.length-1;}
    else{const index=Number(button.closest('[data-trailer-index]').dataset.trailerIndex);target=index;if(button.hasAttribute('data-trailer-remove'))clips.splice(index,1);else{const next=index+Number(button.dataset.trailerMove);if(next<0||next>=clips.length)return;[clips[index],clips[next]]=[clips[next],clips[index]];target=next;}}
    markDirty();renderItems();const card=$('#collection-list').children[cardIndex];card.open=true;(card.querySelector(`[data-trailer-index="${Math.min(target,clips.length-1)}"] input`)||card.querySelector('[data-trailer-add]')).focus({preventScroll:true});
  });
  $('#collection-add').addEventListener('click',() => {
    const id=$('#collection-item').value;if (!id || current().items.length>=24 || uploading) return;
    current().items.push({sourceId:id});markDirty();renderItems();
  });
  $('#collection-manual').addEventListener('click',() => {
    if (current().items.length>=24 || uploading) return;
    current().items.push({sourceId:'',title:''});markDirty();renderItems();
    $('#collection-list').lastElementChild.querySelector('[data-collection-field=title]').focus();
  });
  $('#collection-list').addEventListener('click',event => {
    const button=event.target.closest('[data-collection-move],[data-collection-remove]');if (!button || uploading) return;
    event.preventDefault();
    const items=current().items,index=Number(button.closest('[data-collection-index]').dataset.collectionIndex);
    if (button.hasAttribute('data-collection-remove')) items.splice(index,1);
    else { const next=index+Number(button.dataset.collectionMove);if (next<0 || next>=items.length) return;[items[index],items[next]]=[items[next],items[index]]; }
    markDirty();renderItems();
    const card=$('#collection-list').children[Math.min(index,items.length-1)];if (card) card.querySelector('button:not(:disabled)').focus();else $('#collection-manual').focus();
  });
  $('#collection-list').addEventListener('change',async event => {
    const input=event.target;if (!input.hasAttribute('data-collection-upload') || !input.files[0] || uploading) return;
    const kind=input.dataset.collectionUpload,isTrailer=['trailer','trailers'].includes(kind),limit=isTrailer?300:20;const file=input.files[0];if(file.size>limit*1024*1024){error(new Error('Файл должен быть меньше '+limit+' МБ.'));input.value='';return;}
    const card=input.closest('[data-collection-index]'), item=current().items[Number(card.dataset.collectionIndex)],progress=input.closest('.media-input-row').parentElement.querySelector('progress');
    busy(true);progress.hidden=false;message('Загружаем '+file.name+'…');
    try {
      const data=await new Promise((resolve,reject) => {
        const xhr=new XMLHttpRequest();xhr.open('POST','/admin/api/admin/upload?'+new URLSearchParams({kind:isTrailer?'trailer':'poster',filename:file.name}));xhr.setRequestHeader('Content-Type',file.type || 'application/octet-stream');
        xhr.upload.onprogress=event => { if (event.lengthComputable) progress.value=event.loaded/event.total*100; };
        xhr.onerror=() => reject(new Error('Загрузка прервалась. Повторите ещё раз.'));
        xhr.onload=() => { try { const data=JSON.parse(xhr.responseText);xhr.status<300?resolve(data):reject(new Error(data.message)); } catch { reject(new Error('Не удалось прочитать ответ редактора.')); } };xhr.send(file);
      });
      const path=state.uploadPrefix+data.path;if(kind==='episode-image')episodes.assignImage(input,path);else if(kind==='trailers'){const clip=editTrailers(item)[Number(input.closest('[data-trailer-index]').dataset.trailerIndex)];clip.src=path;if(!clip.title)clip.title=file.name.replace(/\.mp4$/i,'').slice(0,100);}else item[kind]=path;markDirty();message('Файл загружен. Сохраните подборку.');
    } catch (reason) { error(reason); } finally { busy(false);renderItems(); }
  });
  $('#collection-form').addEventListener('submit',async event => {
    event.preventDefault();if (uploading) return;
    const savedKey=key();busy(true);
    try {
      const response=await fetch('/admin/api/admin/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'carousel',page:page(),slot:slot(),carousel:current()})});
      const data=await response.json();if (!response.ok) throw new Error(data.message || 'Не удалось сохранить подборку.');
      state=data;collections.pages[page()][slot()]=structuredClone(data.carousels.pages[page()][slot()]);dirty.delete(savedKey);message('Подборка сохранена. Обновите страницу сайта или вернитесь на её вкладку.');
    } catch (reason) { error(reason); } finally { busy(false);render(); }
  });
  addEventListener('beforeunload',event => { if (dirty.size || uploading) { event.preventDefault();event.returnValue=''; } });
})();
