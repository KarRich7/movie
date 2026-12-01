import {strict as assert} from 'node:assert';
import {readFileSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import vm from 'node:vm';

const read = name => readFileSync(name,'utf8');
const snapshot = name => JSON.parse(read(name).split(' = ').slice(1).join(' = ').trim().replace(/;$/,''));
const data = snapshot('assets/home/home-data.js');
const editorial = snapshot('assets/home/editorial-data.js');
const releases = snapshot('assets/home/new-releases-data.js');
const discovery = snapshot('assets/home/discovery-data.js');
const monthly = snapshot('assets/home/monthly-data.js');
const items = [...data.movies,...data.series,...data.games,...editorial.items,...releases.movies,...releases.series,...releases.games];
const byId = new Map(items.map(item => [item.id,item]));
for (const mood of discovery.moods) {
  assert.equal(mood.ids.length,3,`${mood.id}: three recommendations`);
  assert.deepEqual(mood.ids.map(id => byId.get(id)?.kind),['film','series','game'],`${mood.id}: real items in three formats`);
  assert(existsSync(mood.image),`${mood.id}: local scene artwork`);
  assert(mood.sceneLabel,`${mood.id}: a scene caption`);
}
for (const [group,kind] of [['movies','film'],['series','series'],['games','game']]) {
  assert.equal(monthly[group].length,10,`${group}: a complete monthly top ten`);
  assert.equal(new Set(monthly[group]).size,10,`${group}: ten different stories`);
  assert(monthly[group].every(id => byId.get(id)?.kind === kind),`${group}: existing stories in the correct format`);
  assert(existsSync(monthly.features[group].image),`${group}: local featured artwork`);
}
assert.equal(monthly.basis,'Выбор KinoDrop','The editorial basis is explicit');
for (const source of discovery.frames) assert(existsSync(source),`Local ribbon frame: ${source}`);
for (const page of ['index.html','collection.html','title.html']) {
  const html = read(page), ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size,ids.length,`${page}: unique IDs`);
  for (const match of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
    const value = match[1].split(/[?#]/)[0];
    if (/^(https?:|data:)/.test(value)) continue;
    assert(existsSync(resolve(dirname(page),decodeURIComponent(value))),`${page}: local resource ${value}`);
  }
  for (const match of html.matchAll(/aria-controls="([^"]+)"/g)) assert(ids.includes(match[1]),`${page}: valid controlled region`);
  if (page === 'index.html') {
    const motionScripts = [...html.matchAll(/<script\b[^>]*src="[^"]*home-motion[^\"]*"[^>]*>/g)];
    assert.equal(motionScripts.length,1,'Exactly one self-contained motion script');
    assert(!/\btype\s*=\s*["']module["']/.test(motionScripts[0][0]),'The motion entry must not depend on file-origin module imports');
    assert(!html.includes('release-poster-number') && !html.includes('data-release-count') && !html.includes('home-section-index'),'No decorative numbering on the home');
  }
}

// Exercise the cylindrical reference at real breakpoints, without a browser or GPU.
class Node {
  constructor(tag) { this.tagName=tag;this.children=[];this.dataset={};this.events={};this.style={setProperty:(name,value) => this.style[name]=value}; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes.flatMap(node => node.tagName === 'fragment' ? node.children : [node]); }
  setAttribute(name,value) { this[name]=value; }
  addEventListener(name,callback) { this.events[name]=callback; }
  remove() { this.removed=true; }
}
let observed, disconnected=false;
const scope = {document:{createElement:tag => new Node(tag),createDocumentFragment:() => new Node('fragment')},
  ResizeObserver:class { constructor(callback) { observed=callback; } observe() {} disconnect() { disconnected=true; } },
  Image:class {}};
vm.createContext(scope);
vm.runInContext(read('components/ui/tilted-grid-hero.js').replace('export class TiltedGridHero','this.TiltedGridHero = class TiltedGridHero'),scope);
const root = new Node('div'), reel = new scope.TiltedGridHero(root,{images:discovery.frames});
let previous;
for (const [width,height] of [[320,445],[390,445],[768,510],[1280,560],[1920,600]]) {
  observed([{contentRect:{width,height}}]);
  assert(reel.tiles.length >= 2 && reel.tiles.length <= 12,`${width}: bounded tile count`);
  assert.equal(root.dataset.ready,'true',`${width}: measured before visible`);
  assert(reel.style.textContent.includes('visibility:hidden'),`${width}: wraps outside view`);
  for (const tile of reel.tiles) {
    assert.equal(tile.children.length,16,`${width}: sixteen facets`);
    assert.equal(new Set(tile.children.map(strip => strip.children[0].src)).size,1,`${width}: one coherent image per tile`);
    assert(!/NaN|Infinity/.test(tile.style.cssText),`${width}: finite transforms`);
  }
  const first = reel.tiles[0];
  if (previous) assert.equal(first.children[0].children[0].src,previous,`${width}: resizing preserves the visible image`);
  previous = first.children[0].children[0].src;
}
const before = reel.tiles[0].children[0].children[0].src;
reel.tiles[0].events.animationiteration({elapsedTime:reel.tiles.length*reel.speed});
assert.notEqual(reel.tiles[0].children[0].children[0].src,before,'Next frame arrives on an out-of-view wrap');
assert.equal(new Set(reel.tiles[0].children.map(strip => strip.children[0].src)).size,1,'Every facet swaps together');
const count = reel.tiles.length;
observed([{contentRect:{width:0,height:0}}]);
assert.equal(reel.tiles.length,count,'A hidden resize does not destroy the scene');
reel.destroy(); assert(disconnected && reel.band.removed && reel.style.removed,'Observers and DOM can be cleaned up');

// Verify user pause, visibility and reduced-motion behavior independently of CSS.
const motionRoot = new Node('div'), pause = new Node('button'), label = new Node('span');
motionRoot.querySelector = selector => selector === '[data-reel-pause]' ? pause : null;
pause.querySelector = () => label;
const events = {}, preferences = {matches:false,callbacks:[],addEventListener:(_,cb) => preferences.callbacks.push(cb)};
const finePointer = {matches:true,addEventListener:() => {}};
let animations=0,completed=0;
Object.assign(scope.document,{hidden:false,querySelector:() => motionRoot,querySelectorAll:() => [],addEventListener:(name,callback) => { (events[name] ||= []).push(callback); }});
scope.window = {KinoDropHomeDiscovery:discovery,addEventListener:() => {},anime:{animate:() => { animations++; return {cancel(){},complete(){completed++;}}; }}};
scope.matchMedia = query => query.includes('reduced-motion') ? preferences : finePointer;
scope.IntersectionObserver = class { constructor(callback) { this.callback=callback; } observe(target) { this.callback([{target,isIntersecting:true}]); } disconnect() {} };
vm.runInContext(read('assets/home/home-motion.bundle.js'),scope);
assert.equal(motionRoot.dataset.inView,'true','Only an intersecting scene starts');
pause.events.click(); assert.equal(motionRoot.dataset.paused,'true','Visible pause control stops the scene');
pause.events.click(); assert.equal(motionRoot.dataset.paused,'false','Visible control resumes the scene');
scope.document.hidden=true; events.visibilitychange.forEach(callback => callback());
assert.equal(motionRoot.dataset.inView,'false','A hidden document pauses automatically');
scope.document.hidden=false; events.visibilitychange.forEach(callback => callback());
assert.equal(motionRoot.dataset.inView,'true','A visible intersecting scene resumes');
preferences.matches=true; preferences.callbacks.forEach(callback => callback());
assert.equal(motionRoot.dataset.reduced,'true','System reduced-motion setting reaches the scene');
assert(pause.hidden,'No misleading play button under reduced motion');
const moodChange = () => events['kinodrop:mood-change'].forEach(callback => callback({detail:{host:{querySelector:() => new Node('div')}}}));
moodChange(); assert.equal(animations,0,'Reduced motion suppresses recommendation animation');
preferences.matches=false; preferences.callbacks.forEach(callback => callback());
assert(!pause.hidden,'Play control returns when motion is enabled');
moodChange(); assert.equal(animations,1,'Recommendation change animates when allowed');
preferences.matches=true; preferences.callbacks.forEach(callback => callback());
assert.equal(completed,1,'Switching to reduced motion completes active transitions');
console.log('Home experience checks passed: 4 moods, resources/routes, 5 ribbon breakpoints, image wrapping/resize, pause/visibility/reduced-motion and cleanup.');
