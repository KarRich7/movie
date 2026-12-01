"""Cache original public award photographs. Does not modify image pixels."""
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import json
from pathlib import Path
import shutil
from urllib.request import Request, urlopen
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DIRECTORY = ROOT / 'assets/awards/trophies'
DIRECTORY.mkdir(exist_ok=True)
SOURCES = json.loads((ROOT / 'assets/awards/trophy-sources.json').read_text(encoding='utf-8'))


def cache(entry):
    key, source = entry
    try:
        if source.get('local'):
            path = ROOT / source['local']
        else:
            matches = list(DIRECTORY.glob(key + '-source.*'))
            if matches:
                path = matches[0]
            else:
                request = Request(source['imageUrl'], headers={'User-Agent':'Mozilla/5.0'})
                with urlopen(request, timeout=45) as response:
                    data = response.read()
                original = Image.open(BytesIO(data))
                extension = {'JPEG':'.jpg','PNG':'.png','WEBP':'.webp'}[original.format]
                path = DIRECTORY / (key + '-source' + extension)
                path.write_bytes(data)
        original = Image.open(path)
        alpha = original.convert('RGBA').getchannel('A').getextrema()
        transparent = alpha[0] == 0 and alpha[1] == 255
        result = {'source':str(path.relative_to(ROOT)).replace('\\','/'), 'size':original.size, 'alpha':alpha}
        if transparent:
            target = DIRECTORY / (key + '-cutout' + path.suffix)
            if not target.exists():
                shutil.copy2(path,target)
            result['ready'] = str(target.relative_to(ROOT)).replace('\\','/')
        cutout = DIRECTORY / (key + '-cutout.png')
        if cutout.exists():
            alpha = Image.open(cutout).convert('RGBA').getchannel('A')
            if alpha.getextrema()[0] == 0 and alpha.getextrema()[1] >= 250:
                result['ready'] = str(cutout.relative_to(ROOT)).replace('\\','/')
        return key,result
    except Exception as error:
        return key,{'error':str(error)}


with ThreadPoolExecutor(max_workers=6) as executor:
    results = dict(executor.map(cache,SOURCES.items()))
(DIRECTORY / 'source-status.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
for key,result in results.items():
    print(key,json.dumps(result,ensure_ascii=False),flush=True)
