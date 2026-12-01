// Cache only the explicit artwork URLs in the tier-list starter catalog.
import {readFile,writeFile,mkdir,stat,rename,unlink} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
const exec = promisify(execFile);
const file = 'assets/tier-lists/seeds.js';
const source = await readFile(file,'utf8');
const data = JSON.parse(source.replace(/^window\.KinoDropTierSeeds = /,'').trim().replace(/;$/,''));
const manifest = JSON.parse(await readFile('assets/tier-lists/sources.json','utf8').catch(() => '[]'));
await mkdir('assets/tier-lists/posters',{recursive:true});
const queue = data.catalog.filter(item => /^https?:\/\//.test(item.poster));
await Promise.all(Array.from({length:3},async () => {
  while (queue.length) {
    const item = queue.shift(), url = item.poster;
    const target = `assets/tier-lists/posters/${createHash('sha256').update(url).digest('hex').slice(0,16)}.jpg`;
    try {
      if (!(await stat(target).catch(() => null))) {
        await exec('curl.exe',['--fail','--location','--silent','--show-error','--max-time','20',url,'--output',target+'.part']);
        const bytes = await readFile(target+'.part');
        if (bytes.length < 1000 || bytes[0] !== 255 || bytes[1] !== 216) throw new Error('Expected JPEG artwork');
        await rename(target+'.part',target);
      }
      item.poster = target;
      if (!manifest.some(entry => entry.url === url)) manifest.push({id:item.id,url,path:target});
      console.log('Cached',item.title);
    } catch (error) { await unlink(target+'.part').catch(() => {}); console.log('Kept remote poster:',item.title,error.message.split('\n')[0]); }
  }
}));
await writeFile(file,'window.KinoDropTierSeeds = '+JSON.stringify(data,null,2)+';\n');
await writeFile('assets/tier-lists/sources.json',JSON.stringify(manifest,null,2)+'\n');
