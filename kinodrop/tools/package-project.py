"""Build the source and Windows starter ZIP without project photos or videos."""
import argparse
from pathlib import Path
import re
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from movie_parser.hosting import CATALOG_FOLDER

DB = 'база данных'
PORTABLE = ROOT/'Сборка к защите/KinoDrop/Site/runtime'
MATERIALS = ROOT/'Защита KinoDrop'
MEDIA = {'.jpg','.jpeg','.png','.webp','.avif','.gif','.ico','.mp4','.webm','.mov','.glb'}
PRIVATE = {'users.sqlite3','series_ratings.sqlite3','tiers.sqlite3','rclone.conf'}
DIRS = ('movie_parser','admin_panel','components','assets',CATALOG_FOLDER, DB,'deploy','tools','.github','MovieCatalogApp')
ROOT_EXTENSIONS = {'.html','.css','.js','.json','.md'}
IGNORED = {'node_modules','__pycache__','preview','design-libraries','oscar-render.bundle.js'}

START = '''@echo off
setlocal
cd /d "%~dp0Site"
runtime\\python.exe -X utf8 deploy\\start-portable.py %*
if errorlevel 1 pause
'''
HOW = '''KinoDrop · быстрый запуск

1. Распакуйте всю папку KinoDrop на Windows 10 или 11 x64.
2. Откройте «Старт.cmd». Админка откроется в браузере. Вверху есть кнопка «Открыть сайт».
3. Презентация, шпаргалка и блок-схемы лежат в папке «Материалы».

Python и зависимости уже внутри. Фото, кадры и видеоролики хранятся отдельно в Google Диске
по пути «Мой диск → KinoDrop → media». Если приложение Google Диск уже вошло в ваш аккаунт,
запуск автоматически подтянет доступные файлы в папку сайта. Для зеркальной папки укажите
путь к «Моему диску» одной строкой в файле drive-folder.txt рядом со «Старт.cmd».
Каталог, регистрация, профиль и админка запускаются с уже сохранёнными данными.

Site содержит исходники, готовые страницы, JSON и SQLite. При первом запуске создаётся
локальная база пользователей. Отметки, подборки и отзывы хранятся в ней для каждого аккаунта.
Для просмотра сайта на другом компьютере войдите в тот же серверный аккаунт либо перенесите
собственную базу данных из работающего проекта. Для публикации см. Site/deploy/README-PAGES.md.
'''


def site_files():
    for path in ROOT.iterdir():
        if path.is_file() and (path.suffix.lower() in ROOT_EXTENSIONS or path.name == '.gitignore'):
            yield path, path.name
    for name in DIRS:
        for path in (ROOT/name).rglob('*'):
            relative = path.relative_to(ROOT)
            if not path.is_file() or path.is_symlink() or path.suffix.lower() in MEDIA or path.name in PRIVATE:
                continue
            if any(part in IGNORED or part.endswith('-previews') or part.startswith('.') and part != '.github'
                   for part in relative.parts):
                continue
            if path.name.endswith(('.tmp','.partial','.rclone.conf','-wal','-shm','-journal')) or path.suffix.lower() in {'.zip','.tar','.gz','.log'}:
                continue
            if name == 'tools' and len(relative.parts) > 2 and not (
                    relative.parts[1] == 'archived-pages' and path.name.endswith('.html.in')):
                continue
            if name == 'MovieCatalogApp' and (any(part in {'bin','obj'} for part in relative.parts)
                    or path.suffix.lower() not in {'.cs','.csproj','.sln','.xaml','.md'}):
                continue
            yield path, relative.as_posix()


def package(output):
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix('.partial')
    try:
        with zipfile.ZipFile(temporary, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=3) as bundle:
            for path, name in sorted(site_files(), key=lambda entry:entry[1]):
                bundle.write(path, 'KinoDrop/Site/' + name)
            for path in sorted(PORTABLE.rglob('*')):
                if path.is_file() and '__pycache__' not in path.parts and path.suffix.lower() not in MEDIA:
                    bundle.write(path, 'KinoDrop/Site/runtime/' + path.relative_to(PORTABLE).as_posix())
            for path in sorted(MATERIALS.iterdir()):
                if path.is_file():
                    bundle.write(path, 'KinoDrop/Материалы/' + path.name)
            bundle.writestr('KinoDrop/Старт.cmd', START.replace('\n','\r\n').encode('ascii'))
            bundle.writestr('KinoDrop/Как запустить.txt', HOW.encode('utf-8-sig'))
        with zipfile.ZipFile(temporary) as bundle:
            assert bundle.getinfo('KinoDrop/Site/runtime/python.exe').file_size > 0
            assert all(Path(name).suffix.lower() not in MEDIA for name in bundle.namelist())
            assert not any(Path(name).name in PRIVATE for name in bundle.namelist())
            if failed := bundle.testzip():
                raise RuntimeError(failed)
        temporary.replace(output)
    finally:
        temporary.unlink(missing_ok=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    package(parser.parse_args().output)
