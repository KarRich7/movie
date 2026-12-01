"""Build a relocatable KinoDrop folder for a Windows x64 demo."""
import argparse
from pathlib import Path
import shutil
import zipfile

ROOT = Path(__file__).resolve().parent.parent
CATALOG = 'страница с оцениванием фильмов'
MATERIALS = 'Защита KinoDrop'


START = r'''@echo off
setlocal
cd /d "%~dp0Site"
runtime\python.exe -X utf8 admin_panel\server.py %*
if errorlevel 1 pause
'''

INSTRUCTIONS = '''KinoDrop. Запуск на защите

1. Скопируйте всю папку на компьютер с 64-разрядной Windows 10 или 11.
2. Откройте «Старт.cmd». В браузере появится админка. В терминале также будет её адрес.
3. Нажмите «Открыть сайт» или «Собрать каталог» во вкладке «Парсер».
4. Откройте папку «Материалы»: презентация, PDF, шпаргалка и схемы.

Комплект включает Python и используемые библиотеки. Для работы сайта, админки,
пересборки каталога и показа «Оскара» достаточно браузера. Интернет нужен для
внешних видео и загрузки новых данных. Для сетевого парсинга нужен Google Chrome.
Для просмотра PDF достаточно Edge. Для редактирования презентации нужен
PowerPoint или совместимая программа. Схемы открываются в Draw.io.

Site содержит сайт, данные, парсер, админку и встроенный Python.
Материалы содержат файлы для выступления. В переносимой копии используется
собственное локальное хранилище аккаунтов и личных оценок.
'''


def build(destination, python_archive):
    if destination.exists():
        raise FileExistsError(f'Папка уже существует: {destination}')
    site = destination / 'Site'
    site.mkdir(parents=True)
    roots = ('index.html', 'landing.html', 'movies.html', 'series.html', 'oscars.html', 'oscar.html',
             'award-collections.html', 'awards.html', 'collection.html', 'title.html',
             'rate-series.html', 'rate-game.html', 'games.html', 'tier-lists.html')
    for path in [*(ROOT / name for name in roots), *ROOT.glob('kinodrop-*.js'), *ROOT.glob('kinodrop-*.css'),
                 ROOT / 'styles.css', ROOT / 'script.js', ROOT / 'home-refinement.css', ROOT / 'oscars.css']:
        if path.is_file():
            shutil.copy2(path,site / path.name)
    ignored = shutil.ignore_patterns('__pycache__', 'preview', 'tests', 'tmp*', '*-previews', '*.tmp',
                                     'oscar-render.bundle.js', 'oscar-studio-film.mp4', 'oscar_trophy.glb')
    for directory in ('assets', 'components', 'admin_panel', 'movie_parser', CATALOG):
        shutil.copytree(ROOT / directory, site / directory, ignore=ignored)
    archive = site / 'tools' / 'archived-pages'
    archive.mkdir(parents=True)
    # The catalog editor recognizes references saved before the game tab was disabled.
    shutil.copy2(ROOT / 'tools' / 'archived-pages' / 'games.html.in', archive)
    storage = site / 'база данных'
    storage.mkdir()
    for schema in (ROOT / 'база данных').glob('*.schema.sql'):
        shutil.copy2(schema, storage)
    for database in ('movies.sqlite3', 'series.sqlite3'):
        shutil.copy2(ROOT / 'база данных' / database, storage)
    runtime = site / 'runtime'
    with zipfile.ZipFile(python_archive) as bundle:
        bundle.extractall(runtime)
    path_config = next(runtime.glob('python*._pth'))
    path_config.write_text('python314.zip\n.\n..\nLib/site-packages\nimport site\n', encoding='ascii')
    packages = ROOT / '.venv' / 'Lib' / 'site-packages'
    if packages.is_dir():
        shutil.copytree(packages, runtime / 'Lib' / 'site-packages',
                        ignore=shutil.ignore_patterns('__pycache__', 'pip', 'pip-*.dist-info'))
    (destination / 'Старт.cmd').write_text(START, encoding='ascii')
    (destination / 'Как запустить.txt').write_text(INSTRUCTIONS, encoding='utf-8-sig')
    shutil.copytree(ROOT / MATERIALS,destination / 'Материалы')
    print(destination)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('destination', type=Path)
    parser.add_argument('--python-archive', type=Path, required=True)
    arguments = parser.parse_args()
    build(arguments.destination.resolve(), arguments.python_archive.resolve())
