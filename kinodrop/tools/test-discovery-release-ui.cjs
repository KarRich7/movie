/* Isolated Chrome integration check. No site settings or personal browser profile are edited. */
const fs=require('node:fs/promises'),path=require('node:path'),{spawn}=require('node:child_process'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.argv[2]||path.join(root,'tools/release-qa'));
const chrome=process.env.KINODROP_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const python=process.env.KINODROP_PYTHON||'C:/Users/vysot/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn,label,timeout=20000){const end=Date.now()+timeout;while(Date.now()<end){const value=await fn();if(value)return value;await pause(100);}throw new Error('Timeout: '+label);}
let server,browser,ws;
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
  const profile=path.join(out,'release-test-profile-'+Date.now());
  await fs.mkdir(profile);
  let address='',serverError='';
  server=spawn(python,['admin_panel/server.py','--port','0','--no-browser'],{cwd:root,windowsHide:true,env:{...process.env,PYTHONIOENCODING:'utf-8'},stdio:['ignore','pipe','pipe']});
  server.stdout.on('data',chunk=>{address+=chunk;});server.stderr.on('data',chunk=>{serverError+=chunk;});
  const origin=await until(()=>address.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0],'local server '+serverError);
  const adminFixture=await (await fetch(origin+'/api/admin/state')).json();
  const publicPath=path.join(root,'страница с оцениванием фильмов/carousels.json');
  const fixture=JSON.parse(await fs.readFile(publicPath,'utf8'));
  const trailer=fixture.pages.movies.new.items.find(item=>/\.mp4(?:[?#]|$)/i.test(item.trailer||''))?.trailer;
  assert(trailer,'An existing uploaded MP4 is required');
  for(const page of ['movies','series','games']){
    const original=fixture.pages[page].soon.items[0]||fixture.pages[page].new.items[0];
    fixture.pages[page].soon={...fixture.pages[page].soon,enabled:true,items:[{...original,releaseDate:'2026-10-22',rating:9.9,trailer}]};
  }
  fixture.pages.games.soon.items[0].trailers=[{src:trailer+'#first',title:'Трейлер 1'},{src:trailer+'#second',title:'Игровой процесс'}];
  fixture.pages.games.soon.items[0].poster=fixture.pages.games.new.items[0].poster;
  fixture.pages.series.new={...fixture.pages.series.new,enabled:true,items:adminFixture.carouselLibrary.series.filter(item=>['series:44776','series:44458','series:44778'].includes(item.sourceId)).map(item=>({...item,trailer}))};
  browser=spawn(chrome,['--headless=new','--no-first-run','--no-default-browser-check','--disable-extensions','--window-size=1280,900','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
  const devtools=await until(async()=>{try{return (await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).trim().split('\n');}catch{return null;}},'Chrome debugger');
  ws=new WebSocket('ws://127.0.0.1:'+devtools[0]+devtools[1]);
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
  ws.addEventListener('message',event=>{
    const message=JSON.parse(event.data);
    if(message.id){const item=pending.get(message.id);if(item){pending.delete(message.id);message.error?item.reject(new Error(message.error.message)):item.resolve(message.result);}}
    else for(const callback of handlers.get(message.method)||[])Promise.resolve(callback(message.params)).catch(error=>errors.push(error.message));
  });
  const target=await send('Target.createTarget',{url:'about:blank'},true);
  session=(await send('Target.attachToTarget',{targetId:target.targetId,flatten:true},true)).sessionId;
  await send('Runtime.enable');await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  handlers.set('Runtime.exceptionThrown',[event=>errors.push(event.exceptionDetails.exception?.description||event.exceptionDetails.text)]);
  // Supply a preview collection to otherwise empty series/game upcoming tabs,
  // and intentionally inject a stale rating to check the client's safeguard.
  handlers.set('Fetch.requestPaused',[async event=>{
    if(event.request.url.includes('api.tvmaze.com/')){await send('Fetch.failRequest',{requestId:event.requestId,errorReason:'Aborted'});return;}
    let response=fixture;
    if(event.request.url.includes('/api/admin/upload')){adminUploads.push(event.request.url);response={path:decodeURI(trailer).startsWith(adminFixture.uploadPrefix)?decodeURI(trailer).slice(adminFixture.uploadPrefix.length):decodeURI(trailer)};}
    if(event.request.url.includes('/api/admin/save')){const body=JSON.parse(event.request.postData);adminSaves.push(body);adminFixture.carousels.pages[body.page][body.slot]=structuredClone(body.carousel);response=adminFixture;}
    await send('Fetch.fulfillRequest',{requestId:event.requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'application/json; charset=utf-8'}],body:Buffer.from(JSON.stringify(response)).toString('base64')});
  }]);
  await send('Fetch.enable',{patterns:[{urlPattern:'*api.tvmaze.com/shows/*/episodes',requestStage:'Request'},{urlPattern:'*carousels.json',requestStage:'Request'},{urlPattern:'*/api/admin/save',requestStage:'Request'},{urlPattern:'*/api/admin/upload*',requestStage:'Request'}]});
  const report=[];
  for(const page of (process.env.KINODROP_QA_ONLY==='admin'?[]:process.env.KINODROP_QA_ONLY?[process.env.KINODROP_QA_ONLY]:['games','movies','series'])){
    await send('Page.navigate',{url:origin+'/site/'+page+'.html'});
    await until(()=>read(`!!document.querySelector('#collection-soon-tab')`),page+' tabs');
    if(page==='movies'){
      await until(()=>read(`(()=>{const v=document.querySelector('.spotlight-slide[data-active=true] video');return v&&!v.hidden&&!v.paused&&v.currentTime>0;})()`),'initial autoplay',30000);
      if(await read(`document.querySelector('.spotlight-slide[data-active=true] video').muted`)){
        assert.equal(await read(`document.querySelector('[data-mute]').dataset.soundBlocked`),'true');
        await click('[data-mute]');
        await until(()=>read(`!document.querySelector('.spotlight-slide[data-active=true] video').muted`),'initial sound activation');
      }
    }
    if(page==='series'){
      await until(()=>read(`!!document.querySelector('[data-series-trailer]')&&!document.querySelector('[data-series-trailer]').disabled`),'new seasons play button');
      await pause(3400);
      assert.equal(await read(`(()=>{const v=document.querySelector('[data-series-video]');return v.hidden&&v.paused&&v.currentTime===0;})()`),true,'new seasons must remain on poster without a click');
      assert.equal(await read(`document.querySelectorAll('[data-episode-prev],[data-episode-next],[data-season]').length`),0,'no episode arrows or older season selectors');
      const center=await read(`(()=>{const scene=document.querySelector('.series-cinema').getBoundingClientRect(),play=document.querySelector('[data-series-trailer]').getBoundingClientRect();return {dx:Math.abs((play.x+play.width/2)-(scene.x+scene.width/2)),dy:Math.abs((play.y+play.height/2)-(scene.y+scene.height/2))};})()`);
      assert(center.dx<1&&center.dy<1,'play button centered on poster');
      await screenshot('series-new-season-poster.png');
      await click('[data-series-trailer]');
      await until(()=>read(`(()=>{const v=document.querySelector('[data-series-video]');return !v.hidden&&!v.paused&&v.currentTime>0;})()`),'new season manual trailer');
      await click('[data-show-next]');
      const latestSeason=await read(`(()=>{const show=JSON.parse(document.querySelector('#discover-data').textContent).episodeHub.shows.find(show=>show.label==='Тед Лассо');return Math.max(...show.episodes.filter(e=>e.airdate<=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Yekaterinburg',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())&&(!e.airstamp||Date.parse(e.airstamp)<=Date.now())).map(e=>e.season));})()`);
      await until(()=>read(`document.querySelector('[data-current-season]').textContent===${JSON.stringify('Сезон '+latestSeason)}`),'latest Ted Lasso season only');
      assert.equal(await read(`document.querySelector('.episode-code').textContent.startsWith('S'+${latestSeason})`),true);
      await pause(3400);
      assert.equal(await read(`document.querySelector('[data-series-video]').hidden`),true,'switching show must not start another trailer');
    }
    await click('#collection-soon-tab');
    await until(()=>read(`!!document.querySelector('#collection-hero [data-release-date]')`),page+' countdown');
    const score=page==='movies'?'.spotlight-slide[data-active=true] .spotlight-meta':page==='series'?'.series-cinema-score':'.console-score';
    const state=await read(`(()=>{const score=document.querySelector(${JSON.stringify(score)}),timer=document.querySelector('#collection-hero [data-release-date]');return {ratingVisible:score?${page==='movies'?`(score.textContent.includes('9.9')||score.textContent.includes('/ 10'))`:`getComputedStyle(score).display!=='none'`}:false,parts:timer.querySelectorAll('[data-release-part]').length,date:timer.dataset.releaseDate,copy:timer.textContent,oldEpisodes:${page==='series'?`document.querySelectorAll('.episode-chart button').length`:'0'}};})()`);
    assert.equal(state.ratingVisible,false,page+' rating');assert.equal(state.parts,4);assert.equal(state.oldEpisodes,0);
    await screenshot('release-'+page+'-desktop.png');
    const videoSelector=page==='movies'?'.spotlight-slide[data-active=true] video':page==='series'?'[data-series-video]':'.console-inline-video';
    if(page==='series'){
      await pause(3400);
      assert.equal(await read(`(()=>{const v=document.querySelector('[data-series-video]');return v.hidden&&v.paused;})()`),true,'upcoming must remain on poster without a click');
      await click('[data-series-trailer]');
    }
    await until(()=>read(`(()=>{const v=document.querySelector(${JSON.stringify(videoSelector)});return v&&!v.hidden&&!v.paused&&v.currentTime>0;})()`),page+(page==='series'?' manual playback':' autoplay'),30000);
    let playback=await read(`(()=>{const v=document.querySelector(${JSON.stringify(videoSelector)});return {muted:v.muted,time:v.currentTime};})()`);
    if(playback.muted){await click(page==='movies'?'[data-mute]':page==='series'?'[data-video-sound]':'[data-game-sound]');await until(()=>read(`!document.querySelector(${JSON.stringify(videoSelector)}).muted`),page+' sound');}
    if(page==='series'){
      assert.equal(await read(`document.querySelector('[data-series-trailer]').hidden`),true);
      assert.equal(await read(`document.querySelectorAll('[data-video-tools] button').length`),1);
      assert.equal(await read(`document.querySelector('[data-series-video]').controls`),false);
      await screenshot('series-playing.png');
      await click('[data-video-sound]');await key('Escape',27);
      assert.equal(await read(`document.querySelector('[data-series-trailer]').hidden`),false);
      await click('[data-series-trailer]');
      await until(()=>read(`!document.querySelector('[data-series-video]').hidden`),'series manual playback');
      assert.equal(await read(`document.querySelector('[data-series-trailer]').hidden`),true);
      const selectedTitle=await read(`document.querySelector('[data-series-title]').textContent`);
      await read(`(()=>{const v=document.querySelector('[data-series-video]');v.currentTime=${fixture.pages.movies.new.items.find(item=>item.trailer===trailer).trailerDuration}-.3;v.playbackRate=16;})()`);
      await until(()=>read(`document.querySelector('[data-series-video]').hidden&&!document.querySelector('[data-series-trailer]').hidden`),'trailer completion restores poster and play button');
      assert.equal(await read(`document.querySelector('[data-series-title]').textContent`),selectedTitle,'completion keeps the same show');
      await pause(3400);
      assert.equal(await read(`document.querySelector('[data-series-video]').hidden`),true,'finished trailer must not restart automatically');
    }
    if(page==='games'){
      assert.equal(await read(`document.querySelectorAll('.console-trailer-tile').length`),2);
      assert.equal(await read(`document.querySelector('.console-game img').src`),new URL(fixture.pages.games.soon.items[0].poster,origin+'/site/').href);
      await click('[data-game-shot-next]');
      assert.equal(await read(`document.querySelector('.console-shot[data-active=true]').dataset.mediaTitle`),'Игровой процесс');
      assert.equal(await read(`document.querySelectorAll('.console-inline-video').length`),0,'previous video disposed');
      await until(()=>read(`document.querySelector('.console-inline-video')?.currentTime>0`),'second game trailer');
      await screenshot('games-second-trailer.png');
      await read(`(()=>{const v=document.querySelector('.console-inline-video');v.currentTime=${fixture.pages.movies.new.items.find(item=>item.trailer===trailer).trailerDuration}-.3;v.playbackRate=16;})()`);
      await until(()=>read(`document.querySelector('.console-shot[data-active=true]').dataset.mediaKind==='photo'`),'trailer completion advances to photo');
      await click('[data-game-shot-prev]');
      await until(()=>read(`document.querySelector('.console-inline-video')?.currentTime>0`),'return to second trailer');
    }
    const first=await read(`document.querySelector('#collection-hero [data-release-part=seconds]').textContent`);
    await pause(1200);
    const second=await read(`document.querySelector('#collection-hero [data-release-part=seconds]').textContent`);
    assert.notEqual(first,second,page+' ticking countdown');
    await send('Emulation.setDeviceMetricsOverride',{width:320,height:760,deviceScaleFactor:1,mobile:true});
    await pause(200);
    const bounds=await read(`(()=>{const r=document.querySelector('#collection-hero .kd-countdown').getBoundingClientRect();return {left:r.left,right:r.right,width:innerWidth};})()`);
    assert(bounds.left>=0&&bounds.right<=bounds.width+.5,page+' narrow countdown fits');
    await screenshot('release-'+page+'-mobile.png');
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
    report.push({page,...state,autoplay:page!=='series',manualPlayback:page==='series',sound:true,mobileFits:true});
  }
  const checkAdmin=!process.env.KINODROP_QA_ONLY||process.env.KINODROP_QA_ONLY==='admin';
  if(checkAdmin){
  await send('Page.navigate',{url:origin+'/admin/'});
  await until(()=>read(`!!document.querySelector('#collection-title').value`),'admin load');
  await click('#carousels-tab');await click('#collection-slot');await key('ArrowDown',40);await key('Enter',13);
  await until(()=>read(`document.querySelector('#collection-slot').value==='soon'`),'admin upcoming selection');
  await until(()=>read(`!!document.querySelector('[data-collection-field=releaseDate]')`),'admin upcoming editor');
  assert.equal(await read(`document.querySelectorAll('#collection-list [data-collection-field=rating]').length`),0);
  await screenshot('release-admin.png');
  await click('#collection-page');await key('End',35);await key('Enter',13);
  await until(()=>read(`document.querySelector('#collection-page').value==='games'`),'admin games selection');
  await until(()=>read(`!!document.querySelector('[data-collection-field=poster]')`),'game tile field');
  const expectedPoster=fixture.pages.movies.soon.items[0].image;
  await fill('[data-collection-index="0"] [data-collection-field=poster]',expectedPoster);
  await key('Tab',9);
  assert.equal(await read(`document.querySelector('.collection-tile-preview img').src`),new URL(expectedPoster,origin+'/site/').href);
  await click('[data-collection-index="0"] [data-trailer-add]');
  assert.equal(await read(`document.querySelectorAll('[data-collection-index="0"] [data-trailer-index]').length`),2);
  const uploadDoc=await send('DOM.getDocument');const {nodeId:uploadInput}=await send('DOM.querySelector',{nodeId:uploadDoc.root.nodeId,selector:'[data-collection-index="0"] [data-trailer-index="1"] [data-collection-upload=trailers]'});
  await send('DOM.setFileInputFiles',{nodeId:uploadInput,files:[path.resolve(root,decodeURI(trailer.split(/[?#]/)[0]))]});
  await until(()=>read(`!!document.querySelector('[data-collection-index="0"] [data-trailer-index="1"] [data-trailer-field=src]')?.value&&!document.querySelector('#collection-save').disabled`),'second trailer upload');
  assert.equal(adminUploads.length,1);assert(adminUploads[0].includes('kind=trailer'));
  await fill('[data-collection-index="0"] [data-trailer-index="1"] [data-trailer-field=title]','Игровой процесс');
  await click('[data-collection-index="0"] [data-trailer-index="1"] [data-trailer-move="-1"]');
  assert.equal(await read(`document.querySelector('[data-collection-index="0"] [data-trailer-index="0"] [data-trailer-field=title]').value`),'Игровой процесс');
  await click('[data-collection-index="0"] [data-trailer-add]');
  await click('[data-collection-index="0"] [data-trailer-index="2"] [data-trailer-remove]');
  assert.equal(await read(`document.querySelectorAll('[data-collection-index="0"] [data-trailer-index]').length`),2);
  await click('[data-collection-index="0"] [data-collection-field=poster]');
  await screenshot('game-admin-tile-and-trailers.png');
  await click('#collection-save');
  await until(()=>read(`document.querySelector('#admin-message').textContent.includes('Подборка сохранена')`),'admin draft save');
  assert.equal(adminSaves.length,1);assert.equal(adminSaves[0].page,'games');assert.equal(adminSaves[0].slot,'soon');
  assert.equal(adminSaves[0].carousel.items[0].poster,expectedPoster);
  assert.equal(adminSaves[0].carousel.items[0].trailers.length,2);
  assert.equal(adminSaves[0].carousel.items[0].trailers[0].title,'Игровой процесс');
  await send('Emulation.setDeviceMetricsOverride',{width:375,height:800,deviceScaleFactor:1,mobile:true});
  await click('[data-collection-index="0"] [data-trailer-index="0"] [data-trailer-field=title]');
  assert(await read(`document.documentElement.scrollWidth<=innerWidth+1`),'admin mobile overflow');
  await screenshot('game-admin-mobile.png');
  }
  assert.deepEqual(errors,[],'page script errors');
  await fs.writeFile(path.join(out,'release-ui-report.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({passed:report,adminUpcomingRatingFields:0,gameAdmin:checkAdmin?{separateTile:true,upload:true,trailers:2,reorder:true,remove:true,savePayload:true}:null,errors,screenshots:out},null,2));
})().catch(async error=>{
  console.error(error.stack);console.error(JSON.stringify({errors},null,2));
  if(ws?.readyState===WebSocket.OPEN){try{console.error(JSON.stringify(await read(`(()=>{const v=document.querySelector('.spotlight-slide[data-active=true] video,[data-series-video],.console-inline-video');return {phase:document.querySelector('.feature-stage')?.dataset.phase,focused:document.activeElement?.outerHTML,visibility:document.visibilityState,status:document.querySelector('.discover-status')?.textContent,video:v?{time:v.currentTime,paused:v.paused,muted:v.muted,ready:v.readyState,error:v.error?.message,source:v.getAttribute('src')}:null};})()`),null,2));await screenshot('release-failure.png');}catch{}}
  process.exitCode=1;
}).finally(async()=>{
  if(ws?.readyState===WebSocket.OPEN){try{await send('Browser.close',{},true);}catch{}ws.close();}
  if(browser&&!browser.killed)browser.kill();if(server&&!server.killed)server.kill();
});
