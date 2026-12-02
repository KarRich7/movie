import json
from pathlib import Path
import tempfile
import threading
import subprocess
import sys
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit
from urllib.request import Request, urlopen

from movie_parser import pars
from movie_parser.category_preview import RESULT_PREFIX, movie_list_address, scan
from movie_parser.gui import build_job_args, FormError, PanelServer, ParserJob
from movie_parser.render import DEFAULT_OUTPUT_DIR, PROJECT_DIR


class SourceSelectionTests(unittest.TestCase):
    def test_preview_counts_ordered_unique_films_on_all_public_pages(self):
        class Link:
            def __init__(self, path):
                self.path = path

            def get_attribute(self, _):
                return 'https://www.kinopoisk.ru' + self.path

        class Driver:
            def get(self, url):
                self.current_url = url
                self.page = int(parse_qs(urlsplit(url).query)['page'][0])

            def find_elements(self, _, selector):
                if 'page=' in selector:
                    return [Link('/lists/movies/top250/?page=2')]
                return [Link(path) for path in (
                    ['/film/326/', '/film/326/', '/series/10/'] if self.page == 1
                    else ['/film/326/', '/film/258687/']
                )]

        address = movie_list_address('https://www.kinopoisk.ru/lists/movies/top250/?page=4')
        driver = Driver()
        self.assertEqual(scan(driver, address, log=lambda _: None), ['326', '258687'])
        self.assertEqual(driver.page, 2)

    def test_custom_url_keeps_filters_and_existing_page(self):
        name, url, page = pars.resolve_category_source('https://www.kinopoisk.ru/lists/movies/top250/?sort=rating&page=7#list')
        self.assertEqual(page, 7)
        query = parse_qs(urlsplit(pars.category_page_url(url, 9)).query)
        self.assertEqual(query, {'sort': ['rating'], 'page': ['9']})

    def test_selected_page_overrides_page_in_url(self):
        _, url, page = pars.resolve_category_source('https://www.kinopoisk.ru/lists/movies/top250/?page=7', 3)
        self.assertEqual(page, 3)
        self.assertEqual(parse_qs(urlsplit(pars.category_page_url(url, page)).query)['page'], ['3'])

    def test_pagination_starts_at_requested_page_and_limits_unique_films(self):
        class Link:
            def __init__(self, number):
                self.number = number
            def get_attribute(self, _):
                return f'https://www.kinopoisk.ru/film/{self.number}/'
        class Driver:
            def __init__(self):
                self.visited = []
            def get(self, address):
                self.visited.append(address)
            def find_elements(self, *_):
                return [Link(value) for value in ([100, 101] if len(self.visited) == 1 else [101, 102, 103])]
        driver = Driver()
        with patch.object(pars.time, 'sleep'):
            links = pars.collect_category_movie_urls(driver, 'top250', count=3, start_page=4, log_fn=lambda _: None)
        self.assertEqual([parse_qs(urlsplit(url).query)['page'][0] for url in driver.visited], ['4', '5'])
        self.assertEqual(links, [f'https://www.kinopoisk.ru/film/{number}/' for number in [100, 101, 102]])

    def test_unknown_source_and_invalid_page_are_rejected(self):
        for source, page in [('not-a-category', 1), ('https://example.com/list/', 1), ('top250', 0), ('top250', '1.5')]:
            with self.subTest(source=source, page=page), self.assertRaises(ValueError):
                pars.resolve_category_source(source, page)


