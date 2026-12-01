import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source=readFileSync('script.js','utf8');
const handlers=new Map(),frames=[],storage=new Map();
const element=()=>({textContent:'',style:{setProperty(k,v){this[k]=v;}},dataset:{},classList:{toggle(){}},setAttribute(k,v){this[k]=v;},addEventListener(k,fn){this.events??={};this.events[k]=fn;}});
const buttons=Array.from({length:5},(_,i)=>({...element(),dataset:{ratingSlot:String(i+1)},querySelector(){return element();}}));
const scale={...element(),querySelectorAll:()=>buttons,closest:()=>element()};
let top=0;
const scene={offsetHeight:3000,getBoundingClientRect:()=>({top})};
const nodes=Object.fromEntries(['#rating-output','#rating-hint','.rating-spectrum i','#rating-poster','#rating-media-label','#rating-title','#rating-meta','#rating-average','.rating-panel-top > span'].map(id=>[id,element()]));
nodes['.rating-scroll-scene']=scene;nodes['#rating-scale']=scale;
const context={
  document:{querySelector:id=>nodes[id]||null,querySelectorAll:()=>[]},
  window:{innerHeight:1000,addEventListener:(name,fn)=>handlers.set(name,fn)},
  reduceMotion:{matches:true},
  localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)},
  Image:class{},requestAnimationFrame:fn=>{frames.push(fn);return frames.length;},
  clamp:(v,min,max)=>Math.min(max,Math.max(min,v))
};
const ratingFunction=source.slice(source.indexOf('function initRatingControl()'),source.indexOf('function initReviewSaves()'));
vm.runInNewContext(ratingFunction+';initRatingControl();',context);
const titles=['Интерстеллар','Игра престолов','Hollow Knight'];
for(let phase=0;phase<3;phase++)for(let step=1;step<=10;step++){
  const progress=(phase+(step-.5)/10)/3;
  top=-progress*2000;handlers.get('scroll')();while(frames.length)frames.shift()();
  assert.equal(nodes['#rating-title'].textContent,titles[phase]);
  assert.equal(nodes['#rating-output'].value,`${String(step*.5).replace('.',',')} / 5`);
  for(let i=0;i<5;i++)assert.equal(buttons[i].style['--fill'],`${Math.min(1,Math.max(0,step*.5-i))*100}%`);
}
assert.equal(scale.dataset.symbol,'hollow');
assert.equal(nodes['#rating-poster'].src,'assets/home/hollow-knight-scene.jpg');
scale.events.keydown({key:'ArrowLeft',preventDefault(){}});
assert.equal(storage.get('kinodrop_rating_hollow-knight'),'4.5');
scale.events.keydown({key:'ArrowLeft',preventDefault(){}});
assert.equal(storage.get('kinodrop_rating_hollow-knight'),'4');
scale.events.keydown({key:'ArrowRight',preventDefault(){}});
assert.equal(storage.get('kinodrop_rating_hollow-knight'),'4.5');
assert.match(nodes['#rating-hint'].textContent,/Сохранено/);
console.log('Rating checks passed: all 30 scroll half-steps, film/series/game transitions, partial symbol fill, local imagery, keyboard half-steps and saved feedback.');
