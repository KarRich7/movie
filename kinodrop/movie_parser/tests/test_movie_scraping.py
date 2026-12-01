import contextlib
import importlib.util
import io
import json
from pathlib import Path
import re
import tempfile
import unittest
from unittest.mock import patch

from movie_parser import pars, render


class Element:
    def __init__(self, value):
        self.text = value

    def get_attribute(self, name):
        return self.text if name in ('textContent', 'content') else ''


class FilmDriver:
    page_source = '<html><body>Нет актёров</body></html>'

    def __init__(self):
        self.film_id = ''
        self.closed = False

    def get(self, url):
        match = re.search(r'/film/(\d+)/', url)
        if match:
            self.film_id = match[1]

    def find_element(self, by, selector):
        if selector == '//h1':
            return Element('Фильм ' + self.film_id)
        if selector == 'body':
            return Element('У фильма пока нет наград')
        if 'Год производства' in selector:
            return Element('2020')
        if 'og:description' in selector:
            return Element('Описание фильма')
        raise LookupError(selector)

    def find_elements(self, *_):
        return []

    def execute_script(self, *_):
        return []

    def quit(self):
        self.closed = True


@unittest.skipUnless(importlib.util.find_spec('undetected_chromedriver'), 'Scraping dependencies are not installed')
class MovieScrapingTests(unittest.TestCase):
    def test_new_and_existing_films_load_settings_before_watch_links_and_do_not_leak_them(self):
        driver = FilmDriver()
        with tempfile.TemporaryDirectory(dir=render.PROJECT_DIR) as folder:
            output = Path(folder)
            old = {'id':'999802','title':'Сохранённый фильм', 'watch_vk':'https://vkvideo.ru/video-1_2',
                   'custom_star':'assets/own-star.png','original_title':'Saved title'}
            (output / 'film_999802.json').write_text(json.dumps(old), encoding='utf-8')
            with contextlib.ExitStack() as stack:
                stack.enter_context(contextlib.redirect_stdout(io.StringIO()))
                stack.enter_context(patch('undetected_chromedriver.Chrome', return_value=driver))
                stack.enter_context(patch.object(pars, 'get_installed_chrome_version', return_value=155))
                stack.enter_context(patch.object(pars.time, 'sleep'))
                stack.enter_context(patch.object(pars, 'find_vk_trailer', return_value=''))
                stack.enter_context(patch.object(pars, 'download_trailer_480p', return_value=False))
                stack.enter_context(patch('movie_parser.company_credits.fetch_companies', return_value={}))
                result = pars.scrape_movies(urls='999801,999802,999803', count=0, force_reparse=True, output_dir=output)
            self.assertIsNotNone(result)
            self.assertTrue(driver.closed)
            for film_id in ('999801','999802','999803'):
                movie = json.loads((output / f'film_{film_id}.json').read_text(encoding='utf-8'))
                page = (output / f'film_{film_id}.html').read_text(encoding='utf-8')
                self.assertEqual(movie['title'], 'Фильм ' + film_id)
                self.assertNotIn('id="film-awards"', page)
                if film_id == '999802':
                    self.assertEqual(movie['watch_vk'], old['watch_vk'])
                    self.assertEqual(movie['custom_star'], old['custom_star'])
                    self.assertEqual(movie['original_title'], old['original_title'])
                else:
                    self.assertEqual(movie['watch_vk'], '')
                    self.assertEqual(movie['custom_star'], '')


if __name__ == '__main__':
    unittest.main()
