import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from movie_parser import render, series
from movie_parser.gui import build_job_args, FormError, ParserJob
from movie_parser.series_render import build_series_pages
from movie_parser.series_store import load_series, SeriesDatabase
from admin_panel.carousels import library


def sample():
    return {'id': 'tvmaze_82', 'tvmaze_id': 82, 'title': 'Тестовый сериал', 'year': '2011',
            'ratingTVmaze': 8.9, 'genre': 'Drama', 'tvmaze_url': 'https://www.tvmaze.com/shows/82',
            'episodes': [{'id': 10, 'season': 1, 'number': 1, 'name': 'Пилот', 'airdate': '2011-01-01', 'rating': {'average': 8}},
                         {'id': 11, 'season': 0, 'number': None, 'name': 'Спецвыпуск', 'rating': {}}],
            'seasons': [{'number': 0}, {'number': 1}], 'parsed_at': '2026-10-15T01:00:00+00:00'}


class ReferenceTests(unittest.TestCase):
    def test_provider_and_links_are_unambiguous(self):
        for value, expected in [('464963', ('kp',464963)), ('https://www.kinopoisk.ru/series/464963/', ('kp',464963)),
            ('https://www.kinopoisk.ru/film/464963/', ('kp',464963)), ('tvmaze:82', ('tvmaze',82)),
            ('https://www.tvmaze.com/shows/82/game-of-thrones', ('tvmaze',82))]:
            with self.subTest(value=value):
                self.assertEqual(series.parse_reference(value), expected)
        for value in ['0', '-1', '82,83', 'https://evil.com/series/82/', 'https://tvmaze.com.evil.com/shows/82', 'file:///82', 'https://user@tvmaze.com/shows/82']:
            with self.subTest(value=value), self.assertRaises(ValueError):
                series.parse_reference(value)

    def test_panel_series_arguments_and_cross_type_validation(self):
        args = build_job_args({'kind':'series','mode':'single','movie':'tt0944947'})
        self.assertEqual(args, ['--url','imdb:tt0944947','--count','1'])
        args = build_job_args({'kind':'series','mode':'list','source':'custom','list_url':'https://www.imdb.com/chart/toptv/','count':3,'page':2})
        self.assertIn('imdb', args)
        with self.assertRaises(FormError):
            build_job_args({'kind':'series','mode':'single','movie':'tvmaze:82'})
        with self.assertRaises(FormError):
            build_job_args({'kind':'series','mode':'list','source':'tvmaze','count':3,'page':2})
        with self.assertRaises(FormError):
            build_job_args({'kind':'series','mode':'list','source':'top250','count':1,'page':1})
        with self.assertRaises(FormError):
            build_job_args({'kind':'movies','mode':'list','source':'series-top250','count':1,'page':1})


class ProviderTests(unittest.TestCase):
    def test_matching_rejects_ambiguous_names_and_remakes(self):
        shows = [{'show': {'id':1,'name':'Example','premiered':'2000-01-01'}}, {'show': {'id':2,'name':'Example','premiered':'2020-01-01'}}]
        self.assertIsNone(series.match_tvmaze({'title':'Example'}, search=lambda _: shows))
        self.assertEqual(series.match_tvmaze({'title':'Example','year':'2020'}, search=lambda _: shows), 2)
        self.assertIsNone(series.match_tvmaze({'title':'Example','year':'2021'}, search=lambda _: shows))

    def test_tvmaze_ratings_are_not_kinopoisk_ratings(self):
        def fetch(path):
            if '?embed=' in path:
                return {'name':'Example','premiered':'2000-01-01','rating':{'average':8.5}}
            if '/episodes' in path:
                return [{'id':1,'season':0,'number':None,'name':'Special','summary':'<p>Text &amp; more</p>'}]
            return [{'number':0}]
        result = series.fetch_tvmaze(82, fetch=fetch)
        self.assertNotIn('ratingKP', result)
        self.assertEqual(result['ratingTVmaze'], 8.5)
        self.assertEqual(result['episodes'][0]['summary'], 'Text & more')
        self.assertIsNone(result['episodes'][0]['number'])

    def test_refresh_keeps_identity_local_fields_and_missing_episodes(self):
        old = {**sample(), 'kinopoisk_id':'464963','title':'Русское имя','topics':['Мой тег']}
        refreshed = series.merge_show({'id':'kp_464963','kinopoisk_id':'464963','title':'Новое русское имя','sources':{'metadata':'Кинопоиск'}}, [old])
        self.assertEqual(refreshed['id'], 'tvmaze_82')
        self.assertEqual(refreshed['episodes'], old['episodes'])
        self.assertEqual(refreshed['topics'], ['Мой тег'])
        self.assertEqual(refreshed['parsed_at'], old['parsed_at'])
        api = series.merge_show({**sample(),'title':'English name','sources':{'metadata':'TVmaze'}}, [old])
        self.assertEqual(api['title'], 'Русское имя')

    def test_partial_refresh_preserves_episode_media_and_imdb_rating(self):
        frame = 'catalog-media/stills/episode.jpg'
        old = {'id': 'kp_12345', 'sources': {'episodeRatings': 'IMDb'}, 'episodes': [
            {'id': 'saved-episode', 'season': 1, 'number': 2, 'stills': [frame],
             'rating': {'average': 8.6}, 'ratingSource': 'IMDb',
             'rating_url': 'https://www.imdb.com/title/tt1234567/'}
        ]}
        fresh = {'id': old['id'], 'episodes': [
            {'id': 'kp_12345_1_2', 'season': 1, 'number': 2, 'stills': [], 'rating': {'average': None}}
        ]}
        self.assertEqual(series.merge_show(fresh, [old])['episodes'][0], old['episodes'][0])


class IntegrationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(dir=render.PROJECT_DIR)
        self.output = Path(self.temp.name)

    def tearDown(self):
        self.temp.cleanup()

    def test_storage_updates_without_duplicates_and_replaces_episode_list(self):
        item = sample()
        build_series_pages([item], self.output)
        item['episodes'] = item['episodes'][:1]
        build_series_pages([item], self.output)
        with SeriesDatabase(self.output).connection() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM series').fetchone()[0], 1)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM episodes').fetchone()[0], 1)
            self.assertEqual(db.execute('PRAGMA foreign_key_check').fetchall(), [])
        self.assertEqual(len(load_series(self.output)), 1)

    def test_catalog_and_collections_keep_movies_separate_and_escape_data(self):
        movie = {'id':'999991','title':'Фильм'}
        render.build_pages([movie], render.DEFAULT_TEMPLATE.read_text(encoding='utf-8'), self.output)
        page = self.output / 'film_999991.html'
        original = page.read_bytes()
        item = sample()
        item['title'] = '<script>alert(1)</script>'
        build_series_pages([item], self.output)
        catalog = json.loads((self.output / 'catalog.json').read_text(encoding='utf-8'))
        self.assertEqual([movie['id'] for movie in catalog['movies']], ['999991'])
        self.assertEqual(catalog['series'][0]['id'], item['id'])
        self.assertEqual(catalog['series'][0]['ratingSource'], 'TVmaze')
        self.assertEqual(page.read_bytes(), original)
        source = (self.output / 'series_tvmaze_82.html').read_text(encoding='utf-8')
        self.assertNotIn('<script>alert(1)</script>', source)
        self.assertNotIn('{{', source)
        self.assertTrue(any(entry['href'].endswith('series_tvmaze_82.html') for entry in library(self.output)['series']))

    def test_cached_series_runs_from_the_real_panel_without_network_or_browser(self):
        item = {**sample(), 'id':'imdb_tt0944947','imdb_id':'tt0944947','ratingIMDb':9.2}
        build_series_pages([item], self.output)
        job = ParserJob(self.output)
        job.start({'kind':'series','mode':'single','movie':'tt0944947'})
        job.thread.join(timeout=15)
        self.assertFalse(job.thread.is_alive())
        state = job.snapshot()
        self.assertEqual(state['status'], 'completed', '\n'.join(state['logs']))
        self.assertEqual(state['kind'], 'series')
        self.assertEqual(state['pages'][0]['name'], 'series_imdb_tt0944947.html')

    def test_import_failure_retains_saved_data_and_reports_error(self):
        build_series_pages([sample()], self.output)
        with patch.object(series, 'open_browser', side_effect=RuntimeError('offline')):
            with self.assertRaises(RuntimeError):
                series.scrape_series(reference='tvmaze:82', force=True, output_dir=self.output)
        self.assertEqual(load_series(self.output)[0]['episodes'], sample()['episodes'])


if __name__ == '__main__':
    unittest.main()
