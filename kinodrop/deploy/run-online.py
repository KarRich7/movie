"""Publish a dedicated KinoDrop copy from this Windows PC."""
import argparse
from contextlib import ExitStack
import json
import msvcrt
from pathlib import Path
import re
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import time
from urllib.error import URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
import webbrowser

from drive_media import copy_media, google_folder


ROOT = Path(__file__).resolve().parents[1]
RUNTIME = ROOT / '.kinodrop-online'
SITE = RUNTIME / 'Site'
SEED = ROOT / 'Сборка к защите/KinoDrop/Site'
PUBLIC_URL = re.compile(r'https://[a-z0-9][a-z0-9-]+\.(?:(?:app\.)?lhr\.life|lhr\.rocks|trycloudflare\.com)')
CREATION = subprocess.CREATE_NO_WINDOW


def local_port():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


def drive_worker(stop):
    status = RUNTIME / 'Google Диск.txt'
    delay = 15
    while not stop.is_set():
        drive = google_folder(RUNTIME)
        if drive:
            try:
                copied = copy_media(SITE, drive / 'KinoDrop' / 'media')
                status.write_text(f'Медиа в папке Google Диска. Файлов обновлено: {copied}.\n', encoding='utf-8-sig')
                delay = 300
            except OSError as error:
                status.write_text(f'Не удалось скопировать медиа: {error}\n', encoding='utf-8-sig')
        else:
            status.write_text('Ожидает подключения Google Диска для компьютеров.\n', encoding='utf-8-sig')
            delay = 15
        stop.wait(delay)


def prepare_site():
    if not SITE.exists():
        staging = RUNTIME / 'Недособранная копия'
        shutil.copytree(SEED, staging, dirs_exist_ok=True, ignore=shutil.ignore_patterns(
            '__pycache__', 'users.sqlite3*', 'tiers.sqlite3*', 'series_ratings.sqlite3*',
        ))
        staging.replace(SITE)
    bundled = SITE / 'runtime/python.exe'
    if not bundled.is_file():
        raise RuntimeError('В комплекте KinoDrop отсутствует встроенный Python.')
    return bundled


def wait_for_url(log, tunnel, pattern):
    until = time.monotonic() + 42
    while time.monotonic() < until:
        if match := pattern.search(log.read_text(encoding='utf-8', errors='replace')):
            return match.group()
        if tunnel.poll() is not None:
            break
        time.sleep(.25)
    raise RuntimeError('Не удалось получить публичную ссылку. Подробности в tunnel.log.')


def tunnel_command(port, cloudflare, devtunnel):
    if devtunnel:
        return [RUNTIME / 'bin/devtunnel.exe', 'host', devtunnel]
    if cloudflare:
        executable = RUNTIME / 'bin/cloudflared.exe'
        return [executable, 'tunnel', '--no-autoupdate', '--protocol', 'http2',
                '--url', f'http://127.0.0.1:{port}']
    if not (RUNTIME / 'localhost-run.known_hosts').is_file():
        raise RuntimeError('В папке .kinodrop-online отсутствует проверенный ключ localhost.run.')
    return ['ssh.exe', '-F', 'none', '-T', '-oBatchMode=yes', '-oStrictHostKeyChecking=yes',
            '-oUserKnownHostsFile=localhost-run.known_hosts', '-oHostKeyAlgorithms=ssh-ed25519',
            '-oIdentityAgent=none', '-oIdentityFile=none', '-oExitOnForwardFailure=yes',
            '-oConnectTimeout=12', '-oServerAliveInterval=30', '-R', f'80:127.0.0.1:{port}',
            'nokey@localhost.run']


def password_hash(edge):
    login = RUNTIME / 'Доступ к админке.txt'
    password = None
    if login.is_file():
        for line in login.read_text(encoding='utf-8-sig').splitlines():
            if line.startswith('Пароль: '):
                password = line.removeprefix('Пароль: ')
    if not password:
        password = secrets.token_urlsafe(27)
        login.write_text(f'Имя пользователя: kinodrop\nПароль: {password}\n', encoding='utf-8-sig')
    return subprocess.check_output(
        [edge, 'hash-password', '--algorithm', 'bcrypt'], input=password + '\n',
        encoding='utf-8', creationflags=CREATION,
    ).strip()


def edge_config(port, backend, origin, hashed):
    host = urlsplit(origin).netloc
    upstream = f'reverse_proxy 127.0.0.1:{backend} {{'
    template = (ROOT / 'deploy/Caddyfile').read_text(encoding='utf-8')
    storage = (RUNTIME / 'caddy-state').as_posix()
    options = f'{{\n admin off\n persist_config off\n storage file_system {{\n  root "{storage}"\n }}\n}}\n'
    return options + (template
        .replace('KINODROP_DOMAIN {', f'http://:{port} {{\n\tbind 127.0.0.1')
        .replace('KINODROP_PASSWORD_HASH', hashed)
        .replace('basicauth', 'basic_auth')
        .replace('@operator path', f'@http not header X-Forwarded-Proto https\n\tredir @http {origin}{{uri}} 308\n\t@operator path')
        .replace('reverse_proxy 127.0.0.1:8080 {',
                 f'{upstream}\n\t\t\theader_up Host {host}\n\t\t\theader_up X-Forwarded-Proto https'))


