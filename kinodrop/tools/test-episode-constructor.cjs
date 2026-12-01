/* Isolated Chrome integration check. No site settings or personal browser profile are edited. */
const fs=require('node:fs/promises'),path=require('node:path'),{spawn}=require('node:child_process'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.argv[2]||path.join(root,'tools/episode-qa'));
const chrome=process.env.KINODROP_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const python=process.env.KINODROP_PYTHON||'C:/Users/vysot/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn,label,timeout=20000){const end=Date.now()+timeout;while(Date.now()<end){const value=await fn();if(value)return value;await pause(100);}throw new Error('Timeout: '+label);}
let server,browser,ws,origin;
const pending=new Map(),handlers=new Map(),errors=[],adminSaves=[],adminUploads=[];
let serial=0,session;
async function send(method,params={},browserCommand=false){const id=++serial;return new Promise((resolve,reject)=>{pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params,...(!browserCommand&&session?{sessionId:session}:{})}));});}
async function read(expression){const data=await send('Runtime.evaluate',{expression,returnByValue:true});if(data.exceptionDetails)throw new Error(data.exceptionDetails.exception?.description||data.exceptionDetails.text);return data.result.value;}
async function click(selector){const doc=await send('DOM.getDocument');const {nodeId}=await send('DOM.querySelector',{nodeId:doc.root.nodeId,selector});assert(nodeId,'Missing '+selector);await send('DOM.scrollIntoViewIfNeeded',{nodeId});const box=await read(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);assert(box,'Missing '+selector);await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...box});await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...box});}
async function key(key,code){await send('Input.dispatchKeyEvent',{type:'keyDown',key,code:key,windowsVirtualKeyCode:code});await send('Input.dispatchKeyEvent',{type:'keyUp',key,code:key,windowsVirtualKeyCode:code});}
async function fill(selector,value){await click(selector);await send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});await send('Input.insertText',{text:value});}
async function screenshot(name){const result=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await fs.writeFile(path.join(out,name),Buffer.from(result.data,'base64'));}

