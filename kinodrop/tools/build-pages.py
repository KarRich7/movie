"""Publish the static KinoDrop frontend, with media supplied by its API host."""
import argparse
from pathlib import Path
import posixpath
import re
import shutil
import sys
from urllib.parse import quote, unquote

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from movie_parser.hosting import CATALOG_FOLDER, normalize_origin, public_file

EXTENSIONS = r'jpg|jpeg|png|webp|avif|gif|ico|mp4|webm|glb'
MEDIA = re.compile(
    rf"(?P<quote>[\"'`])(?P<path>(?:(?:\.\./)*)"
    rf"(?:(?:{re.escape(CATALOG_FOLDER)}/|[^\s\"'`<>]+/)?"
    rf"(?:assets|awards|catalog-media|trailers)/[^\s\"'`<>]+|"
    rf"film_\d+)\.(?:{EXTENSIONS}))(?P=quote)",
    re.I,
)
CSS_MEDIA = re.compile(rf'url\((?P<path>(?:\.\./)*(?:assets|awards|catalog-media|trailers)/[^)"\s]+\.(?:{EXTENSIONS}))\)', re.I)
SITE_RELATIVE_DATA = {
    Path(CATALOG_FOLDER) / filename
    for filename in ('catalog.json', 'catalog-data.js', 'carousels.json', 'carousels-data.js')
} | {Path('assets/trailers/manifest.json')}


def rewrite(source, name, server):
    base = '' if name in SITE_RELATIVE_DATA else name.parent.as_posix()

    def location(reference):
        decoded = unquote(reference)
        if decoded.startswith(('https://', 'http://', '//')):
            return reference
        joined = posixpath.normpath(posixpath.join(base, decoded))
        if joined.startswith('../'):
            return reference
        return f'{server}/site/' + quote(joined, safe='/-._')

    source = MEDIA.sub(lambda match: match['quote'] + location(match['path']) + match['quote'], source)
    return CSS_MEDIA.sub(lambda match: 'url(' + location(match['path']) + ')', source)


def build(output, server):
    if output.exists():
        raise FileExistsError(f'Папка уже существует: {output}')
    output.mkdir(parents=True)
    candidates = [*ROOT.iterdir()]
    for folder in ('assets', 'components', CATALOG_FOLDER):
        candidates.extend((ROOT/folder).rglob('*'))
    for path in candidates:
        relative = path.relative_to(ROOT)
        extension = path.suffix.lower()
        if not path.is_file() or path.is_symlink() or any(part.endswith('-previews') for part in relative.parts):
            continue
        if not public_file('/site/' + quote(relative.as_posix(), safe='/')):
            continue
        text_asset = extension in {'.html','.css','.js','.json'}
        if not text_asset and extension not in {'.svg','.woff','.woff2'}:
            continue
        if path.name == 'oscar-render.bundle.js':
            continue
        target = output/relative
        target.parent.mkdir(parents=True, exist_ok=True)
        if text_asset:
            target.write_text(rewrite(path.read_text(encoding='utf-8-sig'), relative, server), encoding='utf-8')
        else:
            shutil.copyfile(path,target)
    (output/'kinodrop-api-config.js').write_text(
        'window.KinoDropAPIOrigin = ' + repr(server) + ';\n', encoding='utf-8')
    (output/'.nojekyll').touch()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--api-origin', required=True)
    args = parser.parse_args()
    build(args.output, normalize_origin(args.api_origin))