def wait_for_page(address, seconds, *, local=False):
    until = time.monotonic() + seconds
    while time.monotonic() < until:
        try:
            headers = {'Accept': 'application/json'}
            if local:
                headers['X-Forwarded-Proto'] = 'https'
            request = Request(address + '/healthz', headers=headers)
            with urlopen(request, timeout=4) as response:
                if json.load(response) == {'status': 'ok'}:
                    return True
        except (URLError, OSError, ValueError):
            time.sleep(.65)
    return False


def run(open_browser, cloudflare, local_only, devtunnel, edge_port, frontend_origin):
    stop_file = RUNTIME / 'stop'
    stop_file.unlink(missing_ok=True)
    shortcut = RUNTIME / 'Ссылка на KinoDrop.url'
    shortcut.unlink(missing_ok=True)
    site_python = prepare_site()
    edge = RUNTIME / 'bin/caddy.exe'
    if not local_only and not edge.is_file():
        raise RuntimeError('В папке .kinodrop-online/bin нужен Caddy.')
    processes = []
    stopped = threading.Event()
    with ExitStack() as logs:
        def launch(command, logfile, directory=RUNTIME):
            log = logs.enter_context((RUNTIME / logfile).open('wb'))
            child = subprocess.Popen(command, cwd=directory, stdout=log, stderr=subprocess.STDOUT,
                                     creationflags=CREATION)
            processes.append(child)
            return child
        try:
            backend_port = local_port()
            app = [site_python, '-X', 'utf8', '-m', 'movie_parser.gui', '--no-browser', '--port', str(backend_port)]
            if local_only:
                origin = f'http://127.0.0.1:{backend_port}'
                launch(app, 'python.log', SITE)
                if not wait_for_page(origin, 16):
                    raise RuntimeError('Не открылся локальный сервер. Подробности в python.log.')
                homepage = origin + '/site/index.html'
            else:
                edge_port = edge_port or local_port()
                pattern = PUBLIC_URL
                if devtunnel:
                    pattern = re.compile(rf'https://[a-z0-9-]+-{edge_port}\.[a-z0-9-]+\.devtunnels\.ms(?=/|[,\s])')
                connector = launch(tunnel_command(edge_port, cloudflare, devtunnel), 'tunnel.log')
                origin = wait_for_url(RUNTIME / 'tunnel.log', connector, pattern)
                app.extend(['--public-origin', origin])
                if devtunnel:
                    app.extend(['--devtunnel-port', str(edge_port)])
                if frontend_origin:
                    app.extend(['--frontend-origin', frontend_origin])
                launch(app, 'python.log', SITE)
                config = RUNTIME / 'Caddyfile'
                config.write_text(edge_config(edge_port, backend_port, origin, password_hash(edge)), encoding='utf-8')
                launch([edge, 'run', '--config', config, '--adapter', 'caddyfile'], 'caddy.log')
                if not wait_for_page(f'http://127.0.0.1:{edge_port}', 16, local=True):
                    raise RuntimeError('Локальный сервер не запустился. Проверьте caddy.log и python.log.')
                print(f'Проверяем публичный адрес {origin}', flush=True)
                if not wait_for_page(origin, 46):
                    raise RuntimeError('Публичная ссылка не отвечает. Проверьте tunnel.log.')
                homepage = origin + '/'
            shortcut.write_text(f'[InternetShortcut]\nURL={homepage}\n', encoding='ascii')
            print(f'Сайт: {homepage}\nАдминка: {origin}/admin/', flush=True)
            threading.Thread(target=drive_worker, args=(stopped,), daemon=True).start()
            if open_browser:
                webbrowser.open(homepage)
            while not stop_file.exists():
                if any(child.poll() is not None for child in processes):
                    raise RuntimeError('Соединение остановлено. Состояние в папке .kinodrop-online.')
                time.sleep(.5)
        finally:
            stopped.set()
            shortcut.unlink(missing_ok=True)
            for child in reversed(processes):
                if child.poll() is None:
                    child.terminate()
                    child.wait(timeout=8)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--no-browser', action='store_true')
    provider = parser.add_mutually_exclusive_group()
    provider.add_argument('--cloudflare', action='store_true')
    provider.add_argument('--local', action='store_true')
    provider.add_argument('--devtunnel', metavar='ID')
    parser.add_argument('--edge-port', type=int)
    parser.add_argument('--frontend-origin')
    parser.add_argument('--stop', action='store_true')
    args = parser.parse_args()
    if args.devtunnel and not args.edge_port:
        parser.error('--devtunnel требует указать настроенный порт в --edge-port.')
    if args.edge_port and not 1024 <= args.edge_port <= 65535:
        parser.error('--edge-port должен быть в диапазоне от 1024 до 65535.')
    RUNTIME.mkdir(exist_ok=True)
    if args.stop:
        (RUNTIME / 'stop').touch()
        return
    with (RUNTIME / 'run.lock').open('a+b') as lock:
        if not lock.tell():
            lock.write(b'1')
            lock.flush()
        lock.seek(0)
        try:
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            shortcut = RUNTIME / 'Ссылка на KinoDrop.url'
            if shortcut.is_file() and not args.no_browser:
                import os
                os.startfile(shortcut)
            else:
                print('KinoDrop уже запущен или ещё открывает доступ.', flush=True)
            return
        try:
            run(not args.no_browser, args.cloudflare, args.local, args.devtunnel, args.edge_port, args.frontend_origin)
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    try:
        main()
    except (RuntimeError, OSError, subprocess.SubprocessError) as error:
        print(f'KinoDrop: {error}', file=sys.stderr, flush=True)
        sys.exit(1)
