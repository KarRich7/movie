import {readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const html=readFileSync('landing.html','utf8'),script=readFileSync('script.js','utf8');
const sources=JSON.parse(readFileSync('assets/home/sources.json','utf8'));
for(const {path,bytes,error} of sources){assert(!error);assert(existsSync(path),path);assert(readFileSync(path).length===bytes);}
const images=[...new Set((html+'\n'+script).match(/assets\/home\/[a-z0-9-]+\.jpg/g))];
for(const image of images){const data=readFileSync(image);assert(data.length>1000,image);assert.equal(data.readUInt16BE(0),0xffd8,image);}
assert(!/https:\/\/[^\s'"<>]+\.(jpg|png|webp)/.test(html+script),'Home must not depend on external artwork at runtime');
const collections=vm.runInNewContext(script.slice(script.indexOf('const collections ='),script.indexOf('const reduceMotion ='))+';collections');
assert.equal(collections.films.length,20);
for(const group of Object.values(collections)) for(const item of group)assert(existsSync(item.image),item.title);
const sphere=script.slice(script.indexOf('function initSphereGallery3D()'),script.indexOf('  const preset =',script.indexOf('function initSphereGallery3D()')));
assert.equal((sphere.match(/image: '/g)||[]).length,29);
const packed={window:{}};
vm.runInNewContext(readFileSync('assets/home/sphere-posters.js','utf8'),packed);
const textures=packed.window.KinoDropSpherePosters;
const spherePaths=[...sphere.matchAll(/image: '(assets\/home\/[^']+)'/g)].map(match=>match[1]);
assert.equal(Object.keys(textures).length,29);
for(const path of spherePaths){
  assert.match(textures[path],/^data:image\/webp;base64,/);
  const bytes=Buffer.from(textures[path].split(',')[1],'base64');
  assert.equal(bytes.toString('ascii',0,4),'RIFF',path);
  assert.equal(bytes.toString('ascii',8,12),'WEBP',path);
}
assert(html.indexOf('sphere-posters.js')<html.indexOf('src="script.js'),'Texture bundle must execute before the sphere');
assert(script.includes('const textureSource = embedded || it.image;'));
assert(script.includes("if (!embedded && location.protocol !== 'file:') img.crossOrigin"),'Never request CORS for file:// textures');
assert(!html.includes('data-news-filter'),'Removed news filters must not be rendered');
assert.match(html,/<a class="tier-start" id="tier-start" href="tier-lists\.html">/);
assert(html.indexOf('class="tier-footer"')>html.indexOf('class="tier-board"'));
assert(!script.includes('const startButton'),'CTA must not retain the old in-page scroll handler');
const ratings=script.slice(script.indexOf('function initRatingControl'),script.indexOf('function initReviewSaves'));
assert(ratings.includes("id: 'hollow-knight'"));assert(!ratings.includes("id: 'hades'"));
assert(ratings.includes("dragon: `<svg viewBox=\"0 0 512 512\""));
assert(ratings.includes("* 0.5, 0.5, 5"),'Scroll must retain half-point steps');
assert(ratings.includes("direction = event.key === 'ArrowRight' ? 0.5 : -0.5"),'Keyboard half-point controls must remain');
assert.match(html,/id="rating-output" aria-live="off"/,'Scroll preview must not flood live announcements');
console.log(`Home checks passed: ${images.length} local images, 29 sphere posters, 20 films, no news filters, tier link, custom symbols and half-point scoring.`);
