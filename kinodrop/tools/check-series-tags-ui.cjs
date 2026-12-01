// Exercise real series-tag saves in an isolated local editor/catalog.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {spawn,spawnSync}=require('node:child_process');
const {chromium}=require(process.env.KINODROP_PLAYWRIGHT||'playwright');

(async()=>{
  const root=fs.realpathSync(path.resolve(__dirname,'..'));
  const output=fs.mkdtempSync(path.join(root,'qa-series-tags-'));
  const python=path.join(root,'.venv/Scripts/python.exe');
  let server,browser;
  try{
    const film={id:'999777',title:'Фильм редактора',genre:'Драма',topics:['Тема фильма']};
    const series={id:'imdb_tt1234567',imdb_id:'tt1234567',title:'Сериал редактора',genre:'Драма',episodes:[],seasons:[]};
    const raw=JSON.stringify(film);
    fs.writeFileSync(path.join(output,'film_999777.json'),raw);
    fs.writeFileSync(path.join(output,'series_imdb_tt1234567.json'),JSON.stringify(series));
    const refresh=spawnSync(python,['-m','movie_parser.series','--refresh','--output-dir',output],{cwd:root,windowsHide:true,encoding:'utf8',env:{...process.env,PYTHONIOENCODING:'utf-8'}});
    assert.equal(refresh.status,0,refresh.stderr);
    server=spawn(python,['-u','movie_parser/gui.py','--no-browser','--output-dir',output],{cwd:root,windowsHide:true,env:{...process.env,PYTHONIOENCODING:'utf-8'}});
    const address=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Server startup timed out')),15000);server.stdout.on('data',data=>{const match=data.toString().match(/http:\/\/127\.0\.0\.1:\d+/);if(match){clearTimeout(timer);resolve(match[0]);}});server.once('error',reject);});
    browser=await chromium.launch({channel:'chrome',headless:true});
    const context=await browser.newContext({viewport:{width:1440,height:1000}});
    const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.goto(address+'/admin/');
    await page.locator('[data-movie="999777"]').waitFor();
    await page.locator('#tag-kind').selectOption('series');
    await page.getByRole('heading',{name:'Сериал редактора',exact:true}).waitFor();
    await page.locator('#tag-input').fill('Магия');
    await page.locator('#add-tag').click();
    await page.locator('#save-tags').click();
    await page.getByText('Теги сохранены. Страница сериала обновлена.',{exact:true}).waitFor();
    assert.ok((await (await page.request.get(address+'/api/admin/state')).json()).series[0].tags.includes('Магия'));
    const detail=await page.locator('#selected-link').getAttribute('href');
    const preview=await page.context().newPage();preview.on('pageerror',error=>errors.push(error.message));
    await preview.goto(address+detail);
    await preview.locator('[data-series-tag="магия"]').click();
    await preview.locator('[data-related-empty]:not([hidden])').waitFor();
    await preview.close();
    await page.getByRole('button',{name:'Удалить тег: Магия',exact:true}).click();
    const removed=page.waitForResponse(response=>response.url().endsWith('/api/admin/save'));
    await page.locator('#save-tags').click();await removed;
    await page.reload();await page.locator('[data-movie="999777"]').waitFor();
    await page.locator('#tag-kind').selectOption('series');
    assert.equal(await page.getByRole('button',{name:'Удалить тег: Магия',exact:true}).count(),0);
    assert.equal(fs.readFileSync(path.join(output,'film_999777.json'),'utf8'),raw);
    await page.setViewportSize({width:390,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.screenshot({path:path.join(root,'movie_parser/preview/series-tags-editor-mobile.png'),fullPage:true});
    assert.deepEqual(errors,[]);
    console.log('Series tag editor passed: select, add, save, clickable tag, remove, reload, film isolation and mobile.');
  }finally{
    await browser?.close();
    if(server){const ended=new Promise(resolve=>server.once('exit',resolve));server.kill();await ended;}
    const resolved=fs.realpathSync(output);
    if(path.dirname(resolved)!==root||!path.basename(resolved).startsWith('qa-series-tags-'))throw new Error('Unsafe QA cleanup path');
    fs.rmSync(resolved,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
