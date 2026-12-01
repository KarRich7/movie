from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from movie_parser import render,series,kp_series
from movie_parser.gui import build_job_args,FormError
from movie_parser.series_metadata import parse_runtime,duration_text,update_duration
from movie_parser.series_render import build_series_pages
from movie_parser.series_store import load_series

FIXTURE=Path(__file__).with_name('fixtures').joinpath('kp-episodes.html').read_text(encoding='utf-8')


class KinopoiskSeriesTests(unittest.TestCase):
    def item(self):
        seasons,episodes=kp_series.parse_episodes(FIXTURE,687595,25)
        return {'id':'kp_687595','kinopoisk_id':'687595','title':'Кухня','country':'Россия','genre':'комедия','runtime':25,
                'seasons':seasons,'episodes':episodes,'sources':{'metadata':'Кинопоиск','episodes':'Кинопоиск'}}

    def test_public_season_table_has_real_russian_dates_and_no_invented_ratings(self):
        item=self.item()
        self.assertEqual([s['number'] for s in item['seasons']],[1,2])
        self.assertEqual(len(item['episodes']),4)
        first=item['episodes'][0]
        self.assertEqual((first['season'],first['number'],first['airdate']),(1,1,'2012-10-22'))
        self.assertEqual(first['id'],'kp_687595_1_1')
        self.assertEqual(first['runtime'],25)
        self.assertIsNone(first['rating']['average'])
        self.assertEqual(first['name'],'Серия 1')
        self.assertEqual(first['source'],'Кинопоиск')

    def test_supplement_keeps_kp_identity_and_identifies_rating_source(self):
        item=self.item()
        extra={'tmdb_id':46021,'episodes':[{'season':1,'number':1,'name':'Первый день','name_language':'ru','summary':'Описание из источника.',
            'summary_language':'ru','runtime':27,'rating':{'average':8.1},'ratingSource':'TMDB','url':'https://www.themoviedb.org/tv/46021/season/1/episode/1','stills':['https://image.tmdb.org/t/p/original/one.jpg']}]}
        kp_series.supplement(item,extra)
        episode=item['episodes'][0]
        self.assertEqual(episode['id'],'kp_687595_1_1')
        self.assertEqual(episode['name'],'Первый день')
        self.assertEqual(episode['runtime_min'],27)
        self.assertEqual(episode['ratingSource'],'TMDB')
        self.assertIn('kinopoisk.ru',episode['url'])
        self.assertIn('themoviedb.org',episode['rating_url'])
        self.assertEqual(item['country'],'Россия')

    def test_explicit_panel_provider_validates_url_and_supports_bare_kp_and_tmdb_ids(self):
        args=build_job_args({'kind':'series','mode':'single','provider':'kp','movie':'687595','enrich':False})
        self.assertIn('https://www.kinopoisk.ru/series/687595/',args)
        self.assertIn('--no-enrich',args)
        with self.assertRaises(FormError):
            build_job_args({'kind':'series','mode':'single','provider':'tmdb','movie':'1399'})
        with self.assertRaises(FormError):build_job_args({'kind':'series','mode':'single','provider':'kp','movie':'tt0944947'})
        with self.assertRaises(FormError):build_job_args({'kind':'series','mode':'single','provider':'bad','movie':'687595'})

    def test_durations_are_parsed_and_derived_from_actual_episode_values(self):
        for value,expected in [('PT1H10M',(70,70)),('50–70 мин',(50,70)),('25 мин',(25,25)),(25,(25,25)),('25',(25,25))]:
            self.assertEqual(parse_runtime(value),expected)
        for value in (None,0,True,'неизвестно','900 мин'):
            self.assertEqual(parse_runtime(value),(None,None))
        item={'runtime':60,'episodes':[{'runtime':50},{'runtime':82},{'runtime':None}]}
        self.assertEqual(duration_text(item),'50–82 мин')
        self.assertEqual(update_duration(item)['runtime_min'],50)
        self.assertEqual(item['runtime_max'],82)
        self.assertEqual(duration_text(self.item()),'25 мин')

    def test_new_page_has_duration_and_no_episode_tracking_or_imdb_award_promotion(self):
        with tempfile.TemporaryDirectory(dir=render.PROJECT_DIR) as folder:
            item=self.item();build_series_pages([item],folder)
            source=Path(folder,'series_kp_687595.html').read_text(encoding='utf-8')
            self.assertIn('25 мин',source)
            for removed in ('Мой просмотр','data-episode-watched','data-next-episode','Награды IMDb'):
                self.assertNotIn(removed,source)
            self.assertIn('data-season-guide',source)
            self.assertIn('series-map-legend',source)
            self.assertEqual(load_series(folder)[0]['runtime_range'],'25 мин')

    def test_failed_episode_download_retains_existing_data(self):
        with tempfile.TemporaryDirectory(dir=render.PROJECT_DIR) as folder:
            item=self.item();build_series_pages([item],folder)
            original=Path(folder,'series_kp_687595.json').read_bytes()
            driver=type('Driver',(),{'quit':lambda _:None})()
            with patch.object(series,'open_browser',return_value=driver),patch.object(series,'fetch_kinopoisk',return_value={'id':'kp_687595','kinopoisk_id':'687595','title':'Кухня','sources':{'metadata':'Кинопоиск'}}),patch.object(kp_series,'fetch_episodes',side_effect=RuntimeError('offline')):
                with self.assertRaises(RuntimeError):series.scrape_series(reference='687595',force=True,enrich=False,output_dir=folder)
            self.assertEqual(Path(folder,'series_kp_687595.json').read_bytes(),original)


if __name__=='__main__':unittest.main()
