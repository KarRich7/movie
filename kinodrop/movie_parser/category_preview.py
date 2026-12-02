"""List distinct film IDs from a public Kinopoisk collection."""
import json
import os
import re
import sys
from urllib.parse import parse_qs, urlsplit, urlunsplit

from movie_parser.pars import category_page_url, check_kinopoisk_verification, resolve_category_source


HOSTS = {'kinopoisk.ru', 'www.kinopoisk.ru'}
RESULT_PREFIX = 'KINODROP_CATEGORY_IDS '
FILM_ID = re.compile(r'/film/([1-9][0-9]{0,9})/?')
LIST_PATH = re.compile(r'/lists/movies/[a-zA-Z0-9_-]+/?')


def movie_list_address(value):
    _, address, _ = resolve_category_source(value, 1)
    parsed = urlsplit(address)
    if (parsed.netloc.lower() not in HOSTS or not LIST_PATH.fullmatch(parsed.path)
            or '/series-' in parsed.path):
        raise ValueError('Вставьте ссылку на подборку фильмов Кинопоиска.')
    return urlunsplit(('https', 'www.kinopoisk.ru', parsed.path.rstrip('/') + '/', parsed.query, ''))


def scan(driver, address, log=print, max_pages=250):
    from selenium.common.exceptions import TimeoutException
    from selenium.webdriver.support.ui import WebDriverWait

    list_path = urlsplit(address).path.rstrip('/')

    def page_links(browser):
        check_kinopoisk_verification(browser)
        current = urlsplit(browser.current_url)
        if current.hostname not in HOSTS or current.path.rstrip('/') != list_path:
            raise RuntimeError('Кинопоиск открыл другую страницу вместо списка.')
        return browser.find_elements('css selector', 'main a[href*="/film/"]') or browser.find_elements(
            'css selector', 'a[href*="/film/"]'
        )

    seen = {}
    for page in range(1, max_pages + 1):
        log(f'🔍 Читаем страницу {page}. Найдено фильмов: {len(seen)}.')
        driver.get(category_page_url(address, page))
        try:
            links = WebDriverWait(driver, 10).until(page_links)
        except TimeoutException:
            if seen and re.search(r'ничего не найдено|фильмов нет|страница не найдена', driver.find_element('tag name', 'body').text, re.I):
                return list(seen)
            raise RuntimeError(f'На странице {page} не удалось прочитать список фильмов.') from None
        previous = len(seen)
        for link in links:
            target = urlsplit(link.get_attribute('href') or '')
            film = FILM_ID.fullmatch(target.path)
            if target.hostname in HOSTS and film:
                seen[film[1]] = None
        if len(seen) == previous:
            if seen:
                return list(seen)
            raise RuntimeError('Список не содержит ссылок на фильмы.')
        numbered_pages = set()
        for link in driver.find_elements('css selector', 'a[href*="page="]'):
            target = urlsplit(link.get_attribute('href') or '')
            target_page = parse_qs(target.query).get('page', [''])[0]
            if target.hostname in HOSTS and target.path.rstrip('/') == list_path and target_page.isdecimal():
                numbered_pages.add(int(target_page))
        if numbered_pages and max(numbered_pages) <= page:
            return list(seen)
    raise RuntimeError(f'Список не закончился после {max_pages} страниц.')


def open_standard_browser():
    if os.environ.get('KINODROP_HOST_CHROMIUM') == '1':
        from movie_parser.hosting import open_published_browser
        return open_published_browser()
    from selenium import webdriver
    from selenium.common.exceptions import WebDriverException
    try:
        driver = webdriver.Chrome()
        driver.set_page_load_timeout(30)
        return driver
    except WebDriverException as error:
        raise RuntimeError('Chrome не запустился. Проверьте, что браузер установлен.') from error


if __name__ == '__main__':
    try:
        with open_standard_browser() as browser:
            ids = scan(browser, movie_list_address(sys.argv[1]))
        print(RESULT_PREFIX + json.dumps(ids))
    except (ValueError, RuntimeError) as error:
        print(f'❌ {error}')
        sys.exit(1)
