import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { strict as assert } from 'node:assert';

const html = readFileSync('oscars.html', 'utf8');
assert(!/<script[^>]*type=["']module/.test(html), 'The page must open through file://');
for (const [, path] of html.matchAll(/<script[^>]*src="([^"]+)"/g)) {
  assert(!/^https?:/.test(path), 'Runtime dependencies must be local');
  assert(existsSync(resolve(path.split(/[?#]/)[0])), 'Missing script: ' + path);
}
const bundle = readFileSync('assets/oscar/oscars.bundle.js', 'utf8');
assert(!bundle.includes('WebGLRenderer'));
for (const path of ['oscar-turntable.webp', 'oscar-pedestal.webp']) {
  assert(bundle.includes(path));
  const result = readFileSync('assets/oscar/' + path);
  assert.equal(result.toString('ascii', 8, 12), 'WEBP');
}
assert.equal((html.match(/data-stage-chapter/g) || []).length, 4);
assert(!html.includes('О статуэтке на сайте Киноакадемии'));
const css = readFileSync('oscars.css', 'utf8');
assert(Number(css.match(/\.stage-title\s*\{[^}]*z-index:\s*(\d+)/)?.[1]) > Number(css.match(/\.stage-visual\s*\{[^}]*z-index:\s*(\d+)/)?.[1]));
assert(css.includes('prefers-reduced-motion:reduce'));
const poster = html.match(/<img[^>]*id="oscar-poster"[^>]*src="([^"]+)"/)?.[1];
assert(poster && existsSync(poster));
for (const [, image] of html.matchAll(/<img class="winner-poster" src="([^"]+)"/g)) {
  assert(existsSync(image), 'Missing local collection poster: ' + image);
}
console.log('Oscar page: local artwork, four chapters, reduced motion and winner posters.');

