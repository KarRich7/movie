from http.cookiejar import CookieJar
import json
from pathlib import Path
import tempfile
import threading
import unittest
from urllib.error import HTTPError
from urllib.request import HTTPCookieProcessor, Request, build_opener

from movie_parser.gui import PanelServer
from movie_parser.series_ratings import RatingError, SeriesRatings


class SeriesRatingTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parents[2])
        self.addCleanup(self.temp.cleanup)
        self.output = Path(self.temp.name)
        self.show = {'id': 'tvmaze_82', 'title': 'Тест', 'episodes': [{'id': 1, 'season': 1, 'number': 1}]}
        self.source = self.output / 'series_tvmaze_82.json'
        self.source.write_text(json.dumps(self.show), encoding='utf-8')
        self.store = SeriesRatings(self.output)
        self.viewer, self.token = self.store.viewer('')
        self.other, _ = self.store.viewer('')

    def test_real_averages_edit_delete_and_persistence(self):
        self.assertEqual(self.store.snapshot('tvmaze_82', self.viewer), {'episodes': {}})
        self.assertEqual(self.store.viewer(self.token), (self.viewer, None))
        self.store.vote('tvmaze_82', 1, 4, self.viewer)
        result = self.store.vote('tvmaze_82', 1, 5, self.other)['episodes']['1']
        self.assertEqual(result, {'average': 4.5, 'count': 2, 'own': 5})
        self.assertIsNone(self.store.snapshot('tvmaze_82', 'guest')['episodes']['1']['own'])
        self.store.vote('tvmaze_82', 1, 3, self.viewer)
        result = SeriesRatings(self.output).snapshot('tvmaze_82', self.viewer)['episodes']['1']
        self.assertEqual(result, {'average': 4, 'count': 2, 'own': 3})
        self.store.vote('tvmaze_82', 1, None, self.viewer)
        self.assertEqual(self.store.snapshot('tvmaze_82', self.viewer)['episodes']['1'], {'average': 5, 'count': 1, 'own': None})
        self.store.vote('tvmaze_82', 1, None, self.other)
        self.assertEqual(self.store.snapshot('tvmaze_82', self.viewer), {'episodes': {}})

    def test_reject_unknown_episodes_invalid_scores_and_series(self):
        for score in (True, False, 0, 5.5, -1, 3.3, '4', {}, float('nan'), float('inf')):
            with self.subTest(score=score), self.assertRaises(RatingError):
                self.store.vote('tvmaze_82', 1, score, self.viewer)
        for series_id, episode in (('tvmaze_82', 999), ('tvmaze_99', 1), ('../test', 1)):
            with self.subTest(series_id=series_id), self.assertRaises(RatingError):
                self.store.vote(series_id, episode, 4, self.viewer)

    def test_parser_refresh_does_not_remove_votes(self):
        self.store.vote('tvmaze_82', 1, 4.5, self.viewer)
        self.show['episodes'][0]['name'] = 'Обновлённое название'
        self.source.write_text(json.dumps(self.show), encoding='utf-8')
        self.assertEqual(self.store.snapshot('tvmaze_82', self.viewer)['episodes']['1']['average'], 4.5)

    def test_http_cookie_shared_average_and_origin(self):
        with PanelServer(('127.0.0.1', 0), self.output) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            root = f'http://127.0.0.1:{server.server_port}/api/series/ratings?series=tvmaze_82'
            cookies = CookieJar()
            first = build_opener(HTTPCookieProcessor(cookies))
            second = build_opener(HTTPCookieProcessor(CookieJar()))
            def call(client, score='get', headers=None):
                data = None if score == 'get' else json.dumps({'series': 'tvmaze_82', 'episode': 1, 'score': score}).encode()
                with client.open(Request(root, data=data, headers={'Content-Type': 'application/json', **(headers or {})}), timeout=5) as response:
                    self.assertEqual(response.headers['Cache-Control'], 'no-store')
                    return json.load(response)
            try:
                self.assertEqual(call(first), {'episodes': {}})
                self.assertIn('HttpOnly', next(iter(cookies))._rest)
                self.assertEqual(call(first, 4)['episodes']['1']['count'], 1)
                self.assertEqual(call(first, 4.5)['episodes']['1']['count'], 1)
                self.assertEqual(call(second, 3.5)['episodes']['1']['average'], 4)
                self.assertEqual(call(first)['episodes']['1']['own'], 4.5)
                self.assertEqual(call(second)['episodes']['1']['own'], 3.5)
                with self.assertRaises(HTTPError) as error:
                    call(first, 1, {'Origin': 'https://example.com'})
                self.assertEqual(error.exception.code, 403)
                error.exception.close()
                with self.assertRaises(HTTPError) as error:
                    call(first, 3.3)
                self.assertEqual(error.exception.code, 400)
                error.exception.close()
                self.assertEqual(call(first, None)['episodes']['1']['count'], 1)
            finally:
                server.shutdown()
                thread.join(timeout=3)
