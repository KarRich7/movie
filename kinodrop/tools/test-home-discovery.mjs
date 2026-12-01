import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// A small DOM fixture exercises the actual home script without launching a browser.
// It verifies behavior; CSS layout and visual appearance still require a browser.
const read = file => readFileSync(file,'utf8');
const attributeName = key => 'data-'+key.replace(/[A-Z]/g,letter => '-'+letter.toLowerCase());
let document;
class Element {
  constructor(tag) {
    this.tagName=tag; this.children=[]; this.attrs={}; this.dataset={}; this.events={}; this.style={}; this.className=''; this.value=''; this._text=''; this.scrollLeft=0; this.clientWidth=600; this.scrollWidth=2600;
    this.classList={add:(...names) => this.className=[...new Set([...this.className.split(' '),...names])].join(' ').trim()};
  }
  set textContent(value) { this._text=String(value); this.children=[]; }
  get textContent() { return this._text+this.children.map(node => node.textContent).join(''); }
  append(...nodes) { for (const node of nodes) { node.parentElement=this; this.children.push(node); } }
  prepend(...nodes) { for (const node of nodes) node.parentElement=this; this.children.unshift(...nodes); }
  replaceChildren(...nodes) { for (const child of this.children) child.parentElement=null; this.children=[]; this._text=''; this.append(...nodes); }
  setAttribute(name,value) { this.attrs[name]=String(value); if (name.startsWith('data-')) this.dataset[name.slice(5).replace(/-([a-z])/g,(_,letter) => letter.toUpperCase())]=String(value); }
  getAttribute(name) {
    if (name === 'href') return this.href || null;
    if (name === 'id') return this.id || this.attrs.id || null;
    if (name.startsWith('data-')) return Object.entries(this.dataset).find(([key]) => attributeName(key) === name)?.[1] ?? this.attrs[name] ?? null;
    return this.attrs[name] ?? null;
  }
  hasAttribute(name) { return this.getAttribute(name) !== null; }
  matches(selector) {
    if (selector.startsWith('.')) return this.className.split(' ').includes(selector.slice(1));
    if (selector.startsWith('#')) return this.getAttribute('id') === selector.slice(1);
    const attribute=selector.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
    if (attribute) return attribute[2] === undefined ? this.hasAttribute(attribute[1]) : this.getAttribute(attribute[1]) === attribute[2];
    return this.tagName === selector;
  }
  querySelectorAll(selector) { return this.children.flatMap(child => [...(child.matches(selector) ? [child] : []),...child.querySelectorAll(selector)]); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  contains(node) { return this === node || this.children.some(child => child.contains(node)); }
  closest(selector) { return this.matches(selector) ? this : this.parentElement?.closest(selector) || null; }
  focus() { document.activeElement=this; }
  scrollBy({left}) { this.scrollTo({left:this.scrollLeft+left}); }
  scrollTo({left}) { this.scrollLeft=Math.max(0,Math.min(this.scrollWidth-this.clientWidth,left)); this.emit('scroll'); }
  addEventListener(name,callback) { (this.events[name] ||= []).push(callback); }
  emit(name,detail={}) { const event={target:this,currentTarget:this,preventDefault(){this.defaultPrevented=true;},...detail}; this.dispatchEvent({type:name,...event}); return event; }
  dispatchEvent(event) { for (const callback of this.events[event.type] || []) callback(event); if (event.type === 'click') this.parentElement?.dispatchEvent(event); }
}
document=new Element('document'); document.createElement=tag => new Element(tag); document.createElementNS=(_,tag) => new Element(tag);
document.createTextNode=text => { const node=new Element('#text'); node.textContent=text; return node; };
document.body=new Element('body'); document.body.dataset.homePage='home'; document.append(document.body);
document.activeElement=null;
const fixture=(tag,data,value='') => { const node=new Element(tag); node.dataset[data]=value; document.body.append(node); return node; };
const moodHost=fixture('div','moodResult'), monthlyHost=fixture('div','monthlyPanel');
fixture('span','moodStatus'); fixture('span','monthlyStatus'); fixture('span','homeStatus');
const previousButton=fixture('button','monthlyPrev'), nextButton=fixture('button','monthlyNext');
const html=read('index.html');
for (const match of html.matchAll(/<button\b[^>]*data-(mood|monthly-tab)="([^"]+)"[^>]*>/g)) {
  const node=fixture('button',{mood:'mood','monthly-tab':'monthlyTab'}[match[1]],match[2]);
  if (match[1] === 'monthly-tab') node.id='monthly-tab-'+match[2];
}
const storage=new Map(); let updateCatalog;
const catalog={loaded:false,movies:[],subscribe(callback){updateCatalog=callback;}};
const context={document,window:{KinoDropCatalog:catalog},URL,URLSearchParams,location:{href:'http://localhost/index.html',search:'',hash:''},
  localStorage:{getItem:key => storage.get(key) || null,setItem:(key,value) => storage.set(key,value)},
  matchMedia:() => ({matches:false}),addEventListener(){},setTimeout:() => 1,clearTimeout(){},
  CustomEvent:class {constructor(type,options){this.type=type;this.detail=options.detail;}},console};
