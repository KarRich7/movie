// Cache existing home-page artwork; source pages use only these local files.
import { readFile, mkdir, writeFile, stat, rename } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const exec = promisify(execFile);
const sources = await Promise.all(['script.js','landing.html'].map(p=>readFile(p,'utf8')));
const previous=JSON.parse(await readFile('assets/home/sources.json','utf8').catch(()=>'[]'));
const urls = [...new Set([...previous.map(entry=>entry.original),...sources.flatMap(s=>s.match(/https:\/\/[^'"\s<>]+\.(?:jpg|png|webp)/g)||[])])];
const corrections = {
  'https://image.tmdb.org/t/p/w500/602vev0zc1XiVZJp6Yf09459TeN.jpg': 'https://image.tmdb.org/t/p/w500/602vevIURmpDfzbnv5Ubi6wIkQm.jpg',
  'https://image.tmdb.org/t/p/w500/cuV2O53rBPVGgssmu34wQ2zyY6v.jpg': 'https://static.tvmaze.com/uploads/images/original_untouched/490/1226764.jpg',
  'https://image.tmdb.org/t/p/w500/fqldf2t8ztc9aiwn397FvC2GLIx.jpg': 'https://static.tvmaze.com/uploads/images/original_untouched/536/1340287.jpg'
};
const dir='assets/home'; await mkdir(dir,{recursive:true});
const manifest=[];
const queue=urls.filter(url=>!url.includes('syfy.com')&&!url.includes('futurecdn.net'));
await Promise.all(Array.from({length:5},async()=>{
  while(queue.length){
    const original=queue.shift();const source=(corrections[original]||original).replace('/w185/','/w500/');
    const path=`${dir}/${createHash('sha256').update(source).digest('hex').slice(0,16)}.jpg`;
    try{
      if(!(await stat(path).catch(()=>null))){
        await exec('curl.exe',['--fail','--location','--silent','--show-error','--retry','2','--max-time','25',source,'--output',path+'.part']);
        const data=await readFile(path+'.part');
        if(data.length<1000||!(data[0]===255&&data[1]===216))throw Error('Not a valid JPEG');
        await rename(path+'.part',path);
      }
      manifest.push({original,source,path,bytes:(await stat(path)).size});
      console.log('OK',source);
    }catch(error){manifest.push({original,source,error:error.message});console.error('FAILED',source);}
  }
}));
await writeFile(`${dir}/sources.json`,JSON.stringify(manifest,null,2)+'\n');
if(manifest.some(entry=>entry.error))process.exitCode=1;
