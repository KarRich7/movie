import copy
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from movie_parser import imdb_series as imdb, series, render
from movie_parser.gui import build_job_args, ParserJob
from movie_parser.series_render import build_series_pages
from movie_parser.series_store import load_series, SeriesDatabase

FIXTURE=json.loads(Path(__file__).with_name('fixtures').joinpath('imdb-series.json').read_text(encoding='utf-8'))


class IMDbTests(unittest.TestCase):
    def item(self):
        item=imdb.parse_title(copy.deepcopy(FIXTURE['title']),'tt0944947')
        item['episodes']=imdb.parse_episodes(FIXTURE['episodes'],1)
        return item

    def test_real_public_markup_has_separate_ratings_votes_and_gallery(self):
        item=self.item()
        self.assertEqual(item['title'],'Игра престолов')
        self.assertEqual(item['ratingIMDb'],9.2)
        self.assertGreater(item['imdb_votes'],1_000_000)
        self.assertEqual(len(item['seasons']),8)
        self.assertEqual(item['imdb_awards']['prestigious']['wins'],59)
        self.assertTrue(all(url.startswith('https://m.media-amazon.com/') for url in item['gallery']))
        self.assertTrue(item['cast'][0]['imdb_id'].startswith('nm'))
        self.assertNotIn('ratingTMDB',item)
        with self.assertRaises(ValueError):
            imdb.parse_title(FIXTURE['title'],'tt0903747')

    def test_unaired_zero_episode_is_excluded_and_missing_translations_are_honest(self):
        episodes=self.item()['episodes']
        self.assertEqual([e['number'] for e in episodes],[1,2])
        self.assertEqual(episodes[0]['imdb_id'],'tt1480055')
        self.assertEqual(episodes[0]['name'],'Серия 1')
        self.assertEqual(episodes[0]['original_name'],'Winter Is Coming')
        self.assertEqual(episodes[0]['summary'],'')
        self.assertIn("Night's Watch",episodes[0]['summary_original'])
        self.assertEqual(episodes[0]['ratingSource'],'IMDb')
        self.assertEqual(episodes[0]['rating']['average'],8.9)

    def test_translation_overlay_preserves_imdb_scores_and_local_episode_identity(self):
        old={'id':'tvmaze_82','tmdb_id':1399,'title':'Игра престолов','episodes':[{'id':4952,'season':1,'number':1,'name':'Зима близко','summary':'Настоящее русское описание.','stills':['https://image.tmdb.org/t/p/original/a.jpg']}]}
        item=imdb.localize(self.item(),old)
        merged=series.merge_show(item,[old])
        self.assertEqual(merged['id'],'tvmaze_82')
        self.assertEqual(merged['episodes'][0]['id'],4952)
        self.assertEqual(merged['episodes'][0]['name'],'Зима близко')
        self.assertEqual(merged['episodes'][0]['summary'],'Настоящее русское описание.')
        self.assertEqual(merged['episodes'][0]['rating']['average'],8.9)
        self.assertEqual(merged['episodes'][0]['ratingSource'],'IMDb')
        self.assertIn('imdb.com/title/tt1480055',merged['episodes'][0]['url'])

    def test_references_panel_and_find_match_title_type_and_year(self):
        for ref in ('tt0944947','imdb:tt0944947','https://www.imdb.com/title/tt0944947/episodes/?season=2'):
            self.assertEqual(series.parse_reference(ref),('imdb','tt0944947'))
        for ref in ('https://imdb.com.evil.com/title/tt0944947/','https://user@imdb.com/title/tt0944947/','imdb:94','tt1'):
            with self.assertRaises(ValueError): series.parse_reference(ref)
        self.assertIn('imdb:tt0944947',build_job_args({'kind':'series','mode':'single','movie':'tt0944947'}))
        with patch.object(imdb,'visit',return_value=FIXTURE['find']):
            self.assertEqual(imdb.match_show(None,{'original_title':'Game of Thrones','year':'2011'}),'tt0944947')
            self.assertIsNone(imdb.match_show(None,{'original_title':'Game of Thrones','year':'2020'}))

    def test_new_imdb_ids_survive_database_catalog_and_real_cached_panel_job(self):
        with tempfile.TemporaryDirectory(dir=render.PROJECT_DIR) as folder:
            item=self.item();build_series_pages([item],folder)
            job=ParserJob(folder);job.start({'kind':'series','mode':'single','movie':'tt0944947'});job.thread.join(timeout=15)
            self.assertFalse(job.thread.is_alive())
            self.assertEqual(job.snapshot()['status'],'completed','\n'.join(job.snapshot()['logs']))
            self.assertEqual(job.snapshot()['pages'][0]['name'],'series_imdb_tt0944947.html')
            catalog=json.loads(Path(folder,'catalog.json').read_text(encoding='utf-8'))
            self.assertEqual(catalog['series'][0]['ratingSource'],'IMDb')
            self.assertEqual(catalog['series'][0]['imdbId'],'tt0944947')
            with SeriesDatabase(folder).connection() as db:
                self.assertEqual(db.execute('SELECT imdb_id FROM series').fetchone()[0],'tt0944947')
                self.assertEqual(db.execute('PRAGMA foreign_key_check').fetchall(),[])

    def test_failure_during_a_season_never_saves_partial_data(self):
        with tempfile.TemporaryDirectory(dir=render.PROJECT_DIR) as folder:
            item=self.item();build_series_pages([item],folder)
            driver=type('Driver',(),{'quit':lambda _:None})()
            with patch.object(series,'open_browser',return_value=driver),patch.object(imdb,'visit',side_effect=[FIXTURE['title'],{},RuntimeError('offline')]):
                with self.assertRaises(RuntimeError): series.scrape_series(reference='tt0944947',force=True,output_dir=folder)
            self.assertEqual(load_series(folder)[0]['episodes'],item['episodes'])

    def test_unrelated_media_host_is_rejected(self):
        self.assertEqual(imdb.image('https://evil.com/M/test.jpg'),'')


if __name__=='__main__': unittest.main()