vm.createContext(context);
for (const file of ['home-data','editorial-data','new-releases-data','discovery-data','monthly-data']) vm.runInContext(read(`assets/home/${file}.js`),context);
vm.runInContext(read('kinodrop-home.js'),context);
const homeData=context.window.KinoDropHomeData, editorial=context.window.KinoDropHomeEditorial, releases=context.window.KinoDropHomeReleases;
const lookup=new Map([...homeData.movies,...homeData.series,...homeData.games,...editorial.items,...releases.movies,...releases.series,...releases.games].map(item => [item.id,item]));
const moods=context.window.KinoDropHomeDiscovery.moods, monthly=context.window.KinoDropHomeMonthly;

for (const mood of moods) {
  const control=document.querySelectorAll('[data-mood]').find(node => node.dataset.mood === mood.id); control.emit('click');
  assert.equal(control.getAttribute('aria-pressed'),'true');
  assert.equal(document.querySelectorAll('[data-mood]').filter(node => node.getAttribute('aria-pressed') === 'true').length,1);
  assert.equal(moodHost.querySelector('h3').textContent,mood.title);
  assert(moodHost.querySelector('.mood-scene-image').src.endsWith(mood.image));
  assert.deepEqual(moodHost.querySelectorAll('.home-card-title').map(node => node.textContent),Array.from(mood.ids, id => lookup.get(id)).filter(item => item.kind !== 'game').map(item => item.title));
  assert.equal(moodHost.querySelectorAll('.mood-card-kind').map(node => node.textContent).join(','),'Фильм,Сериал');
  assert(moodHost.querySelector('.mood-scene-link').href);
  assert(document.querySelector('[data-mood-status]').textContent.includes(mood.label));
}

for (const group of ['movies','series']) {
  const control=document.querySelectorAll('[data-monthly-tab]').find(node => node.dataset.monthlyTab === group); control.emit('click');
  assert.equal(control.getAttribute('aria-selected'),'true'); assert.equal(control.tabIndex,0);
  assert.equal(document.querySelectorAll('[data-monthly-tab]').filter(node => node.tabIndex === 0).length,1);
  assert.equal(monthlyHost.getAttribute('aria-labelledby'),control.id);
  assert.equal(monthlyHost.querySelectorAll('.monthly-entry').length,10);
  assert.equal(monthlyHost.querySelectorAll('.monthly-rank').map(node => node.textContent).join(','),'1,2,3,4,5,6,7,8,9,10');
  assert.deepEqual(monthlyHost.querySelectorAll('strong').map(node => node.textContent),Array.from(monthly[group],id => lookup.get(id).title));
  assert.equal(monthlyHost.querySelectorAll('.monthly-poster-link').filter(node => node.href).length,10);
  assert.equal(monthlyHost.querySelectorAll('[data-home-plan]').length,10);
  assert.equal(monthlyHost.querySelector('[data-monthly-track]').id,'home-monthly-track','The navigation buttons control an existing track');
  assert(previousButton.disabled,'Previous is disabled at the start'); nextButton.emit('click');
  assert(monthlyHost.querySelector('[data-monthly-track]').scrollLeft>0,'Next reveals more ranked stories');
  assert(!previousButton.disabled,'Previous becomes available after scrolling');
  const track=monthlyHost.querySelector('[data-monthly-track]'); track.emit('keydown',{key:'End'});
  assert(nextButton.disabled,'Next disables at the last rank'); track.emit('keydown',{key:'Home'});
  assert(previousButton.disabled,'Home returns to the start');
  const plan=monthlyHost.querySelector('[data-home-plan]'); plan.emit('click');
  assert.equal(plan.getAttribute('aria-pressed'),'true','Featured items can be saved');
  const saved=JSON.parse(storage.get('kinodrop-home-plans:v1'));
  assert(saved.some(item => item.id === monthly[group][0]),'The saved plan contains the selected story');
  plan.emit('click'); assert.equal(plan.getAttribute('aria-pressed'),'false','Saving can be reversed');
}
const tabs=document.querySelectorAll('[data-monthly-tab]');
tabs[1].emit('keydown',{key:'ArrowRight'}); assert.equal(document.activeElement,tabs[0],'ArrowRight wraps tabs');
tabs[0].emit('keydown',{key:'End'}); assert.equal(document.activeElement,tabs[1],'End selects series');
tabs[1].emit('keydown',{key:'Home'}); assert.equal(document.activeElement,tabs[0],'Home selects films');
tabs[0].emit('keydown',{key:'ArrowLeft'}); assert.equal(document.activeElement,tabs[1],'ArrowLeft wraps tabs');
const destination=monthlyHost.querySelectorAll('.monthly-poster-link')[4]; destination.focus();
nextButton.emit('click'); const priorScroll=monthlyHost.querySelector('[data-monthly-track]').scrollLeft;
catalog.loaded=true; catalog.movies=[]; updateCatalog();
assert.equal(monthlyHost.querySelectorAll('.monthly-entry').length,10,'Curated entries remain available when the live film catalog changes');
assert.equal(monthlyHost.querySelector('[data-monthly-track]').scrollLeft,priorScroll,'A catalog refresh preserves position in the ranking');
assert.equal(document.activeElement.getAttribute('href'),destination.href,'Catalog refresh preserves the focused destination');
assert.equal(moodHost.querySelectorAll('.mood-card').length,2,'The mood set remains complete after catalog refresh');
assert(!/data-finder-kind|data-release-tab="games"|id="home-games"/.test(html),'Game and random discovery surfaces are absent');
assert.equal(JSON.parse(storage.get('kinodrop-home-plans:v1')).length,0,'The checks leave no saved test items');
console.log('Home discovery checks passed: film and series recommendations, two rankings, keyboard controls and saved plans.');
