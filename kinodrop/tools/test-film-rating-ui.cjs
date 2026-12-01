// Run in an isolated browser profile; never modifies the user's browser storage.
const {chromium} = require('C:/Users/vysot/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');

(async () => {
  const root = path.resolve(__dirname,'..');
  const server = http.createServer(async (request,response) => {
    try {
      const filename = path.resolve(root,'.' + decodeURIComponent(new URL(request.url,'http://localhost').pathname));
      if (!filename.startsWith(root + path.sep)) throw new Error('Outside project');
      const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
      response.setHeader('Content-Type',types[path.extname(filename)] || 'application/octet-stream');
      response.end(await fs.readFile(filename));
    } catch { response.writeHead(404); response.end(); }
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  let browser;
  try {
    browser = await chromium.launch({headless:true,executablePath:'C:/Users/vysot/AppData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe'});
    const context = await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
    const page = await context.newPage(), errors = [];
    page.on('pageerror',error => errors.push(error.message));
    const url = `http://127.0.0.1:${server.address().port}/${encodeURIComponent('страница с оцениванием фильмов')}/film_258687.html`;
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.locator('#star-rating button').first().waitFor();
    const top = page.locator('#star-rating'), bottom = page.locator('#film-review-stars');
    const expectValue = async text => {
      await page.waitForFunction(expected => document.querySelector('#rating-score-badge').textContent === expected && document.querySelector('#film-review-rating-score').textContent === expected,text);
    };
    const disabled = () => page.locator('#star-rating button').evaluateAll(buttons => buttons.every(button => button.matches(':disabled')));
    assert.equal(await disabled(),true,'Guests cannot rate');
    assert.equal(await page.locator('#film-review-form').isVisible(),false);
    await page.locator('[data-rating-login]').click();
    assert.equal(await disabled(),false);
    assert.equal(await page.locator('#film-review-form').isVisible(),true);
    assert.equal(await page.locator('#film-review-author,input[name="author"]').count(),0);
    assert.equal(await page.locator('#film-review-rating').getAttribute('type'),'hidden');
    await top.locator('[data-rating-star="4"]').press('Enter');
    await expectValue('4,0 / 5');
    await bottom.locator('[data-rating-star="3"]').press('Enter');
    await expectValue('3,0 / 5');
    await bottom.locator('[data-rating-star="3"]').press('ArrowLeft');
    await expectValue('2,5 / 5');
    await page.locator('[data-clear-film-rating]').click();
    await expectValue('Пока без оценки');
    await bottom.locator('[data-rating-star="5"]').scrollIntoViewIfNeeded();
    const star = await bottom.locator('[data-rating-star="5"]').boundingBox();
    await page.mouse.click(star.x + star.width * .25,star.y + star.height / 2);
    await expectValue('4,5 / 5');
    await page.reload({waitUntil:'domcontentloaded'});
    await expectValue('4,5 / 5');
    await page.locator('#film-review-body').fill('Проверка: оценка общая для постера и комментария.');
    await page.locator('#film-review-form button[type="submit"]').click();
    await page.locator('.film-review').filter({hasText:'Проверка: оценка общая'}).waitFor();
    await expectValue('4,5 / 5');
    assert.equal(await page.locator('#film-review-body').inputValue(),'');
    const review = page.locator('.film-review').filter({hasText:'Проверка: оценка общая'});
    assert.match(await review.innerText(),/Пользователь/);
    assert.match(await review.innerText(),/4,5 \/ 5/);
    assert.deepEqual(await page.locator('[data-rating-bin]').evaluateAll(b => b.map(x => Number(x.dataset.ratingBin))),[.5,1,1.5,2,2.5,3,3.5,4,4.5,5]);
    assert.equal(await page.locator('#film-rating-average').innerText(),'4,5');
    const filteredVotes = Number(await page.locator('[data-rating-bin="4.5"]').getAttribute('data-votes'));
    await page.locator('[data-rating-bin="4.5"]').click();
    assert.equal(await page.locator('.film-review').count(),filteredVotes);
    await page.locator('#film-rating-reset').click();
    const output = path.join(root,'assets/detail-previews');
    await fs.mkdir(output,{recursive:true});
    await page.locator('.film-personal-rating').screenshot({path:path.join(output,'film-rating-synced.jpg')});
    await page.locator('.film-review-composer').screenshot({path:path.join(output,'film-review-stars.jpg')});
    await page.locator('#film-ratings').screenshot({path:path.join(output,'film-rating-five-point.jpg')});
    await page.setViewportSize({width:320,height:850});
    await page.locator('.film-review-composer').scrollIntoViewIfNeeded();
    const sizes = await page.locator('.film-review-composer').evaluate(element => ({width:element.clientWidth,scroll:element.scrollWidth,row:element.querySelector('.film-review-rating-row').getBoundingClientRect().width}));
    assert.ok(sizes.scroll <= sizes.width + 1,JSON.stringify(sizes));
    await page.locator('.film-review-composer').screenshot({path:path.join(output,'film-review-stars-mobile.jpg')});
    await page.setViewportSize({width:1440,height:1000});
    const other = await context.newPage();
    await other.goto(url,{waitUntil:'domcontentloaded'});
    await other.locator('#film-review-stars [data-rating-star="3"]').press('Enter');
    await other.locator('#film-review-stars [data-rating-star="3"]').press('ArrowLeft');
    await expectValue('2,5 / 5');
    await other.locator('#kd-profile-button').click();
    await other.locator('#kd-signout').click();
    assert.equal(await other.locator('#star-rating button').evaluateAll(buttons => buttons.every(button => button.matches(':disabled'))),true,'Logout disables controls in the current tab');
    assert.equal(await other.locator('#film-review-form').isVisible(),false);
    await page.waitForFunction(() => document.querySelector('#rating-widget-container').disabled);
    assert.equal(await disabled(),true,'Logout in another tab disables rating');
    assert.equal(await page.locator('#film-review-form').isVisible(),false);
    await page.reload({waitUntil:'domcontentloaded'});
    assert.equal(await disabled(),true);
    await page.locator('[data-rating-login]').click();
    await expectValue('2,5 / 5');
    assert.deepEqual(errors,[],'No JavaScript errors');
    console.log('PASS: guest gate, login/logout, two-way stars, half-stars, reset, reload, account author, five-point histogram, cross-tab sync and 320px layout.');
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
