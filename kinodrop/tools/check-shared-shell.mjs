import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { strict as assert } from 'node:assert';
const pages=['index.html','collection.html','title.html','movies.html','series.html','rate-series.html','oscars.html','award-collections.html','awards.html','страница с оцениванием фильмов/film_258687.html'];
for(const page of pages){
  const html=readFileSync(page,'utf8');
  assert.equal((html.match(/kinodrop-shell\.js/g)||[]).length,1,'One shell script required: '+page);
  assert.equal((html.match(/kinodrop-shell\.css/g)||[]).length,1,'One shell stylesheet required: '+page);
  for(const match of html.matchAll(/(?:src|href)="([^"\s]*kinodrop-shell\.(?:js|css)[^"]*)"/g)){
    assert(existsSync(resolve(dirname(page),match[1].split(/[?#]/)[0])),'Missing shared asset: '+page);
  }
}
const source=readFileSync('kinodrop-shell.js','utf8');
assert(source.includes('dialog.showModal()'),'Drawer must be a native modal');
assert(source.includes("dialog.addEventListener('cancel'"),'Native Escape must close drawer');
assert(source.includes('menuButton.focus({preventScroll:true})'),'Close must return focus');
assert(source.includes('replacement.replaceWith(catalogInput)'),'Preserve the catalog input listener');
assert(source.includes('new URL(\'.\', document.currentScript.src)'),'Nested pages must resolve routes from the shared root');
assert(source.includes("['award','Коллекция наград','award-collections.html']"),'The drawer must link to the awards directory');
assert(!/games\.html|landing\.html|tier-lists\.html|news\.html|Оценить (фильм|сериал|игру)/.test(source),'Disabled routes and rating shortcuts must stay outside the shared menu');
for (const name of ['games', 'rate-game', 'landing', 'tier-lists']) {
  assert(readFileSync(name+'.html','utf8').includes('index.html'),'Disabled route must direct to the home page: '+name);
  assert(existsSync('tools/archived-pages/'+name+'.html.in'),'Missing source for disabled route: '+name);
}
assert(source.includes("event.key!=='Tab'"),'Drawer must wrap keyboard focus at its boundaries');
assert(source.includes("el.style.removeProperty('transform')"),'Header entrance must release transforms used as fixed-position containing blocks');
assert(source.includes('motion.matches'),'Respect reduced-motion preference');
assert(source.includes('.trailer-overlay h1'),'Film hero text must share the entrance treatment');
const styles=readFileSync('kinodrop-shell.css','utf8');
assert(styles.includes('.kd-header .kd-search-input{'),'Search styles must beat the film page form reset');
assert(styles.includes('html.kd-shared-ui body{min-width:0}'),'Stable scrollbar must not force horizontal overflow at 320px');
for(const page of pages) assert(existsSync(page),'Missing route '+page);
console.log(`Shared shell checks passed: ${pages.length} active pages, disabled routes, local assets, modal focus and catalog search.`);
