(() => {
  'use strict';
  const base = new URL('.', document.currentScript.src);
  const source = new URL('страница с оцениванием фильмов/carousels.json', base);
  const snapshot = new URL('carousels-data.js', source);
  const host = document.querySelector('[data-collection-page]');
  if (!host) return;
  const page = host.dataset.collectionPage, slots = ['new','soon'], listeners = new Set();
  const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const url = value => {
    if (!value) return '';
    try { const link = new URL(value,base); return /^https?:$/.test(link.protocol) || link.protocol===base.protocol && link.origin===base.origin ? link.href : ''; } catch { return ''; }
  };
  let selected='new', collections={}, signature='', activeSignature='', pending, lastRequest=0;
  const active = () => collections[selected]?{...collections[selected],slot:selected,
    items:collections[selected].items.map(item=>({...item,upcoming:selected==='soon',rating:selected==='soon'?null:item.rating}))}:null;
  const notify = () => {
    const collection=collections[selected];if (!collection) return;
    const next=JSON.stringify([selected,collection]);if (next===activeSignature) return;
    activeSignature=next;listeners.forEach(listener=>listener(active()));
  };
  const select = slot => {
    if (!slots.includes(slot)||!collections[slot]?.enabled) return;
    selected=slot;
    host.querySelectorAll('[role=tab]').forEach(tab=>{const active=tab.dataset.slot===slot;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;});
    document.querySelector('#collection-hero')?.setAttribute('aria-labelledby',`collection-${slot}-tab`);
    notify();
  };
  const render = () => {
    const visible=slots.filter(slot=>collections[slot]?.enabled);
    host.hidden=!visible.length;
    if (!visible.length) { selected='new';notify();return; }
    if (!visible.includes(selected)) selected=visible[0];
    host.innerHTML=`<div class="kd-collection-tabs" role="tablist" aria-label="Подборка в большой карусели">${visible.map(slot=>`<button type="button" class="kd-collection-tab" role="tab" data-slot="${slot}" id="collection-${slot}-tab" aria-controls="collection-hero" aria-selected="${selected===slot}" tabindex="${selected===slot?0:-1}">${escape(collections[slot].title)}</button>`).join('')}</div>`;
    const hero=document.querySelector('.discover-feature,.episode-feature,.console-hub');
    hero.id='collection-hero';hero.setAttribute('role','tabpanel');
    select(selected);
  };
  const applyPageSettings = settings => {
    if (!settings) return;
    document.querySelector('[data-catalog-title]').textContent = settings.title;
    const intro = document.querySelector('[data-catalog-intro]');
    intro.textContent = settings.intro || '';
    intro.hidden = !intro.textContent;
    document.body.toggleAttribute('data-showcase-disabled', settings.showcase === false);
  };
  const loadSnapshot = () => new Promise((resolve,reject)=>{
    const script=document.createElement('script'),address=new URL(snapshot);
    address.searchParams.set('refresh',String(Date.now()));script.src=address.href;window.KinoDropSavedCarousels=undefined;
    script.onload=()=>{const data=window.KinoDropSavedCarousels;script.remove();data?.pages?resolve(data):reject(new Error());};
    script.onerror=()=>{script.remove();reject(new Error());};document.head.append(script);
  });
  const refresh = async(force=false) => {
    if (pending) return pending;
    if (!force&&(Date.now()-lastRequest<5000||document.hidden)) return;
    lastRequest=Date.now();
    pending=(async()=>{
      try {
        let data;
        if(base.protocol==='file:') data=await loadSnapshot();
        else{const response=await fetch(source,{cache:'no-store'});if(!response.ok)throw new Error();data=await response.json();}
        const next=data?.pages?.[page];if(!next)throw new Error();
        const pageSettings = data.catalogPages?.[page];
        const hash=JSON.stringify([next,pageSettings]);
        if(hash!==signature){collections=next;signature=hash;render();applyPageSettings(pageSettings);}
      }catch{if(!signature)host.hidden=true;}
      finally{pending=undefined;}
    })();return pending;
  };
  const api={url,refresh,select,get active(){return active();},
    subscribe(listener){listeners.add(listener);if(this.active)listener(this.active);return()=>listeners.delete(listener);}};
  window.KinoDropCollections=api;api.ready=refresh(true);
  host.addEventListener('click',event=>{const tab=event.target.closest('[role=tab]');if(tab)select(tab.dataset.slot);});
  host.addEventListener('keydown',event=>{
    if(event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
    const tabs=[...host.querySelectorAll('[role=tab]')],index=tabs.indexOf(event.target);
    if(index<0||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    event.preventDefault();event.stopPropagation();
    const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
    tabs[next].click();tabs[next].focus();
  });
  addEventListener('focus',()=>refresh());document.addEventListener('visibilitychange',()=>refresh());
  setInterval(()=>refresh(),20000);
})();
