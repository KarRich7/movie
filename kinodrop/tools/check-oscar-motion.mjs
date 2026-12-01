import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const chapters = Array.from({length: 4}, (_, index) => ({dataset:{active:String(index===0)}}));
const sticky = {offsetHeight:650};
let travelled = 0;
const stage = {
  querySelector: () => sticky,
  querySelectorAll: () => chapters,
  offsetHeight: 1650,
  getBoundingClientRect: () => ({top:72-travelled}),
  style: {setProperty() {}},
  classList: {toggle() {}}
};
const draws = [];
const context = {clearRect() {}, drawImage(...args) { draws.push(args); }};
const canvas = {dataset:{}, getContext:type=>type==='2d'?context:null, addEventListener(){}, clientWidth:360, clientHeight:440};
const poster = {hidden:false};
const selector = {'#oscar-stage':stage,'#oscar-canvas':canvas,'#oscar-instructions':{},'#oscar-poster':poster,'#oscar-nomination':{closest:() => ({}),addEventListener(){}}};
const listeners = {};
const motion = {matches:false, addEventListener(name,fn){listeners[name]=fn;}};
let callback;
const globals = {
  document:{querySelector:selectorName=>selector[selectorName],querySelectorAll:()=>[]},
  Image:class { decode(){return Promise.resolve();} },
  getComputedStyle:()=>({top:'72px'}),
  requestAnimationFrame(fn){callback=fn; return 1;},
  performance:{now:()=>1000},
  matchMedia:()=>motion,
  devicePixelRatio:1,
  addEventListener(name,fn){listeners[name]=fn;}
};
vm.runInNewContext(readFileSync('oscars.js','utf8'), globals);
await new Promise(resolve=>setImmediate(resolve));
callback(1001);
assert(Number(canvas.dataset.elevation)>1);
assert.equal(draws[0][0].src,'assets/oscar/oscar-pedestal.webp');
assert(draws[1][6]<draws[0][2], 'The figure falls onto a fixed pedestal');
callback(2000);
assert(Number(canvas.dataset.elevation)>0);
callback(2200);
assert.equal(canvas.dataset.elevation,'0.000');
assert.equal(poster.hidden,true);
for (const [pixels, chapter] of [[200,1],[465,2],[760,3],[25,0]]) {
  travelled=pixels;
  listeners.scroll();
  callback(3000);
  assert.equal(chapters.findIndex(({dataset})=>dataset.active==='true'),chapter);
  assert.equal(canvas.dataset.rotation,(-pixels/1000*360).toFixed(2));
}
motion.matches=true;
listeners.change();
callback(3100);
assert.equal(Number(canvas.dataset.rotation),0);
assert.equal(canvas.dataset.elevation,'0.000');
console.log('Oscar motion: automatic fall, fixed pedestal, wheel progress, four chapters, reduced motion.');
