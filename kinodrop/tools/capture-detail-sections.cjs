const path=require('node:path');
const {chromium}=require(process.env.KINODROP_PLAYWRIGHT||'playwright');
(async()=>{
  const root=path.resolve(__dirname,'..'),address=process.argv[2];if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(address))throw new Error('Use local server URL');
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:1050},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(address+'/site/rate-series.html');await page.locator('[data-season-guide]>button').first().waitFor();
    await page.locator('.series-intro').scrollIntoViewIfNeeded();await page.locator('.series-intro').screenshot({path:path.join(root,'movie_parser/preview/series-new-facts.png')});
    await page.locator('.detail-company-link').click();await page.waitForFunction(()=>[...document.querySelectorAll('#series-studio .film-related-card:not([hidden]) img')].every(img=>{img.loading='eager';return img.complete&&img.naturalWidth>0;}));
    await page.locator('#series-studio').screenshot({path:path.join(root,'movie_parser/preview/series-hbo-shelf.png')});
    await page.goto(address+'/site/'+encodeURIComponent('страница с оцениванием фильмов')+'/film_258687.html');
    await page.locator('#film-studio').scrollIntoViewIfNeeded();await page.waitForFunction(()=>[...document.querySelectorAll('#film-studio .film-related-card:not([hidden]) img')].every(img=>{img.loading='eager';return img.complete&&img.naturalWidth>0;}));
    await page.locator('#film-studio').screenshot({path:path.join(root,'movie_parser/preview/film-studio-real.png')});
    await page.goto(address+'/admin/');await page.locator('[data-movie]').first().waitFor();await page.getByRole('tab',{name:'Где посмотреть',exact:true}).click();await page.locator('#watch-kind').selectOption('series');
    await page.screenshot({path:path.join(root,'movie_parser/preview/watch-editor-real.png'),fullPage:true});
    if(errors.length)throw new Error(errors.join('\n'));console.log('Real series facts, HBO shelf, film studio shelf and viewing editor captured without runtime errors.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
