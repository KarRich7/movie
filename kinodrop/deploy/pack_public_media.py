"""Package media already exposed by KinoDrop, preserving its public paths."""
import argparse
from pathlib import Path
import sys
import tarfile
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from deploy.drive_media import MEDIA, SITE_DIRS, google_folder
from movie_parser.hosting import public_file


def public_media_files(source):
    source = source.resolve()
    for folder in SITE_DIRS:
        for path in sorted((source / folder).rglob('*')):
            relative = path.relative_to(source)
            if (path.suffix.lower() not in MEDIA or not path.is_file() or path.is_symlink()
                    or not path.resolve().is_relative_to(source)
                    or any(part.endswith('-previews') for part in relative.parts)
                    or relative.parts[:2] == ('assets', 'games')):
                continue
            name = relative.as_posix()
            if public_file('/site/' + quote(name)):
                yield path, name


def package(source, output, group):
    files = [
        (path, name) for path, name in public_media_files(source)
        if (path.suffix.lower() in {'.mp4', '.webm'}) == (group == 'videos')
    ]
    if not files:
        raise ValueError(f'В папке {source} нет медиа для группы {group}.')
    with tarfile.open(output, 'w:gz', compresslevel=1) as archive:
        for path, name in files:
            archive.add(path, arcname=name, recursive=False)
    print(f'{group}: {len(files)} files, {output.stat().st_size:,} bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('group', choices=('images', 'videos'))
    parser.add_argument('--source', type=Path)
    args = parser.parse_args()
    source = args.source
    if source is None:
        drive = google_folder(ROOT / '.kinodrop-online')
        if drive is None:
            parser.error('Google Диск не подключён. Укажите проверенную копию медиа через --source.')
        source = drive / 'KinoDrop/media'
    package(source, args.output, args.group)
