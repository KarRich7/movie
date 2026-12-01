"""Locate a mounted Google Drive and copy KinoDrop media between two folders."""
import ctypes
from pathlib import Path
import shutil
import sys

SITE_DIRS = ('assets', 'страница с оцениванием фильмов')
MEDIA = {'.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.svg', '.ico', '.mp4', '.webm', '.glb'}


def google_folder(settings):
    configured = Path(settings) / 'drive-folder.txt'
    if configured.is_file():
        selected = Path(configured.read_text(encoding='utf-8-sig').strip())
        if selected.is_absolute() and selected.is_dir():
            return selected
        return None

    if sys.platform != "win32":
        return None
    win = ctypes.windll.kernel32
    available = win.GetLogicalDrives()
    folders = []
    for index in range(26):
        if not available & (1 << index):
            continue
        drive = f'{chr(65 + index)}:\\'
        label = ctypes.create_unicode_buffer(256)
        if not win.GetVolumeInformationW(drive, label, len(label), None, None, None, None, 0):
            continue
        if not label.value.casefold().startswith(('google drive', 'google диск')):
            continue
        folders.extend(folder for name in ('My Drive', 'Мой диск')
                       if (folder := Path(drive) / name).is_dir())
    return folders[0] if len(folders) == 1 else None


def copy_media(site, destination):
    transferred = 0
    for folder in SITE_DIRS:
        for source in (site / folder).rglob('*'):
            if source.suffix.lower() not in MEDIA or source.is_symlink() or not source.is_file():
                continue
            relative = source.relative_to(site)
            if any(part.endswith('-previews') for part in relative.parts):
                continue
            target = destination / relative
            details = source.stat()
            if target.is_file():
                current = target.stat()
                if current.st_size == details.st_size and current.st_mtime >= details.st_mtime - 2:
                    continue
            target.parent.mkdir(parents=True, exist_ok=True)
            temporary = target.with_name(target.name + '.copy-part')
            try:
                shutil.copy2(source, temporary)
                temporary.replace(target)
                transferred += 1
            finally:
                temporary.unlink(missing_ok=True)
    return transferred


