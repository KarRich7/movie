import {strict as assert} from 'node:assert';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';

const read = file => readFileSync(file,'utf8');
const data = JSON.parse(read('assets/awards/directory.json')).awards
  .filter(award => award.kinds.some(kind => kind === 'film' || kind === 'series'));
const html = read('award-collections.html');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
assert.equal(ids.length,new Set(ids).size,'Unique page IDs');
assert.equal(data.length,new Set(data.map(award => award.id)).size,'Unique award IDs');
assert.deepEqual(data.filter(award => award.href).map(award => [award.id,award.href]),[['oscar','oscars.html']],'Only Oscar has a completed destination');
for (const match of html.matchAll(/(?:href|src)="([^"#]+)"/g)) {
  const path=match[1].split(/[?#]/)[0]; if (/^https?:/.test(path)) continue;
  assert(existsSync(decodeURIComponent(path)),'Existing local resource: '+path);
}
for (const match of html.matchAll(/aria-controls="([^"]+)"/g)) assert(ids.includes(match[1]),'Valid controlled region');
for (const award of data) {
  assert(award.image && existsSync(award.image),'Every award has a local trophy photograph: '+award.id);
  assert(award.kinds.length && award.kinds.every(kind => ['film','series','game'].includes(kind)),'Known media kinds: '+award.id);
  assert(award.source.startsWith('https://'),'Award provenance: '+award.id);
  assert(html.includes(award.href ? 'href="'+award.href+'"' : 'data-award-preview="'+award.id+'"'),'Every award has a working action: '+award.id);
}
assert.equal([...html.matchAll(/data-award-kinds=/g)].length,data.length,'All cards are available without JavaScript');
assert(!html.includes('type="module"'),'The directory works without native modules');
assert(!html.includes('Выбрать премию') && !html.includes('Истории,<br>которые'),'The old hero copy and button are removed');
assert.equal([...html.matchAll(/class="award-card-art"/g)].length,data.length,'Every card displays a trophy');
assert(read('kinodrop-awards.js').includes("get('award')"),'Existing film-award collection routes remain intact');

// Exercise actual filter and dialog wiring with DOM fixtures, without a browser.
class Node {
  constructor(){this.dataset={};this.events={};this.attrs={};this.nodes={};this.textContent='';this.hidden=false;}
  setAttribute(name,value){this.attrs[name]=value;}
  getAttribute(name){return this.attrs[name];}
  addEventListener(name,callback){(this.events[name] ||= []).push(callback);}
  emit(type,detail={}){for(const callback of this.events[type] || []) callback({type,target:this,...detail});}
  querySelector(selector){return this.nodes[selector] || null;}
  querySelectorAll(selector){return this.nodes[selector] || [];}
  showModal(){this.open=true;}
  close(){this.open=false;this.emit('close');}
  focus(){this.focused=true;}
  getBoundingClientRect(){return {left:20,top:20,right:400,bottom:400};}
}
const filters=['all','film','series'].map(kind => {const node=new Node();node.dataset.awardFilter=kind;return node;});
const cards=data.map(award => {const node=new Node();node.dataset.awardKinds=award.kinds.join(' ');return node;});
const previews=data.filter(award => !award.href).map(award => {const node=new Node();node.dataset.awardPreview=award.id;node.nodes['.award-card-copy strong']={textContent:award.name};const image=new Node();image.setAttribute('src',award.image);node.nodes['.award-card-art img']=image;return node;});
const root=new Node(),dialog=new Node(),count=new Node(),status=new Node(),close=new Node();
dialog.nodes={'[data-coming-title]':new Node(),'[data-coming-image]':new Node(),'[data-close-award]':close};
root.nodes={'[data-award-kinds]':cards,'[data-award-filter]':filters,'[data-award-count]':count,'[data-award-status]':status,'#award-coming-dialog':dialog,'[data-award-preview]':previews};
const classes=new Set(),document={querySelector:() => root,documentElement:{classList:{add:className => classes.add(className),remove:className => classes.delete(className)}}};
const context={document,Intl,URLSearchParams,location:{search:''}};vm.createContext(context);vm.runInContext(read('kinodrop-award-directory.js'),context);
assert.equal(cards.filter(card => !card.hidden).length,data.length,'Initial view shows every award');
for(const filter of filters){
  filter.emit('click');const kind=filter.dataset.awardFilter;
  assert.equal(cards.filter(card => !card.hidden).length,data.filter(award => kind==='all' || award.kinds.includes(kind)).length,'Filter includes shared awards: '+kind);
  assert.equal(filters.filter(button => button.attrs['aria-pressed']==='true').length,1,'Exactly one selected filter');
  assert(status.textContent.includes(count.textContent),'Count changes are announced');
}
for(const preview of previews){
  preview.emit('click');assert(dialog.open,'A future award opens its preview');
  assert.equal(dialog.nodes['[data-coming-title]'].textContent,preview.nodes['.award-card-copy strong'].textContent,'The preview names the selected award');
  assert.equal(dialog.nodes['[data-coming-image]'].src,preview.nodes['.award-card-art img'].getAttribute('src'),'The preview shows the selected trophy');
  assert(classes.has('award-preview-open'),'The page is locked while the modal is open');
  close.emit('click');assert(!dialog.open && preview.focused,'Closing restores focus to the selected card');
}
previews[0].emit('click');dialog.emit('click',{clientX:0,clientY:0});assert(!dialog.open,'Outside click dismisses the preview');
console.log(`Award directory checks passed: ${data.length} film and series awards, 3 filters and ${previews.length} previews.`);
