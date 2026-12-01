"""Build a Linux server archive from the public site and its local catalog."""
from argparse import ArgumentParser
from pathlib import Path
import re
import sys
import tarfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from movie_parser.hosting import CATALOG_FOLDER, SITE_ROOT_FILES, WEB_EXTENSIONS


def included(relative):
    folder, *tail = relative.parts
    if any(part.startswith('.') or part in {'__pycache__', 'preview', 'tests'} or part.endswith('-previews')
           for part in relative.parts):
        return False
    if len(relative.parts) == 1:
        return folder in SITE_ROOT_FILES or bool(re.fullmatch(r'kinodrop-[\w-]+\.(?:css|js)', folder))
    if folder in {'assets', 'components'}:
        return relative.suffix.lower() in WEB_EXTENSIONS and relative.name not in {
            'oscar-render.bundle.js', 'oscar-studio-film.mp4', 'oscar_trophy.glb',
        }
    if folder in {'movie_parser', 'admin_panel'}:
        return relative.suffix.lower() in {'.py', '.json', '.js', '.html', '.css', '.txt', '.md'}
    if folder == CATALOG_FOLDER:
        return relative.suffix.lower() in WEB_EXTENSIONS
    if folder == 'база данных':
        return relative.name.endswith('.schema.sql') or relative.name in {'movies.sqlite3', 'series.sqlite3'}
    if folder == 'deploy':
        return len(tail) == 1 and (relative.name == 'Caddyfile' or relative.suffix in {
            '.md', '.sh', '.service', '.timer', '.filter', '.txt',
        })
    return relative.as_posix() == 'tools/archived-pages/games.html.in'


def package(destination):
    destination = destination.resolve()
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_suffix('.partial')
    folders = ('assets', 'components', 'movie_parser', 'admin_panel', CATALOG_FOLDER, 'база данных', 'deploy')
    files = [*ROOT.iterdir(), ROOT / 'tools/archived-pages/games.html.in']
    for folder in folders:
        files.extend((ROOT / folder).rglob('*'))
    try:
        with tarfile.open(temporary, 'w:gz', compresslevel=2) as archive:
            for path in sorted(files):
                relative = path.relative_to(ROOT)
                if path.is_file() and not path.is_symlink() and included(relative):
                    archive.add(path, arcname='kinodrop-site/' + relative.as_posix(), recursive=False)
        temporary.replace(destination)
    finally:
        temporary.unlink(missing_ok=True)
    return destination


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('destination', type=Path)
    print(package(parser.parse_args().destination))