(async()=>{
  await fs.mkdir(out,{recursive:true});
  const profile=path.join(out,'episode-test-profile-'+Date.now());await fs.mkdir(profile);
  let address='',serverErrors='';
  server=spawn(python,['-u','tools/serve-episode-fixture.py'],{cwd:root,windowsHide:true,env:{...process.env,PYTHONIOENCODING:'utf-8'},stdio:['ignore','pipe','pipe']});
  server.stdout.on('data',x=>address+=x);server.stderr.on('data',x=>serverErrors+=x);
  const info=await until(()=>{try{return JSON.parse(address.trim().split('\n').find(x=>x.startsWith('{')));}catch{return null;}},'fixture server '+serverErrors);origin=info.origin;
  const publicConfig=JSON.parse(await fs.readFile(path.join(root,'страница с оцениванием фильмов/carousels.json'),'utf8'));
  const cover=publicConfig.pages.movies.new.items.find(item=>item.image&&!/^https?:/.test(item.image))?.image||'assets/vk_banner.png';
  const imageFile=path.resolve(root,decodeURI(cover));
  browser=spawn(chrome,['--headless=new','--no-first-run','--no-default-browser-check','--disable-extensions','--window-size=1280,1000','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
  const debuggerInfo=await until(async()=>{try{return (await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).trim().split('\n');}catch{return null;}},'Chrome debugger');
  ws=new WebSocket('ws://127.0.0.1:'+debuggerInfo[0]+debuggerInfo[1]);await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
  ws.addEventListener('message',event=>{const msg=JSON.parse(event.data);if(msg.id){const p=pending.get(msg.id);if(p){pending.delete(msg.id);msg.error?p.reject(new Error(msg.error.message)):p.resolve(msg.result);}}else for(const callback of handlers.get(msg.method)||[])Promise.resolve(callback(msg.params)).catch(e=>errors.push(e.message));});
  const target=await send('Target.createTarget',{url:'about:blank'},true);session=(await send('Target.attachToTarget',{targetId:target.targetId,flatten:true},true)).sessionId;
  await send('Runtime.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false});
  handlers.set('Runtime.exceptionThrown',[event=>errors.push(event.exceptionDetails.exception?.description||event.exceptionDetails.text)]);
  await send('Page.navigate',{url:origin+'/admin/'});
  await until(()=>read(`!!document.querySelector('#collection-title').value`),'admin state');
  await click('#carousels-tab');await click('#collection-page');await key('Home',36);await key('ArrowDown',40);await key('Enter',13);
  await until(()=>read(`document.querySelector('#collection-page').value==='series'`),'series constructor');
  await click('#collection-manual');
  await fill('[data-collection-field=title]','Тестовый сериал');await fill('[data-collection-field=image]',cover);
  await click('[data-episode-action=edit]');await click('[data-episode-action=add-episode]');
  await fill('[data-episode-index="0"] [data-episode-field=name]','Старый сезон');await fill('[data-episode-index="0"] [data-episode-field=rating]','6');
  await click('[data-episode-action=add-season]');
  await fill('[data-episode-source]','IMDb');
  for(const [index,name,rating] of [[0,'Начало','8,4'],[1,'Без оценки',''],[2,'Финал','9.2'],[3,'Будущая серия','9.9']]){
    await click('[data-episode-action=add-episode]');
    await fill(`[data-episode-index="${index}"] [data-episode-field=name]`,name);
    if(rating)await fill(`[data-episode-index="${index}"] [data-episode-field=rating]`,rating);
    if(index===2){
      await fill(`[data-episode-index="2"] [data-episode-field=runtime]`,'42');
      await fill(`[data-episode-index="2"] [data-episode-field=synopsis]`,'Новый сезон подходит к финалу. История, которую добавили вручную.');
      const doc=await send('DOM.getDocument'),{nodeId}=await send('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'[data-episode-index="2"] [data-collection-upload=episode-image]'});
      await send('DOM.setFileInputFiles',{nodeId,files:[imageFile]});
      await until(()=>read(`document.querySelector('[data-episode-index="2"] [data-episode-field=image]')?.value.includes('/assets/uploads/')&&!document.querySelector('#collection-save').disabled`),'uploaded episode frame');
    }
    if(index===3){
      // Use a future date independent of the OS date-input locale.
      const doc=await send('DOM.getDocument'),{nodeId}=await send('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'[data-episode-index="3"] [data-episode-field=airdate]'});
      await send('DOM.focus',{nodeId});
      await read(`(()=>{const input=document.querySelector('[data-episode-index="3"] [data-episode-field=airdate]');input.value='2099-01-01';input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    }
  }
  await click('[data-episode-action=add-episode]');await click('[data-episode-index="4"] [data-episode-action=remove-episode]');
  assert.equal(await read(`document.querySelectorAll('[data-episode-index]').length`),4);
  await click('[data-episode-action=add-season]');await click('[data-episode-action=remove-season]');
  await click('[data-episode-index="2"]>summary');await screenshot('episode-constructor-desktop.png');
  await click('#collection-save');
  await until(()=>read(`document.querySelector('#admin-message').textContent.includes('Подборка сохранена')`),'save episodes');
  const saved=await (await fetch(origin+'/api/admin/state')).json(),card=saved.carousels.pages.series.new.items[0];
  assert.equal(card.seasons.length,2);assert.equal(card.seasons[1].episodes.length,4);assert.equal(card.seasons[1].episodes[0].rating,8.4);assert.equal(card.seasons[1].episodes[1].rating,null);assert.equal(card.seasons[1].episodes[3].airdate,'2099-01-01');
  const frame=card.seasons[1].episodes[2].image;assert(frame.startsWith(info.prefix+'/assets/uploads/'));
  const publicUrl=origin+'/site/'+encodeURI(info.prefix)+'/carousels.json';
  const published=await (await fetch(publicUrl)).json(),publishedCard=published.pages.series.new.items[0];
  assert.equal(publishedCard.manualEpisodes,true);assert.equal(publishedCard.episodes.length,5);
  await send('Page.reload');await until(()=>read(`!!document.querySelector('#collection-title').value`),'reload constructor');
  await click('#carousels-tab');await click('#collection-page');await key('Home',36);await key('ArrowDown',40);await key('Enter',13);
  await until(()=>read(`document.querySelector('[data-episode-season-select]')?.value==='1'`),'saved season selection');
  await click('[data-episode-index="2"]>summary');
  assert.equal(await read(`document.querySelector('[data-episode-index="2"] [data-episode-field=runtime]').value`),'42');
  await click('#collection-item');await key('End',35);await key('Enter',13);await click('#collection-add');
  await click('[data-collection-index="1"]>summary');
  const sourceCount=await read(`document.querySelector('[data-collection-index="1"] .episode-editor-intro>span').textContent`);
  await click('[data-collection-index="1"] [data-episode-action=edit]');
  assert.equal(await read(`document.querySelector('[data-collection-index="1"] [data-episode-season-select]').options.length`),3);
  assert.equal(await read(`document.querySelectorAll('[data-collection-index="1"] [data-episode-index]').length`),8);
  await click('[data-collection-index="1"] [data-episode-action=catalog]');
  assert.equal(await read(`document.querySelector('[data-collection-index="1"] .episode-editor-intro>span').textContent`),sourceCount);
  await click('[data-collection-index="1"] [data-collection-remove]');
  await click('#collection-save');await until(()=>read(`!document.querySelector('#collection-save').disabled`),'save after catalog reset');

  if(!await read(`document.querySelector('[data-episode-index="2"]').open`))await click('[data-episode-index="2"]>summary');
  await send('Emulation.setDeviceMetricsOverride',{width:375,height:850,deviceScaleFactor:1,mobile:true});
  await click('[data-episode-index="2"] [data-episode-field=name]');
  assert(await read(`document.documentElement.scrollWidth<=innerWidth+1`),'constructor mobile overflow');await screenshot('episode-constructor-mobile.png');
  await send('Emulation.setDeviceMetricsOverride',{width:320,height:850,deviceScaleFactor:1,mobile:true});assert(await read(`document.documentElement.scrollWidth<=innerWidth+1`),'constructor 320px overflow');
  await send('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:origin+'/site/series.html'});
  await until(()=>read(`document.querySelector('[data-series-title]')?.textContent==='Тестовый сериал'`),'manual show on homepage');
  await until(()=>read(`document.querySelectorAll('.episode-chart button').length===3`),'released and undated episodes on graph');
  assert.equal(await read(`document.querySelector('[data-current-season]').textContent`),'Сезон 2');
  assert.equal(await read(`document.querySelector('[data-season-average]').textContent`),'8.8');
  assert.equal(await read(`document.querySelector('.episode-name').textContent`),'Финал');
  assert.equal(await read(`document.querySelector('[data-rating-source]').textContent`),'IMDb');
  assert.equal(await read(`document.querySelector('[data-rating-source]').hasAttribute('href')`),false);
  assert.equal(await read(`document.querySelector('[data-episode-image]').getAttribute('src')`),new URL(frame,origin+'/site/').href);
  assert.equal(await read(`document.querySelector('.episode-date').hidden`),true);
  assert.equal(await read(`document.querySelectorAll('[data-episode-prev],[data-episode-next],[data-season]').length`),0);
  await pause(3500);assert.equal(await read(`document.querySelector('[data-series-video]').hidden`),true);
  await screenshot('manual-episodes-homepage.png');
  await click('.episode-chart button');assert.equal(await read(`document.querySelector('.episode-name').textContent`),'Начало');
  const points=await read(`[...document.querySelectorAll('.episode-chart button')].map(el=>{const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})`);
  await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...points[0]});
  await send('Input.dispatchMouseEvent',{type:'mouseMoved',button:'left',buttons:1,...points[2]});await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,...points[2]});
  assert.equal(await read(`document.querySelector('.episode-name').textContent`),'Финал');
  await send('Emulation.setDeviceMetricsOverride',{width:375,height:850,deviceScaleFactor:1,mobile:true});await screenshot('manual-episodes-homepage-mobile.png');
  assert(await read(`document.documentElement.scrollWidth<=innerWidth+1`),'homepage mobile overflow');
  assert.deepEqual(errors,[],'page errors');
  console.log(JSON.stringify({seasons:2,storedEpisodes:5,visibleLatestSeasonEpisodes:3,mean:8.8,upload:true,saveAndReload:true,futureHidden:true,blankRating:true,chartDrag:true,manualTrailer:true,mobileFits:true,errors,screenshots:out},null,2));
})().catch(async error=>{console.error(error.stack);console.error(JSON.stringify(errors));if(ws?.readyState===WebSocket.OPEN){try{console.error(await read(`document.querySelector('#admin-error')?.textContent`));await screenshot('episode-failure.png');}catch{}}process.exitCode=1;}).finally(async()=>{
  if(ws?.readyState===WebSocket.OPEN){try{await send('Browser.close',{},true);}catch{}ws.close();}
  if(browser&&!browser.killed)browser.kill();
  if(origin){try{await fetch(origin+'/__qa_stop');}catch{}}
  if(server&&server.exitCode===null){await Promise.race([new Promise(resolve=>server.once('exit',resolve)),pause(3000)]);if(server.exitCode===null)server.kill();}
});
