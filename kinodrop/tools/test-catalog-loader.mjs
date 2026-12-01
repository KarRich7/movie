import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {runInContext, createContext} from 'node:vm';
import assert from 'node:assert/strict';

const source = await readFile('kinodrop-catalog.js', 'utf8');
const published = JSON.parse(await readFile('страница с оцениванием фильмов/catalog.json', 'utf8'));
const snapshot = await readFile('страница с оцениванием фильмов/catalog-data.js', 'utf8');

function loader(protocol, fetchWorks = true) {
  let fetches = 0, scripts = 0, payload = snapshot, failScript = false;
  const url = protocol === 'file:' ? pathToFileURL(resolve('kinodrop-catalog.js')).href : 'http://127.0.0.1:5173/kinodrop-catalog.js';
  const context = createContext({
    URL, Date, window: {}, addEventListener() {}, setInterval() {},
    fetch: async () => {
      fetches++;
      if (!fetchWorks) throw new Error('JSON unavailable');
      return {ok: true, json: async () => published};
    },
    document: {
      hidden: false, currentScript: {src: url}, addEventListener() {},
      createElement: () => ({remove() {}}),
      head: {append(script) {
        scripts++;
        assert.match(script.src, /catalog-data\.js\?refresh=\d+/);
        queueMicrotask(() => {
          if (failScript) { script.onerror(); return; }
          runInContext(payload, context); script.onload();
        });
      }},
    },
  });
  runInContext(source, context);
  return {
    catalog: context.window.KinoDropCatalog,
    counts: () => ({fetches, scripts}),
    payload: value => {payload = 'window.KinoDropParsedCatalog = ' + JSON.stringify(value) + ';';},
    failScript: () => {failScript = true;},
  };
}

const local = loader('file:');
await local.catalog.ready;
assert.deepEqual(local.counts(), {fetches: 0, scripts: 1});
assert.equal(local.catalog.movies.length, published.movies.length);
assert.equal(local.catalog.error, null);
assert.equal(local.catalog.featured.length, published.featured.length);
assert.match(local.catalog.featured[0].trailer, /^file:\/\/\//);
const customized = {...published.featured[0], year:'2002', genres:'Ужасы, боевик', rating:0, trailerDuration:145.5};
local.payload({...published, featured:[customized]});
await local.catalog.refresh(true);
assert.equal(local.catalog.featured[0].year,'2002');
assert.equal(local.catalog.featured[0].genres,'Ужасы, боевик');
assert.equal(local.catalog.featured[0].rating,0);
assert.equal(local.catalog.featured[0].trailerDuration,145.5);
assert.notEqual(local.catalog.movies.find(movie=>movie.id===customized.id).year,'2002');
assert.deepEqual(JSON.parse(JSON.stringify(local.catalog.people['797'].films)), published.people['797'].films);
assert.equal(local.catalog.search('Зелёная миля')[0].id, '435');
assert.match(local.catalog.url(local.catalog.search('Green Mile')[0].href), /^file:\/\/\//);

const extra = {...published.movies[0], id: '999990', title: 'Новый фильм', href: 'страница с оцениванием фильмов/film_999990.html'};
const extraPeople = {...published.people, '797': {...published.people['797'], films: [...published.people['797'].films, extra]}};
local.payload({...published, movies: [...published.movies, extra], people: extraPeople});
await local.catalog.refresh(true);
assert.equal(local.catalog.movies.length, published.movies.length + 1);
assert.equal(local.catalog.search('999990')[0].title, 'Новый фильм');
assert.equal(local.catalog.people['797'].films.at(-1).title, 'Новый фильм');
let changes = 0;
local.catalog.subscribe(() => changes++);
local.payload({...published, movies: [...published.movies, extra], people: {...extraPeople, '797': {...extraPeople['797'], films: [extra, extra, {id: 'invalid'}, {id: '258687', href: 'https://example.com/forged'}]}}});
await local.catalog.refresh(true);
assert.equal(changes, 1, 'Filmography-only changes must notify open person cards');
assert.equal(local.catalog.people['797'].films.length, 2, 'Unknown films and duplicate credits must be removed');
assert.equal(local.catalog.people['797'].films[1].href, published.movies.find(movie => movie.id === '258687').href, 'Film links must come from the validated catalog');
local.failScript();
await local.catalog.refresh(true);
assert.equal(local.catalog.movies.length, published.movies.length + 1, 'Failed refresh must retain loaded movies');
assert.ok(local.catalog.error);
assert.equal(local.catalog.people['797'].films[0].title, 'Новый фильм', 'Failed refresh must retain filmographies');

const web = loader('http:');
await web.catalog.ready;
assert.deepEqual(web.counts(), {fetches: 1, scripts: 0});
assert.equal(web.catalog.movies.length, published.movies.length);

const fallback = loader('http:', false);
await fallback.catalog.ready;
assert.deepEqual(fallback.counts(), {fetches: 1, scripts: 1});
assert.equal(fallback.catalog.movies.length, published.movies.length);
assert.equal(fallback.catalog.error, null);
const serials = loader('file:');
await serials.catalog.ready;
const importedSeries = {id:'imdb_tt1234567',kind:'series',title:'Новый сериал',originalTitle:'New series',year:'2026',genres:['драма'],rating:8.5,ratingSource:'IMDb',href:'страница с оцениванием фильмов/series_imdb_tt1234567.html'};
serials.payload({...published,series:[importedSeries,{...importedSeries,id:'kp_999991',href:'https://example.com/series_kp_999991.html'}]});
await serials.catalog.refresh(true);
assert.equal(serials.catalog.series.length,1,'Only valid local series links are published');
assert.equal(serials.catalog.movies.length,published.movies.length,'Series must not join movie shelves');
assert.equal(serials.catalog.search('New series')[0].kind,'series');
assert.equal(serials.catalog.search('Новый сериал')[0].id,'imdb_tt1234567');
console.log(`Catalog loader passed: file-mode script loading, ${published.movies.length} films, search, updates, retained data and HTTP fallback.`);
