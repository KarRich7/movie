const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {spawn,spawnSync}=require('node:child_process');
const {chromium}=require(process.env.KINODROP_PLAYWRIGHT||'playwright');
(async()=>{
  const root=fs.realpathSync(path.resolve(__dirname,'..')),output=fs.mkdtempSync(path.join(root,'qa-detail-sections-')),python=path.join(root,'.venv/Scripts/python.exe');
  let server,browser;
  try{
    const image='https://image.tmdb.org/t/p/w300/1sIAsLSaMwm3mb7Y6jISMv56McR.jpg';
    const movie={id:'999771',title:'Фильм редактора',year:'2024',genre:'драма',topics:['Тёплый вечер'],poster:image,studios:[{name:'Студия теста'}]};
    const series={id:'tvmaze_999771',title:'Сериал редактора',year:'2021',genre:'драма',poster:image,network:'Канал теста',directors:[{name:'Режиссёр из источника',url:'https://example.com/person/1'}],episodes:[],seasons:[]};
    for(const [file,value] of [['film_999771.json',movie],['film_999772.json',{...movie,id:'999772',title:'Другой фильм'}],['series_tvmaze_999771.json',series],['series_tvmaze_999772.json',{...series,id:'tvmaze_999772',title:'Другой сериал'}]])fs.writeFileSync(path.join(output,file),JSON.stringify(value));
    const refresh=spawnSync(python,['-c',"from movie_parser.render import *; from movie_parser.series_store import load_series; from movie_parser.series_render import build_series_pages; import sys; p=Path(sys.argv[1]); build_pages(load_movies(p),DEFAULT_TEMPLATE.read_text(encoding='utf-8'),p); build_series_pages(load_series(p),p)",output],{cwd:root,windowsHide:true,encoding:'utf8',env:{...process.env,PYTHONIOENCODING:'utf-8'}});
    assert.equal(refresh.status,0,refresh.stderr);
    server=spawn(python,['-u','movie_parser/gui.py','--no-browser','--output-dir',output],{cwd:root,windowsHide:true,env:{...process.env,PYTHONIOENCODING:'utf-8'}});
    const address=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Startup timeout')),15000);server.stdout.on('data',d=>{const m=d.toString().match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});server.once('error',reject);});
    browser=await chromium.launch({channel:'chrome',headless:true});
    const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(address+'/admin/');await page.locator('[data-movie="999771"]').waitFor();
    await page.getByRole('tab',{name:'Где посмотреть',exact:true}).click();
    for(const kind of ['series','movies']){
      await page.locator('#watch-kind').selectOption(kind);await page.locator('#watch-item').selectOption(kind==='series'?'tvmaze_999771':'999771');
      await page.locator('#watch-add').click();await page.locator('[data-watch-field=name]').fill('Ресурс '+kind);await page.locator('[data-watch-field=url]').fill('https://example.com/watch/'+kind);
      const uploaded=page.waitForResponse(r=>r.url().includes('/api/admin/upload'));
      await page.locator('[data-watch-upload]').setInputFiles({name:'cover.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64')});
      assert.equal((await uploaded).status(),201);await page.locator('.watch-editor-preview').waitFor();
      const saved=page.waitForResponse(r=>r.url().endsWith('/api/admin/save'));
      await page.locator('#watch-save').click();assert.equal((await saved).status(),200);await page.getByText('Ссылки сохранены. Страница обновлена.',{exact:true}).waitFor();
      const href=await page.locator('#watch-page-link').getAttribute('href');
      const preview=await context.newPage();preview.on('pageerror',e=>errors.push(e.message));await preview.goto(address+href);
      const prefix=kind==='series'?'series':'film';
      assert.equal(await preview.locator('.detail-watch-card').getAttribute('href'),'https://example.com/watch/'+kind);
      await preview.locator('.detail-watch-card img').scrollIntoViewIfNeeded();
      await preview.waitForFunction(()=>{const img=document.querySelector('.detail-watch-card img');return img.complete&&img.naturalWidth>0;});
      for(const key of ['related','atmosphere','studio'])assert.equal(await preview.locator('#'+prefix+'-'+key).count(),1);
      assert.ok(await preview.locator('#'+prefix+'-studio .film-related-card').count()>0);
      assert.ok(await preview.locator('#'+prefix+'-studio .film-related-art').first().evaluate(el=>{const r=el.getBoundingClientRect();return r.height>r.width*1.45&&r.height<r.width*1.55;}),'Portrait posters match film cards');
      if(kind==='series'){
        assert.match(await preview.locator('.film-facts').textContent(),/Год выхода2021/);assert.match(await preview.locator('.film-facts').textContent(),/Режиссёр из источника/);
        await preview.locator('.detail-company-link').click();assert.match(preview.url(),/#series-studio$/);
        assert.ok(await preview.locator('.detail-company-link').evaluate(el=>getComputedStyle(el).textDecorationLine.includes('underline')),'Channel looks clickable');
      }
      for(const action of ['watched','favorite','planned']){
        const button=preview.locator(`.film-collection-action[data-state=${action}]`);await button.scrollIntoViewIfNeeded();
        await button.click();
        await preview.waitForFunction(action=>{const icon=document.querySelector(`.film-collection-action[data-state=${action}] svg`);return getComputedStyle(icon).transform!=='none';},action);
        await preview.waitForFunction(action=>document.querySelector(`.film-collection-action[data-state=${action}] svg`).style.transform==='',action);
      }
      await preview.emulateMedia({reducedMotion:'reduce'});await preview.locator('.film-collection-action[data-state=favorite]').click();assert.equal(await preview.locator('.film-collection-action[data-state=favorite] svg').evaluate(el=>getComputedStyle(el).transform),'none');
      await preview.locator('#'+prefix+'-watch').screenshot({path:path.join(root,'movie_parser/preview/'+prefix+'-manual-watch.png')});
      await preview.setViewportSize({width:390,height:844});assert.ok(await preview.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await preview.locator('#'+prefix+'-studio').screenshot({path:path.join(root,'movie_parser/preview/'+prefix+'-studio-mobile.png')});
      await preview.close();
    }
    await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(root,'movie_parser/preview/watch-editor-mobile.png'),fullPage:true});
    await page.reload();await page.getByRole('tab',{name:'Где посмотреть',exact:true}).click();await page.locator('#watch-kind').selectOption('series');assert.equal(await page.locator('[data-watch-field=name]').inputValue(),'Ресурс series');
    await page.locator('[data-watch-remove]').click();const removed=page.waitForResponse(r=>r.url().endsWith('/api/admin/save'));await page.locator('#watch-save').click();assert.equal((await removed).status(),200);
    assert.deepEqual(errors,[]);
    console.log('Detail sections passed: editor image upload, film/series links, save/reload/remove, distinct shelves, year/director/channel, animations, reduced motion and mobile.');
  }finally{
    await browser?.close();if(server){const ended=new Promise(r=>server.once('exit',r));server.kill();await ended;}
    const resolved=fs.realpathSync(output);if(path.dirname(resolved)!==root||!path.basename(resolved).startsWith('qa-detail-sections-'))throw new Error('Unsafe cleanup');fs.rmSync(resolved,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
