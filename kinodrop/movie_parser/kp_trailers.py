"""Save directly downloadable MP4 trailers from public Kinopoisk pages."""
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
from urllib.parse import urlsplit

from movie_parser.media import mp4_duration


ORIGIN = 'https://www.kinopoisk.ru'
PAGE_HOSTS = {'kinopoisk.ru', 'www.kinopoisk.ru'}
MP4_HOSTS = PAGE_HOSTS | {'st.kp.yandex.net', 'kp.cdn.yandex.net', 'strm.yandex.net', 'video.kinopoisk.ru'}
MAX_BYTES = 80 * 1024 * 1024


def public_url(address, hosts):
    try:
        url = urlsplit(address or '')
        return url if url.scheme == 'https' and url.netloc.lower() in hosts else None
    except ValueError:
        return None


def cache_mp4(address, destination):
    import requests

    url = public_url(address, MP4_HOSTS)
    if not url or not url.path.lower().endswith('.mp4'):
        return False
    temporary = None
    try:
        with requests.get(address, stream=True, timeout=(6, 12), allow_redirects=False) as response:
            if response.status_code != 200 or response.headers.get('Content-Type', '').split(';')[0] not in {
                'video/mp4', 'application/octet-stream',
            }:
                return False
            length = response.headers.get('Content-Length', '')
            if length.isdecimal() and int(length) > MAX_BYTES:
                return False
            destination.parent.mkdir(exist_ok=True, parents=True)
            with NamedTemporaryFile(dir=destination.parent, prefix='.trailer-', suffix='.mp4', delete=False) as file:
                temporary = Path(file.name)
                size = 0
                for chunk in response.iter_content(128 * 1024):
                    size += len(chunk)
                    if size > MAX_BYTES:
                        return False
                    file.write(chunk)
            if length.isdecimal() and not response.headers.get('Content-Encoding') and size != int(length):
                return False
        if not mp4_duration(temporary):
            return False
        temporary.replace(destination)
        return True
    except (OSError, requests.RequestException):
        return False
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def cache_kinopoisk_trailer(driver, kind, number, output, preferred='', log=print):
    from selenium.common.exceptions import WebDriverException
    from movie_parser.pars import check_kinopoisk_verification

    number = str(number)
    if kind not in {'film', 'series'} or not re.fullmatch(r'[1-9][0-9]{0,9}', number):
        return '', ''
    relative = f'trailers/kp-{kind}_{number}.mp4'
    local = Path(output) / relative
    match = re.compile(rf'/(?:film|series)/{number}/video/[0-9]+/?')

    def trailer_page(address):
        url = public_url(address, PAGE_HOSTS)
        return ORIGIN + url.path if url and match.fullmatch(url.path) else ''

    page = trailer_page(preferred)
    if local.is_file() and mp4_duration(local):
        return page, relative

    def visit(address):
        driver.get(address)
        check_kinopoisk_verification(driver)
        if not public_url(driver.current_url, PAGE_HOSTS):
            raise RuntimeError('Страница трейлера недоступна.')

    try:
        if not page:
            visit(f'{ORIGIN}/{kind}/{number}/video/type/1/')
            links = driver.execute_script("""
                return [...document.querySelectorAll('a[href*="/video/"]')].map(a =>
                    [a.href, (a.textContent || a.title || '').trim().toLowerCase()]);
            """) or []
            options = [(trailer_page(href), name) for href, name in links if 'трейлер' in name and 'фан' not in name]
            ranked = sorted(((link, name) for link, name in options if link), key=lambda option: (
                'русск' not in option[1] and 'дублир' not in option[1],
            ))
            if not ranked:
                return '', ''
            page = ranked[0][0]
        visit(page)
        if not trailer_page(driver.current_url):
            return page, ''
        sources = driver.execute_script("""
            const sources = [...document.querySelectorAll(
                'video[src], video source[src], a[download][href], ' +
                'meta[property="og:video"], meta[property="og:video:secure_url"], ' +
                'meta[itemprop="contentUrl"], link[itemprop="contentUrl"]'
            )].map(node => node.src || node.href || node.content);
            for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
                try {
                    for (const item of [].concat(JSON.parse(script.textContent) || [])) {
                        for (const video of [...(item['@graph'] || []), item, ...[].concat(item.trailer || [])]) {
                            if ([].concat(video['@type']).includes('VideoObject')) sources.push(video.contentUrl);
                        }
                    }
                } catch {}
            }
            return sources.filter(value => typeof value === 'string' && value);
        """) or []
        for address in dict.fromkeys(sources):
            if cache_mp4(address, local):
                log(f'⬇️ Сохранён трейлер Кинопоиска: {relative}')
                return page, relative
    except (RuntimeError, WebDriverException) as error:
        log(f'⚠️ Страница трейлера Кинопоиска недоступна: {str(error).splitlines()[0]}')
    return page, ''