class PanelValidationTests(unittest.TestCase):
    def test_preview_import_builds_only_requested_cards(self):
        with tempfile.TemporaryDirectory(dir=PROJECT_DIR) as folder:
            for film_id in ('258687', '326'):
                path = DEFAULT_OUTPUT_DIR / f'film_{film_id}.json'
                Path(folder, path.name).write_bytes(path.read_bytes())
            other_page = Path(folder, 'film_326.html')
            other_page.write_text('Existing page', encoding='utf-8')
            job = ParserJob(folder)
            real_popen = subprocess.Popen

            def preview_child(*_, **kwargs):
                return real_popen([sys.executable, '-u', '-c', f'print({(RESULT_PREFIX + json.dumps(["258687", "326"]))!r})'], **kwargs)

            with patch('movie_parser.gui.subprocess.Popen', side_effect=preview_child):
                job.start({'mode': 'category-preview', 'list_url': ''})
                job.thread.join(timeout=10)
            preview = job.snapshot()['category']
            self.assertEqual(preview['count'], 2)
            self.assertFalse(Path(folder, 'film_258687.html').exists())
            settings = {'mode': 'list', 'kind': 'movies', 'category_id': preview['id'], 'count': 1}
            with self.assertRaises(FormError):
                job.start(dict(settings, count=3))
            job.start(settings)
            job.thread.join(timeout=15)
            self.assertEqual(job.snapshot()['status'], 'completed', '\n'.join(job.snapshot()['logs']))
            self.assertTrue(Path(folder, 'film_258687.html').is_file())
            self.assertEqual([page['name'] for page in job.snapshot()['pages']], ['film_258687.html'])
            self.assertEqual(other_page.read_text(encoding='utf-8'), 'Existing page')

    def test_one_film_and_list_arguments(self):
        self.assertEqual(build_job_args({'mode':'single','movie':'447301'}), ['--url','https://www.kinopoisk.ru/film/447301/','--count','1'])
        args = build_job_args({'mode':'list','source':'custom','list_url':'https://www.kinopoisk.ru/lists/movies/top250/?sort=rating','page':'3','count':'8','force':True})
        self.assertIn('--force', args)
        self.assertEqual(args[args.index('--start-page') + 1], '3')
        self.assertEqual(args[args.index('--count') + 1], '8')

    def test_field_errors(self):
        samples = [({'mode':'single','movie':'https://example.com/film/447301/'},'movie'), ({'mode':'single','movie':'447301, 535341'},'movie'), ({'mode':'list','source':'top250','page':'0','count':'10'},'page'), ({'mode':'list','source':'top250','page':'1','count':'1.5'},'count')]
        for data, field in samples:
            with self.subTest(data=data), self.assertRaises(FormError) as caught:
                build_job_args(data)
            self.assertEqual(caught.exception.field, field)

    def test_cached_job_runs_real_parser_and_creates_page(self):
        with tempfile.TemporaryDirectory(dir=PROJECT_DIR) as folder:
            source = DEFAULT_OUTPUT_DIR / 'film_258687.json'
            Path(folder, source.name).write_bytes(source.read_bytes())
            other = {'id':'999001','title':'Другой фильм'}
            Path(folder, 'film_999001.json').write_text(json.dumps(other), encoding='utf-8')
            Path(folder, 'film_999001.html').write_text('Existing page remains intact', encoding='utf-8')
            job = ParserJob(folder)
            job.start({'mode':'single','movie':'258687'})
            job.thread.join(timeout=15)
            self.assertFalse(job.thread.is_alive())
            state = job.snapshot()
            self.assertEqual(state['status'], 'completed', '\n'.join(state['logs']))
            self.assertEqual(state['pages'][0]['name'], 'film_258687.html')
            self.assertTrue(Path(folder, 'film_258687.html').is_file())
            self.assertTrue(Path(folder, 'movies.json').is_file())
            self.assertEqual(len(state['pages']), 1)
            self.assertEqual(Path(folder, 'film_999001.html').read_text(encoding='utf-8'), 'Existing page remains intact')

    def test_http_validation_and_local_origin(self):
        with PanelServer(('127.0.0.1', 0)) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            address = f'http://127.0.0.1:{server.server_port}'
            try:
                with urlopen(address + '/api/config') as response:
                    self.assertIn('sources', json.load(response))
                request = Request(address + '/api/start', data=b'{"mode":"single","movie":"invalid"}', headers={'Content-Type':'application/json'})
                with self.assertRaises(HTTPError) as caught:
                    urlopen(request)
                self.assertEqual(caught.exception.code, 400)
                self.assertEqual(json.loads(caught.exception.read())['field'], 'movie')
                caught.exception.close()
                external = Request(address + '/api/stop', data=b'{}', headers={'Content-Type':'application/json','Origin':'https://example.com'})
                with self.assertRaises(HTTPError) as caught:
                    urlopen(external)
                self.assertEqual(caught.exception.code, 403)
                caught.exception.close()
                with self.assertRaises(HTTPError) as caught:
                    urlopen(address + '/site/.git/config')
                self.assertEqual(caught.exception.code, 404)
                caught.exception.close()
            finally:
                server.shutdown()
                thread.join(timeout=3)

    def test_running_job_rejects_duplicate_start_and_can_be_stopped(self):
        original_popen = subprocess.Popen
        def waiting_child(*_, **kwargs):
            return original_popen([sys.executable, '-u', '-c', "print('Waiting'); import time; time.sleep(30)"], **kwargs)
        job = ParserJob()
        try:
            with patch('movie_parser.gui.subprocess.Popen', side_effect=waiting_child):
                job.start({'mode':'single','movie':'258687'})
            with self.assertRaisesRegex(RuntimeError, 'уже работает'):
                job.start({'mode':'single','movie':'447301'})
            job.stop()
            job.thread.join(timeout=8)
            self.assertEqual(job.snapshot()['status'], 'stopped')
        finally:
            if job.process and job.process.poll() is None:
                job.stop()


if __name__ == '__main__':
    unittest.main()
