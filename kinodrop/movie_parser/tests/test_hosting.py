import http.client
import json
from pathlib import Path
import threading
import unittest
from unittest.mock import patch
from urllib.parse import quote

from movie_parser.catalog_media import cache_title_images
from movie_parser.gui import PanelServer, build_job_args
from movie_parser.hosting import CATALOG_FOLDER


class PublishedPanelTests(unittest.TestCase):
    origin = 'https://kino.example.test'

    def setUp(self):
        self.server = PanelServer(('127.0.0.1', 0), public_origin=self.origin)
        self.thread = threading.Thread(target=self.server.serve_forever)
        self.thread.start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.thread.join)
        self.addCleanup(self.server.shutdown)

    def request(self, method, path, *, operator=False, headers=None, body=None):
        connection = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=5)
        values = {'Host': 'kino.example.test', 'X-Forwarded-Proto': 'https'}
        if operator:
            values['X-KinoDrop-Operator'] = '1'
        if body is not None:
            values.update({'Origin': self.origin, 'Content-Type': 'application/json'})
            body = json.dumps(body)
        try:
            connection.request(method, quote(path, safe='/%?='), body, {**values, **(headers or {})})
            response = connection.getresponse()
            return response.status, response.headers, response.read()
        finally:
            connection.close()

    def test_public_page_and_operator_routes(self):
        self.assertEqual(self.request('GET', '/')[1]['Location'], '/site/index.html')
        self.assertEqual(self.request('GET', '/site/movies.html')[0], 200)
        self.assertEqual(self.request('GET', '/healthz')[0], 200)
        for path in ['/admin/', '/admin/parser/?embedded=1', '/admin/api/config', '/admin/api/admin/state']:
            with self.subTest(path=path):
                self.assertEqual(self.request('GET', path)[0], 403)
                self.assertEqual(self.request('GET', path, operator=True)[0], 200)
        for path in ['/site/admin_panel/index.html', '/site/movie_parser/kinopoisk-media-snapshot.json',
                     f'/site/{CATALOG_FOLDER}/editorial.json', f'/site/{CATALOG_FOLDER}/template.html']:
            with self.subTest(path=path):
                self.assertEqual(self.request('GET', path, operator=True)[0], 404)

    def test_operator_mutations_require_same_origin(self):
        path = '/admin/api/start'
        for operator, origin in [(False, self.origin), (True, 'https://elsewhere.test')]:
            self.assertEqual(self.request('POST', path, operator=operator, body={}, headers={'Origin': origin})[0], 403)
        self.assertEqual(self.request('POST', path, operator=True, body={})[0], 400)
        self.assertEqual(self.request('POST', '/admin/api/open-folder', operator=True, body={})[0], 404)

    def test_devtunnel_origin_is_only_accepted_for_same_origin_operator_requests(self):
        self.server.devtunnel_origin = 'http://localhost:39451'
        path = '/admin/api/start'
        tunnel_headers = {'Origin': self.server.devtunnel_origin, 'Sec-Fetch-Site': 'same-origin'}
        self.assertEqual(self.request('POST', path, operator=True, body={}, headers=tunnel_headers)[0], 400)
        self.assertEqual(self.request('POST', path, body={}, headers=tunnel_headers)[0], 403)
        cross_site = {**tunnel_headers, 'Sec-Fetch-Site': 'cross-site'}
        self.assertEqual(self.request('POST', path, operator=True, body={}, headers=cross_site)[0], 403)
        self.assertEqual(self.request('POST', '/api/account/login', body={}, headers=tunnel_headers)[0], 403)

    def test_partial_video_response(self):
        path = f'/site/{CATALOG_FOLDER}/trailers/film_258687.mp4'
        status, headers, body = self.request('GET', path, headers={'Range': 'bytes=0-31'})
        self.assertEqual(status, 206)
        self.assertIn('ftyp', body.decode('ascii', errors='ignore'))
        self.assertEqual(len(body), 32)
        self.assertTrue(headers['Content-Range'].startswith('bytes 0-31/'))
        self.assertEqual(self.request('GET', path, headers={'Range': 'bytes=10-4'})[0], 416)
        self.assertEqual(self.request('HEAD', path)[2], b'')

    def test_normal_series_job_keeps_media_enrichment_enabled(self):
        self.assertNotIn('--no-enrich', build_job_args({'kind': 'series', 'mode': 'single', 'movie': '796660'}))

    def test_import_publishes_paths_of_saved_images(self):
        source = 'https://m.media-amazon.com/cover.jpg'
        item = {'poster': source, 'gallery': [source], 'cast': [{'name': 'Актёр', 'image': source}]}
        with patch('movie_parser.catalog_media.cache_image', side_effect=lambda _, url, relative, download: relative) as cache:
            cache_title_images(item, Path('.'), 'cast')
        cache.assert_called_once()
        self.assertTrue(item['poster'].startswith('catalog-media/stills/'))
        self.assertEqual(item['poster'], item['gallery'][0])
        self.assertEqual(item['poster'], item['cast'][0]['image'])
