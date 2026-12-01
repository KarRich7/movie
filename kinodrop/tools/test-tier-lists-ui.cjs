// Isolated accounts and temporary SQLite data; never changes the user's lists.
const {chromium} = require('C:/Users/vysot/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const fs = require('node:fs/promises');
const path = require('node:path');

const python = `
from pathlib import Path
import tempfile, threading, sys
from movie_parser.gui import PanelServer
with tempfile.TemporaryDirectory(dir=Path.cwd()) as directory:
    with PanelServer(('127.0.0.1',0), directory) as server:
        def finish():
            sys.stdin.readline()
            server.shutdown()
        threading.Thread(target=finish,daemon=True).start()
        print(server.server_port,flush=True)
        server.serve_forever()
`;
(async () => {
  const root = path.resolve(__dirname,'..');
  const server = spawn('python',['-u','-c',python],{cwd:root,stdio:['pipe','pipe','inherit']});
  let browser;
  try {
    const [chunk] = await once(server.stdout,'data');
    const port = Number(String(chunk).trim()); assert(port > 0);
    const address = `http://127.0.0.1:${port}`;
    browser = await chromium.launch({headless:true,executablePath:'C:/Users/vysot/AppData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe'});
    const context = await browser.newContext({viewport:{width:1440,height:1100},reducedMotion:'reduce'});
    const page = await context.newPage(), errors = [];
    page.on('pageerror',error => errors.push(error.message));
    await page.goto(address+'/site/tier-lists.html',{waitUntil:'domcontentloaded'});
    await page.locator('#tl-feed[aria-busy="false"]').waitFor();
    assert.equal(await page.locator('.tl-list-card').count(),4);
    await fs.mkdir(path.join(root,'assets/tier-lists/previews'),{recursive:true});
    await page.screenshot({path:path.join(root,'assets/tier-lists/previews/desktop.png'),fullPage:true});
    {
      const builder = await context.newPage(); builder.on('pageerror',error => errors.push(error.message));
      await builder.goto(address+'/site/tier-lists.html',{waitUntil:'domcontentloaded'});
      await builder.locator('#tl-feed[aria-busy="false"]').waitFor();
      await builder.locator('[data-tl-create]').first().click();
      await builder.locator('#tl-next').click();
      assert.equal(await builder.locator('#tl-title').getAttribute('aria-invalid'),'true');
      assert.equal(await builder.locator('#tl-metadata').isVisible(),true,'An empty title keeps the first step open');
      await builder.locator('#tl-theme-presets [data-tl-preset="editorial-fromsoftware"]').click();
      assert.equal(await builder.locator('#tl-item-picker').isVisible(),true,'A ready theme opens card selection');
      assert.equal(await builder.locator('.tl-chosen-item').count(),5);
      await builder.locator('[data-tl-go="1"]').click();
      await builder.locator('#tl-theme-presets [data-tl-preset="editorial-hanks"]').click();
      assert.equal(await builder.locator('.tl-chosen-item').count(),4,'Changing a ready theme replaces its card set');
      await builder.locator('#tl-chosen-undo').click();
      assert.equal(await builder.locator('.tl-chosen-item').count(),5,'A theme replacement can be undone with its previous cards');
      assert.equal(await builder.locator('#tl-subject').inputValue(),'FromSoftware');
      await builder.locator('#tl-next').click();
      await builder.locator('#tl-open-custom').click();
      await builder.locator('#tl-custom-title').fill('Своя игра без постера');
      await builder.locator('#tl-add-custom').click();
      assert.equal(await builder.locator('.tl-chosen-item').count(),6);
      await builder.locator('[data-tl-remove-chosen]').last().click();
      assert.equal(await builder.locator('.tl-chosen-item').count(),5);
      await builder.locator('#tl-chosen-undo').click();
      assert.equal(await builder.locator('.tl-chosen-item').count(),6,'Removing a card can be undone');
      await builder.locator('#tl-next').click();
      assert.equal(await builder.locator('#tl-publish').isDisabled(),true,'Unranked cards prevent publication with a visible hint');
      await builder.locator('#tl-pool [data-tl-item]').first().press('Enter');
      await builder.locator('[data-tl-move="S"]').first().press('Enter');
      assert.equal(await builder.locator('#tl-pool [data-tl-item]').count(),5);
      await builder.locator('#tl-undo').click();
      assert.equal(await builder.locator('#tl-pool [data-tl-item]').count(),6,'A move can be undone');
      assert.equal(await builder.locator('#tl-pool [data-tl-item]').first().getAttribute('aria-pressed'),'true','Undo retains the selected card');
      await builder.locator('[data-tl-move="S"]').first().waitFor({state:'visible'});
      await builder.locator('[data-tl-move="S"]').first().press('Enter');
      await builder.locator('#tl-scoring .tl-card-options summary').click();
      await builder.locator('#tl-return-pool').click();
      assert.equal(await builder.locator('#tl-pool [data-tl-item]').count(),6,'Cards can be returned without removing them');
      while (await builder.locator('#tl-pool [data-tl-item]').count()) {
        await builder.locator('#tl-pool [data-tl-item]').first().press('Enter');
        await builder.locator('[data-tl-move="A"]').first().press('Enter');
      }
      assert.equal(await builder.locator('#tl-publish').isDisabled(),false);
      await builder.locator('#tl-previous').click();
      assert.equal(await builder.locator('.tl-chosen-item').count(),6,'Going back retains chosen cards');
      await builder.locator('#tl-next').click();
      await builder.waitForFunction(() => document.querySelector('#tl-save-status').textContent.includes('сохранён'));
      await builder.reload({waitUntil:'domcontentloaded'});
      await builder.locator('#tl-workspace[data-step="3"]').waitFor();
      assert.equal(await builder.locator('#tl-board [data-tl-item]').count(),6,'Reload restores both the step and the rankings');
      await builder.evaluate(() => scrollTo(0,0));
      await builder.screenshot({path:path.join(root,'assets/tier-lists/previews/builder-templates-desktop.png'),fullPage:true});
      await builder.evaluate(() => { document.documentElement.style.zoom = '2'; });
      assert.equal(await builder.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true,'Ranking layout fits at 200% zoom');
      await builder.locator('#tl-previous').click();
      assert.equal(await builder.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true,'Card picker fits at 200% zoom');
      await builder.evaluate(() => { document.documentElement.style.zoom = ''; document.documentElement.dir = 'rtl'; });
      assert.equal(await builder.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true,'Card picker also fits when mirrored');
      await builder.locator('#tl-next').click();
      assert.equal(await builder.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true,'Ranking layout also fits when mirrored');
      await builder.evaluate(() => { document.documentElement.dir = 'ltr'; });
      const touchContext = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
      const touch = await touchContext.newPage(); touch.on('pageerror',error => errors.push(error.message));
      await touch.goto(address+'/site/tier-lists.html',{waitUntil:'domcontentloaded'});
      await touch.locator('#tl-feed[aria-busy="false"]').waitFor();
      await touch.locator('[data-tl-create]').first().click();
      await touch.evaluate(() => scrollTo(0,0));
      await touch.screenshot({path:path.join(root,'assets/tier-lists/previews/builder-theme-mobile.png'),fullPage:true});
      await touch.locator('#tl-back').click();
      await touch.locator('#tl-starter-list [data-tl-preset="editorial-hanks"]').click();
      await touch.evaluate(() => scrollTo(0,0));
      await touch.screenshot({path:path.join(root,'assets/tier-lists/previews/builder-cards-mobile.png'),fullPage:true});
      await touch.locator('#tl-next').click();
      await touch.locator('#tl-pool [data-tl-item]').first().tap();
      assert.equal(await touch.locator('#tl-mobile-score').isVisible(),true,'Tapping a poster opens a simple score picker');
      assert.equal(await touch.locator('#tl-mobile-score').evaluate(el => { const r=el.getBoundingClientRect(); return r.top>=0 && r.bottom<=innerHeight; }),true,'The score picker stays within the touch viewport');
      await touch.screenshot({path:path.join(root,'assets/tier-lists/previews/builder-select-mobile.png'),fullPage:false});
      await touch.keyboard.press('Escape');
      assert.equal(await touch.locator('#tl-mobile-score').isVisible(),false,'Escape dismisses the score picker without changing the list');
      assert.equal(await touch.locator('#tl-pool [data-tl-item]').count(),4);
      await touch.locator('#tl-pool [data-tl-item]').first().tap();
      await touch.locator('#tl-mobile-score [data-tl-move="S"]').tap();
      while (await touch.locator('#tl-pool [data-tl-item]').count()) {
        await touch.locator('#tl-pool [data-tl-item]').first().tap();
        await touch.locator('#tl-mobile-score [data-tl-move="B"]').tap();
      }
      assert.equal(await touch.locator('#tl-publish').isDisabled(),false,'Touch users can complete a list without dragging');
      await touch.locator('#tl-board [data-tl-item]').nth(2).tap();
      await touch.locator('#tl-mobile-score details summary').click();
      assert.equal(await touch.locator('#tl-mobile-left').isDisabled(),false);
      await touch.locator('#tl-mobile-left').tap();
      assert.match(await touch.locator('#tl-mobile-order-note').innerText(),/: 1 из 3/,'Touch users can reorder a level');
      await touch.keyboard.press('Escape');
      for (const width of [320,390,768,1024]) {
        await touch.setViewportSize({width,height:900});
        assert.equal(await touch.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true,`Ranking step fits ${width}px`);
        await touch.locator('#tl-previous').click();
        assert.equal(await touch.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true,`Card picker fits ${width}px`);
        await touch.locator('#tl-next').click();
      }
      await touch.setViewportSize({width:390,height:844});
      await touch.evaluate(() => scrollTo(0,0));
      await touch.screenshot({path:path.join(root,'assets/tier-lists/previews/builder-ranking-mobile.png'),fullPage:true});
      await touchContext.close(); await builder.close();
      // Keep the existing public/account scenarios independent of builder drafts.
      await page.evaluate(() => localStorage.removeItem('kinodrop-tier-draft:v2:guest'));
      console.log('Detailed builder checks passed: validation, presets, custom cards, remove/undo, return, step preservation, touch and responsive steps.');
    }
    await page.locator('[data-tl-category="games"]').click();
    assert.equal(await page.locator('.tl-list-card').count(),1);
    await page.locator('#tl-feed-search').fill('невозможный поиск');
    assert.equal(await page.locator('.tl-list-card').count(),0);
    await page.locator('#tl-feed-search').fill('');
    await page.locator('[data-tl-category="all"]').click();
    await page.locator('#kd-signin').click();
    assert(await page.locator('#tl-auth').isVisible(),'Header opens actual tier authentication');
    await page.locator('#tl-auth-close').click();
    await page.locator('[data-tl-create]').first().click();
    await page.locator('#tl-title').fill('Тестовая подборка сообщества');
    await page.locator('#tl-category').selectOption('movies');
    await page.locator('#tl-topic').selectOption('actor');
    await page.locator('#tl-subject').fill('Том Хэнкс');
    await page.screenshot({path:path.join(root,'assets/tier-lists/previews/builder-theme-desktop.png'),fullPage:true});
    await page.locator('#tl-next').click();
    assert.equal(await page.locator('#tl-metadata').isVisible(),false,'Theme fields are hidden while choosing cards');
    await page.locator('#tl-match-subject').check();
    assert((await page.locator('[data-tl-add]').count()) >= 4,'Actor filter includes matching films');
    await page.locator('[data-tl-add]').first().click();
    assert.equal(await page.locator('#tl-next').isDisabled(),true,'The second step explains the two-card minimum');
    await page.locator('[data-tl-add][aria-pressed="false"]').first().click();
    assert.equal(await page.locator('#tl-next').isDisabled(),false);
    assert.equal(await page.locator('.tl-chosen-item').count(),2,'Chosen cards are visible beside the catalog');
    await page.evaluate(() => scrollTo(0,0));
    await page.screenshot({path:path.join(root,'assets/tier-lists/previews/builder-cards-desktop.png'),fullPage:true});
    await page.locator('#tl-next').click();
    assert.equal(await page.locator('#tl-pool [data-tl-item]').count(),2);
    await page.locator('#tl-pool [data-tl-item]').first().press('Enter');
    await page.locator('[data-tl-move="S"]').first().press('Enter');
    await page.locator('#tl-pool [data-tl-item]').first().press('Enter');
    await page.locator('[data-tl-move="A"]').first().press('Enter');
    assert.equal(await page.locator('#tl-pool [data-tl-item]').count(),0);
    await page.evaluate(() => scrollTo(0,0));
    await page.screenshot({path:path.join(root,'assets/tier-lists/previews/builder-ranking-desktop.png'),fullPage:true});
    await page.waitForFunction(() => document.querySelector('#tl-save-status').textContent.includes('сохранён'));
    await page.reload({waitUntil:'domcontentloaded'});
    await page.locator('#tl-workspace:not([hidden])').waitFor();
    assert.equal(await page.locator('#tl-title').inputValue(),'Тестовая подборка сообщества');
    assert.equal(await page.locator('#tl-board [data-tl-item]').count(),2);
    await page.locator('#tl-publish').click();
    await page.locator('#tl-auth').waitFor();
    await page.locator('#tl-auth-switch').click();
    await page.locator('#tl-username').fill('tier_viewer');
    await page.locator('#tl-email').fill('tier-viewer@example.com');
    await page.locator('#tl-password').fill('test-password-123');
    await page.locator('#tl-auth-submit').click();
    await page.locator('#tl-view-actions:not([hidden])').waitFor();
    const id = new URL(page.url()).searchParams.get('list'); assert(id);
    assert(await page.locator('#tl-edit').isVisible());
    const viewerContext = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    const viewer = await viewerContext.newPage();
    viewer.on('pageerror',error => errors.push(error.message));
    await viewer.goto(address+`/site/tier-lists.html?list=${id}`,{waitUntil:'domcontentloaded'});
    await viewer.locator('#tl-view-actions:not([hidden])').waitFor();
    assert.equal(await viewer.locator('#tl-edit').isVisible(),false,'Another visitor cannot edit the author’s publication');
    assert.equal(await viewer.locator('#tl-workspace-title').innerText(),'Тестовая подборка сообщества');
    assert.equal(await viewer.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true,'Mobile viewer has no horizontal overflow');
    await viewer.screenshot({path:path.join(root,'assets/tier-lists/previews/mobile-viewer.png'),fullPage:true});
    await page.locator('#tl-back').click();
    await page.locator('[data-tl-feed="latest"]').click();
    assert.match(await page.locator('.tl-list-card').first().innerText(),/Тестовая подборка/);
    await page.locator(`[data-tl-like="${id}"]`).click();
    await page.waitForFunction(id => document.querySelector(`[data-tl-like="${id}"]`).getAttribute('aria-pressed') === 'true',id);
    await page.locator('[data-tl-feed="popular"]').click();
    assert.match(await page.locator('.tl-list-card').first().innerText(),/Тестовая подборка/);
    await viewer.goto(address+'/site/index.html',{waitUntil:'domcontentloaded'});
    await viewer.locator('[data-home-tier-grid] .tl-list-card').first().waitFor();
    await viewer.waitForFunction(() => document.querySelector('[data-home-tier-grid]').textContent.includes('Тестовая подборка'));
    await viewer.locator('[data-home-tiers="latest"]').click();
    assert.match(await viewer.locator('[data-home-tier-grid] .tl-list-card').first().innerText(),/Тестовая подборка/);
    await page.goto(address+'/site/tier-lists.html?admin=1',{waitUntil:'domcontentloaded'});
    await page.locator('#tl-feed[aria-busy="false"]').waitFor();
    await page.locator('[data-tl-create]').first().click();
    await page.locator('#tl-title').fill('Подборка от администрации');
    await page.locator('#tl-next').click();
    await page.locator('[data-tl-add]').first().click();
    await page.locator('[data-tl-add][aria-pressed="false"]').first().click();
    await page.locator('#tl-save-draft').click();
    await page.waitForFunction(() => document.querySelector('#tl-save-status').textContent.includes('Черновик сохранён в профиле'));
    assert.equal(await page.locator('#tl-item-picker').isVisible(),true,'Saving a profile draft preserves the current step');
    await page.locator('#tl-next').click();
    await page.locator('#tl-pool [data-tl-item]').first().dragTo(page.locator('[data-tl-zone="S"]'));
    await page.locator('#tl-pool [data-tl-item]').first().click();
    await page.locator('[data-tl-move="B"]').first().click();
    await page.locator('#tl-publish').click();
    await page.locator('#tl-view-actions:not([hidden])').waitFor();
    const adminID = new URL(page.url()).searchParams.get('list');
    const editorial = await page.request.get(address+'/api/tiers/list/'+adminID);
    assert.equal((await editorial.json()).editorial,true);
    await page.locator('#tl-edit').click();
    await page.locator('#tl-save-draft').click();
    await page.waitForFunction(() => document.querySelector('#tl-save-status').textContent.includes('В общей ленте его нет'));
    assert.equal((await viewer.request.get(address+'/api/tiers/list/'+adminID)).status(),404,'Unpublishing hides the draft from visitors');
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true,'Mobile editor has no horizontal overflow');
    await page.screenshot({path:path.join(root,'assets/tier-lists/previews/mobile-editor.png'),fullPage:true});
    await page.locator('#kd-profile-button').click();
    await page.locator('#kd-signout').click();
    await page.locator('#kd-signin:not([hidden])').waitFor();
    assert.equal(await page.locator('#tl-workspace').isVisible(),false,'Signing out closes the private workspace');
    assert.equal((await (await page.request.get(address+'/api/tiers/session')).json()).user,null);
    await page.goto(address+'/site/tier-lists.html',{waitUntil:'domcontentloaded'});
    await page.locator('#tl-feed[aria-busy="false"]').waitFor();
    await page.screenshot({path:path.join(root,'assets/tier-lists/previews/mobile.png'),fullPage:true});
    for (const width of [320,768,1024]) {
      await page.setViewportSize({width,height:900});
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true,`No overflow at ${width}px`);
    }
    await page.goto(address+'/admin/',{waitUntil:'domcontentloaded'});
    await page.locator('#tiers-tab').click();
    assert.equal(await page.locator('#tiers-panel').isVisible(),true,'Tier editor is reachable in the admin panel');
    assert.equal(await page.locator('#tiers-panel a').getAttribute('href'),'/site/tier-lists.html?admin=1');
    await page.goto(address+'/site/tier-lists.html',{waitUntil:'domcontentloaded'});
    // Static/offline mode must remain usable without pretending to publish.
    await page.route('**/api/**',route => route.fulfill({status:503,contentType:'application/json',body:'{"message":"Offline"}'}));
    await page.reload({waitUntil:'domcontentloaded'});
    await page.locator('#tl-connection:not([hidden])').waitFor();
    assert.equal(await page.locator('.tl-list-card').count(),4);
    assert.deepEqual(errors,[]);
    console.log('Tier UI passed: filters, header login, actor filtering, keyboard and drag ranking, guest draft reload, registration and publication, independent visitor, likes/popularity, homepage feed, admin publishing, private unpublishing, mobile and offline.');
  } finally {
    if (browser) await browser.close();
    server.stdin.end('\n');
    await once(server,'exit');
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
