/* Season and episode fields inside the discovery collection constructor. */
(() => {
  'use strict';
  window.KinoDropSeriesEpisodes = {create({list,getItem,original,escape,siteUrl,markDirty,renderItems,isBusy}) {
    const views=new WeakMap();
    const view=item=>{if(!views.has(item))views.set(item,{season:Math.max(0,(item.seasons?.length||1)-1),open:0});return views.get(item);};
    const context=element=>{
      const card=element.closest('[data-collection-index]'),item=getItem(card);
      const selected=view(item),season=item.seasons?.[selected.season];
      const row=element.closest('[data-episode-index]'),index=row?Number(row.dataset.episodeIndex):-1;
      return {card,item,selected,season,row,index,episode:season?.episodes[index]};
    };
    const input=(id,name,label,value,attrs='')=>`<div><label for="${id}">${label}</label><input id="${id}" data-episode-field="${name}" value="${escape(value??'')}" ${attrs}></div>`;
    const render=(item,cardIndex,source)=>{
      const manual=Array.isArray(item.seasons),rows=source.episodes||[],count=manual?item.seasons.reduce((sum,s)=>sum+s.episodes.length,0):rows.length;
      const seasons=manual?item.seasons.length:new Set(rows.map(e=>e.season)).size;
      let content=`<div class="episode-editor-intro"><h4>Сезоны и серии</h4><span>${seasons} сез. · ${count} сер.</span></div>`;
      if(!manual)return `<section class="episode-editor">${content}<p class="upload-note">${rows.length?'Данные из каталога заполнят график на главной. Их можно дополнить или исправить.':'Добавьте серии, чтобы на главной появились график оценок и карточка эпизода.'}</p><button type="button" class="secondary episode-editor-start" data-episode-action="edit">${rows.length?'Редактировать сезоны и серии':'Добавить сезоны и серии'}</button></section>`;
      const selected=view(item);selected.season=Math.max(0,Math.min(selected.season,item.seasons.length-1));
      const season=item.seasons[selected.season];
      content+=`<p class="upload-note">На главной показывается последний сезон. Пустая оценка означает «без оценки». Серии с будущей датой появятся после выхода; неизвестную дату можно оставить пустой.</p><div class="episode-source-field"><label for="episode-source-${cardIndex}">Источник оценок</label><input id="episode-source-${cardIndex}" data-episode-source maxlength="80" value="${escape(item.episodeSource||'')}" placeholder="Оценки редакции, IMDb, Кинопоиск…"></div><div class="episode-editor-toolbar"><div><label for="episode-season-${cardIndex}">Сезон</label><select id="episode-season-${cardIndex}" data-episode-season-select ${season?'':'disabled'}>${item.seasons.map((s,i)=>`<option value="${i}" ${i===selected.season?'selected':''}>Сезон ${escape(s.number)}</option>`).join('')}</select></div><button type="button" class="secondary" data-episode-action="add-season" ${item.seasons.length>=30?'disabled':''}>+ Сезон</button></div>`;
      if(season){
        content+=`<div class="episode-season-meta"><div><label for="episode-season-number-${cardIndex}">Номер сезона</label><input id="episode-season-number-${cardIndex}" data-episode-season-number type="number" min="1" max="999" required value="${escape(season.number)}"></div><button type="button" class="episode-editor-remove" data-episode-action="remove-season">Удалить сезон</button></div><div class="episode-editor-list">${season.episodes.map((e,i)=>{
          const id=`episode-${cardIndex}-${selected.season}-${i}`,image=siteUrl(e.image);
          return `<details class="episode-editor-row" data-episode-index="${i}" ${selected.open===i?'open':''}><summary><span class="episode-editor-number">${escape(e.number)}</span><span class="episode-editor-name">${escape(e.name||'Новая серия')}</span><span class="episode-editor-score">${e.rating==null||e.rating===''?'Без оценки':escape(e.rating)+' / 10'}</span></summary><div class="episode-editor-fields">${input(id+'-name','name','Название серии',e.name,'maxlength="160" placeholder="Например: Первая встреча"')}<div class="episode-editor-grid">${input(id+'-number','number','Номер серии',e.number,'type="number" min="1" max="9999" required')}${input(id+'-date','airdate','Дата выхода',e.airdate,'type="date"')}${input(id+'-rating','rating','Оценка / 10',e.rating,'inputmode="decimal" maxlength="5" placeholder="Без оценки"')}${input(id+'-runtime','runtime','Длительность, мин',e.runtime,'type="number" min="1" max="600" placeholder="Необязательно"')}</div><div><label for="${id}-image">Кадр из серии</label><div class="media-input-row"><input id="${id}-image" data-episode-field="image" value="${escape(e.image||'')}" placeholder="Ссылка или путь к изображению"><label class="upload-label">Загрузить кадр<input type="file" data-collection-upload="episode-image" accept="image/jpeg,image/png,image/webp" aria-label="Загрузить кадр серии ${escape(e.number)}"></label></div><progress class="upload-progress" max="100" value="0" hidden aria-label="Загрузка кадра серии"></progress>${image?`<img class="episode-editor-still" src="${escape(image)}" alt="Кадр серии ${escape(e.number)}" loading="lazy">`:''}<p class="upload-note">Горизонтальный кадр. JPG, PNG, WebP — до 20 МБ. Без кадра используется постер сериала.</p></div><div><label for="${id}-synopsis">Описание серии</label><textarea id="${id}-synopsis" data-episode-field="synopsis" maxlength="2000" rows="3" placeholder="Коротко о событиях эпизода">${escape(e.synopsis||'')}</textarea></div>${input(id+'-url','url','Ссылка на эпизод',e.url,'placeholder="Необязательно"')}<button type="button" class="episode-editor-remove" data-episode-action="remove-episode">Удалить серию</button></div></details>`;
        }).join('')}</div><button type="button" class="secondary episode-add-row" data-episode-action="add-episode" ${season.episodes.length>=200||count>=1000?'disabled':''}>+ Добавить серию</button>`;
      }
      content+=`<button type="button" class="episode-editor-reset" data-episode-action="catalog">${rows.length?'Вернуть данные каталога':'Убрать ручные данные серий'}</button>`;
      return `<section class="episode-editor">${content}</section>`;
    };
    list.addEventListener('input',event=>{
      const el=event.target;
      if(!el.matches('[data-episode-field],[data-episode-source],[data-episode-season-number]'))return;
      const {item,season,episode,row,selected,card}=context(el);
      if(el.hasAttribute('data-episode-source'))item.episodeSource=el.value;
      else if(el.hasAttribute('data-episode-season-number')){
        season.number=el.value===''?'':Number(el.value);
        card.querySelector(`[data-episode-season-select] option[value="${selected.season}"]`).textContent='Сезон '+el.value;
      }else{
        const field=el.dataset.episodeField;episode[field]=['number','runtime'].includes(field)?el.value===''?'':Number(el.value):el.value;
        row.querySelector('.episode-editor-name').textContent=episode.name||'Новая серия';
        row.querySelector('.episode-editor-number').textContent=episode.number;
        row.querySelector('.episode-editor-score').textContent=episode.rating==null||episode.rating===''?'Без оценки':episode.rating+' / 10';
      }
      markDirty();
    });
    list.addEventListener('change',event=>{
      const el=event.target;
      if(el.hasAttribute('data-episode-season-select')){const {item}=context(el);view(item).season=Number(el.value);view(item).open=0;renderItems();}
      if(el.dataset.episodeField==='image'){
        const {row,episode}=context(el),url=siteUrl(episode.image);let image=row.querySelector('.episode-editor-still');
        if(!image&&url){image=document.createElement('img');image.className='episode-editor-still';image.alt='Кадр серии';el.closest('.media-input-row').after(image);}
        if(image){if(url)image.src=url;else image.remove();}
      }
    });
    list.addEventListener('toggle',event=>{
      if(!event.target.matches('[data-episode-index]'))return;
      const {selected,index}=context(event.target);if(event.target.open)selected.open=index;else if(selected.open===index)selected.open=null;
    },true);
    list.addEventListener('click',event=>{
      const button=event.target.closest('[data-episode-action]');if(!button||isBusy())return;
      event.preventDefault();const {item,selected,season,index,card}=context(button),action=button.dataset.episodeAction,cardIndex=card.dataset.collectionIndex;
      if(action==='edit'){
        const groups=new Map();for(const e of original(item).episodes||[]){if(!groups.has(e.season))groups.set(e.season,[]);groups.get(e.season).push({number:e.number,name:e.name||'',airdate:e.airdate||'',rating:e.rating??'',runtime:e.runtime??'',image:e.image||'',url:e.url||'',synopsis:(e.synopsis||'').slice(0,2000)});}
        item.seasons=[...groups].sort((a,b)=>a[0]-b[0]).map(([number,episodes])=>({number,episodes}));
        if(!item.seasons.length)item.seasons=[{number:1,episodes:[]}];
        item.episodeSource=original(item).episodeSource||'Оценки редакции';selected.season=item.seasons.length-1;selected.open=0;
      }else if(action==='catalog'){delete item.seasons;delete item.episodeKey;delete item.episodeSource;views.delete(item);}
      else if(action==='add-season'){if(item.seasons.length>=30)return;item.seasons.push({number:Math.max(0,...item.seasons.map(s=>Number(s.number)||0))+1,episodes:[]});selected.season=item.seasons.length-1;selected.open=0;}
      else if(action==='remove-season'){item.seasons.splice(selected.season,1);selected.season=Math.max(0,selected.season-1);selected.open=0;}
      else if(action==='add-episode'){
        if(!season||season.episodes.length>=200||item.seasons.reduce((n,s)=>n+s.episodes.length,0)>=1000)return;
        season.episodes.push({number:Math.max(0,...season.episodes.map(e=>Number(e.number)||0))+1,name:'',airdate:'',rating:'',runtime:'',image:'',url:'',synopsis:''});selected.open=season.episodes.length-1;
      }else if(action==='remove-episode'){season.episodes.splice(index,1);selected.open=Math.max(0,index-1);}
      markDirty();renderItems();
      const next=list.querySelector(`[data-collection-index="${cardIndex}"]`);next.open=true;
      const focus=action==='add-episode'?next.querySelector(`[data-episode-index="${selected.open}"] input`):next.querySelector('[data-episode-season-select]:not(:disabled),[data-episode-action="edit"],[data-episode-action="add-season"]');
      focus?.focus({preventScroll:true});
    });
    return {render,assignImage(input,path){context(input).episode.image=path;}};
  }};
})();
