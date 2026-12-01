"""Restore optional media from Google Drive, then start the KinoDrop editor."""
import argparse
from pathlib import Path
import sys

SITE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SITE))
from deploy.drive_media import copy_media, google_folder


def main():
    parser = argparse.ArgumentParser(description=__doc__, add_help=False)
    parser.add_argument('--skip-media', action='store_true')
    options, remaining = parser.parse_known_args()
    if not options.skip_media:
        drive = google_folder(SITE.parent)
        if drive and (source := drive / 'KinoDrop/media').is_dir():
            print('Проверяем медиа в папке Google Диска…', flush=True)
            try:
                copied = copy_media(source, SITE)
                print(f'Восстановлено файлов: {copied}.', flush=True)
            except OSError as error:
                print(f'Часть медиа сейчас недоступна: {error}', flush=True)
        else:
            print('Для локальных фото и трейлеров подключите папку Google Диска KinoDrop/media.', flush=True)
    from movie_parser.gui import main as start_panel
    sys.argv[1:] = remaining
    start_panel(admin_default=True)


if __name__ == '__main__':
    main()
