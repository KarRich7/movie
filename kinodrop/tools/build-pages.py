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
PAGES_LOCAL_MEDIA = {
    'assets/oscar/oscar-turntable.webp',
    'assets/oscar/oscar-pedestal.webp',
}


def reference_base(reference, name):
    if reference.startswith(CATALOG_FOLDER + '/') or name in SITE_RELATIVE_DATA:
        return ''
    if (name.parts[:2] in {('assets', 'home'), ('assets', 'oscar')}
            and name.suffix == '.js' and reference.startswith('assets/')):
        return ''
    if name.parent == Path(CATALOG_FOLDER) and reference.startswith('assets/') and not reference.startswith('assets/uploads/'):
        return ''
    if name == Path('rate-series.html') and reference.startswith('catalog-media/'):
        return CATALOG_FOLDER
    return name.parent.as_posix()


def rewrite(source, name, server, media_paths=(), media_folders=(), site_prefix=''):
    def location(reference, *, template=False):
        decoded = unquote(reference)
        if decoded.startswith(('https://', 'http://', '//')):
            return reference
        joined = posixpath.normpath(posixpath.join(reference_base(decoded, name), decoded))
        if joined.startswith('../') or (joined in PAGES_LOCAL_MEDIA and (ROOT / joined).is_file()):
            return reference
        encoded = quote(joined, safe='/-._')
        if template:
            encoded = re.sub(r'%24%7B([a-zA-Z_]\w*)%7D', r'${\1}', encoded, flags=re.ASCII)
        if joined in media_paths or (template and '${' in joined and posixpath.dirname(joined) in media_folders):
            return f'{site_prefix}/{encoded}'
        return f'{server}/site/' + encoded

    def replace_media(match):
        delimiter = match['quote']
        return delimiter + location(match['path'], template=delimiter == '`') + delimiter

    source = MEDIA.sub(replace_media, source)
    return CSS_MEDIA.sub(lambda match: 'url(' + location(match['path']) + ')', source)


def build(output, server, media_root=None, site_prefix=''):
    if output.exists():
        raise FileExistsError(f'Папка уже существует: {output}')
    output.mkdir(parents=True)
    if media_root:
        from deploy.pack_public_media import public_media_files
        media_files = {name: path for path, name in public_media_files(media_root)}
    else:
        media_files = {}
    media_folders = {posixpath.dirname(name) for name in media_files}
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
        if not text_asset and extension not in {'.svg','.woff','.woff2'} and relative.as_posix() not in PAGES_LOCAL_MEDIA:
            continue
        if path.name == 'oscar-render.bundle.js':
            continue
        target = output/relative
        target.parent.mkdir(parents=True, exist_ok=True)
        if text_asset:
            content = rewrite(path.read_text(encoding='utf-8-sig'), relative, server, media_files, media_folders, site_prefix)
            target.write_text(content, encoding='utf-8')
        else:
            shutil.copyfile(path,target)
    for name, source in media_files.items():
        target = output / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
    (output/'kinodrop-api-config.js').write_text(
        'window.KinoDropAPIOrigin = ' + repr(server) + ';\n', encoding='utf-8')
    (output/'.nojekyll').touch()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--api-origin', required=True)
    parser.add_argument('--media-dir', type=Path)
    parser.add_argument('--site-prefix', default='')
    args = parser.parse_args()
    if not re.fullmatch(r'(?:/[A-Za-z0-9._-]+)*', args.site_prefix) or any(
        part in {'.', '..'} for part in args.site_prefix.split('/')
    ):
        parser.error('--site-prefix должен быть путём GitHub Pages без домена.')
    build(args.output, normalize_origin(args.api_origin), args.media_dir, args.site_prefix)
