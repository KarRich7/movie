from pathlib import Path
import tempfile
import unittest
from movie_parser import render, series
from movie_parser.tmdb_series import parse_season_html, image_url
from movie_parser.series_render import awards_html, best_episodes, build_series_pages

CARD='''<div class="episode_list"><div class="card" data-url="/tv/1399/season/1/episode/1?language=ru-RU" data-object-id="episode-object">
  <img class="backdrop" src="https://media.themoviedb.org/t/p/w227_and_h127_face/still.jpg">
  <h3><a>Зима близко</a></h3><div class="rating true">82<span>%</span></div>
  <span class="date">17 апреля 2011</span><span class="runtime">1h 2m</span>
  <div class="overview"><p>История семьи Старков &amp; первый визит короля.</p></div></div></div>'''


class RussianSourceTests(unittest.TestCase):
    def test_episode_fields_are_parsed_from_the_same_season_card(self):
        episode=parse_season_html(CARD,1399,1)[0]
        self.assertEqual(episode['name'],'Зима близко')
        self.assertEqual(episode['rating']['average'],8.2)
        self.assertEqual(episode['airdate'],'2011-04-17')
        self.assertEqual(episode['runtime'],62)
        self.assertIn('&',episode['summary'])
        self.assertEqual(episode['stills'],['https://image.tmdb.org/t/p/original/still.jpg'])
        self.assertEqual(parse_season_html(CARD,1399,2),[])

    def test_missing_translation_is_not_fabricated_or_shown_as_russian(self):
        source=CARD.replace('Зима близко','Winter Is Coming').replace('История семьи Старков &amp; первый визит короля.','An English synopsis.')
        episode=parse_season_html(source,1399,1)[0]
        self.assertEqual(episode['name'],'Серия 1')
        self.assertEqual(episode['original_name'],'Winter Is Coming')
        self.assertEqual(episode['summary'],'')
        self.assertEqual(episode['summary_original'],'An English synopsis.')
        self.assertEqual(episode['summary_language'],'')

    def test_unrelated_image_hosts_are_rejected(self):
        self.assertEqual(image_url('https://example.com/t/p/original/other.jpg'),'')

    def test_source_change_preserves_episode_and_series_identity(self):
        old={'id':'tvmaze_82','tvmaze_id':82,'kinopoisk_id':'464963','title':'Игра престолов','episodes':[{'id':4952,'season':1,'number':1}]}
        fresh={'id':'kp_464963','kinopoisk_id':'464963','tmdb_id':1399,'title':'Игра престолов','episodes':parse_season_html(CARD,1399,1)}
        merged=series.merge_show(fresh,[old])
        self.assertEqual(merged['id'],'tvmaze_82')
        self.assertEqual(merged['episodes'][0]['id'],4952)
        self.assertEqual(merged['episodes'][0]['name'],'Зима близко')

    def test_tmdb_links_and_panel_references(self):
        self.assertEqual(series.parse_reference('https://www.themoviedb.org/tv/1399-game-of-thrones?language=ru-RU'),('tmdb',1399))
        self.assertEqual(series.parse_reference('tmdb:1399'),('tmdb',1399))
        self.assertTrue(any(source['id']=='tmdb' for source in series.SOURCES))
        self.assertFalse(any(source['id']=='tvmaze' for source in series.SOURCES))

    def test_best_series_stills_and_compact_awards_keep_their_sources(self):
        item={'id':'tmdb_1399','title':'Тест','tmdb_id':1399,'seasons':[{'number':1}], 'episodes':parse_season_html(CARD,1399,1),
              'awards':[{'name':'Эмми','year':str(year),'results':[{'status':'Победа','category':'Лучший сериал'}]} for year in (2018,2019)]}
        self.assertEqual(awards_html(item).count('data-award-card='),1)
        self.assertIn('film-award-card is-featured',awards_html(item))
        self.assertIn('2018–2019',awards_html(item))
        self.assertIn('still.jpg',best_episodes(item))
        with tempfile.TemporaryDirectory(dir=render.PROJECT_DIR) as folder:
            build_series_pages([item],folder)
            source=Path(folder,'series_tmdb_1399.html').read_text(encoding='utf-8')
            for label in ('Лучшие серии','Кадры сериала','Смотрите также','Недавно просмотрено','Награды'):
                self.assertIn(label,source)
            self.assertNotIn('{{',source)
            self.assertIn('TMDB',source)


if __name__=='__main__':
    unittest.main()
