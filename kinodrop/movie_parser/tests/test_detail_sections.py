import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from admin_panel.content import ContentStore
from movie_parser import render
from movie_parser.credits import parse_directors,parse_companies,parse_company_titles
from movie_parser.detail_sections import recommendations
from movie_parser.editorial import validate_watch_links
from movie_parser.series_store import load_series
from movie_parser.series_render import build_series_pages
from movie_parser.company_credits import parse_companies as parse_imdb_companies,parse_company_titles as parse_imdb_titles,fetch_studio_titles
from movie_parser.imdb_series import parse_director_credits


class DetailSectionsTests(unittest.TestCase):
    def test_imdb_credit_groups_only_use_directors_and_production(self):
        credits={'contentData':{'categories':[{'name':'Directors','section':{'items':[{'id':'nm12345','rowTitle':'Режиссёр'}]}},{'name':'Writers','section':{'items':[{'id':'nm99999','rowTitle':'Автор'}]}}]}}
        self.assertEqual([person['name'] for person in parse_director_credits(credits)],['Режиссёр'])
        companies={'contentData':{'categories':[{'id':'production','section':{'items':[{'id':'co12345','rowTitle':'Студия'}]}},{'id':'distribution','section':{'items':[{'id':'co99999','rowTitle':'Дистрибьютор'}]}}]}}
        self.assertEqual([company['name'] for company in parse_imdb_companies(companies)],['Студия'])

    def test_company_shelf_verifies_production_not_distribution(self):
        title=lambda identifier,kind='movie':{'titleId':identifier,'titleType':{'id':kind},'titleText':'Фильм '+identifier,'releaseYear':2024,'primaryImage':{'url':'https://m.media-amazon.com/images/M/test._V1_.jpg'}}
        listing={'searchResults':{'titleResults':{'titleListItems':[title('tt1234567'),title('tt1234568'),title('tt1234569'),title('tt1234570','tvSeries')]}}}
        self.assertEqual([entry['imdb_id'] for entry in parse_imdb_titles(listing,'tt1234567')],['tt1234568','tt1234569'])
        distribution={'contentData':{'categories':[{'id':'distribution','section':{'items':[{'id':'co12345','rowTitle':'Студия'}]}}]}}
        production={'contentData':{'categories':[{'id':'production','section':{'items':[{'id':'co12345','rowTitle':'Студия'}]}}]}}
        with patch('movie_parser.company_credits.visit',side_effect=[listing,distribution,production]):
            result=fetch_studio_titles(None,{'imdb_id':'tt1234567','studios':[{'imdb_id':'co12345'}]})
        self.assertEqual([entry['imdb_id'] for entry in result],['tt1234569'])

    def test_credit_roles_do_not_confuse_art_directors_and_directors(self):
        source='''<ul><li><p><a href="/person/1-director">Режиссёр</a></p><p class="episode_count_crew"><a href="/tv/10/episodes?credit_id=1">Director</a> (2 эпизода)</p></li>
        <li><p><a href="/person/2-artist">Художник</a></p><p class="episode_count_crew">Assistant Art Director (4 эпизода)</p></li>
        <li><p><a href="/person/3-writer">Автор</a></p><p class="character">Director, Writer</p></li></ul>'''
        self.assertEqual([p['tmdb_id'] for p in parse_directors(source)],[1,3])
        networks,studios=parse_companies('<a href="/network/49-hbo">Смотреть еще сериалы от HBO...</a><a href="/company/1">Студия</a>')
        self.assertEqual(networks[0]['name'],'HBO');self.assertEqual(studios[0]['name'],'Студия')
        cards=parse_company_titles('<div class="comp:media-card"><img src="https://image.tmdb.org/t/p/w300/test.jpg"><h2><a href="/tv/2-test">Сериал (Series)</a></h2><p>2020</p></div>','series')
        self.assertEqual(cards[0]['title'],'Сериал');self.assertEqual(cards[0]['year'],'2020')

    def test_watch_validation(self):
        self.assertEqual(validate_watch_links([]),[])
        result=validate_watch_links([{'name':' Ресурс ','url':'https://example.com/watch/1','image':'assets/uploads/a.png'}])
        self.assertEqual(result[0]['name'],'Ресурс')
        for value in ([{'name':'A','url':'javascript:alert(1)'}],[{'name':'A','url':'//evil.test'}],[{'name':'A','url':'https://user:pass@example.com'}],[{'name':'A','url':'https://example.com','image':'../secret.png'}]):
            with self.subTest(value=value),self.assertRaises(ValueError):validate_watch_links(value)

    def test_watch_saves_both_kinds_and_survives_refresh(self):
        with tempfile.TemporaryDirectory(dir=render.PROJECT_DIR) as folder:
            output=Path(folder)
            film={'id':'999411','title':'Фильм','genre':'драма','topics':['ночь'],'studios':[{'name':'Студия'}]}
            series={'id':'tvmaze_999411','title':'Сериал','year':'2021','network':'Телеканал','directors':[{'name':'Режиссёр','url':'https://example.com/person/1'}],'episodes':[],'seasons':[]}
            (output/'film_999411.json').write_text(json.dumps(film),encoding='utf-8')
            (output/'series_tvmaze_999411.json').write_text(json.dumps(series),encoding='utf-8')
            store=ContentStore(output)
            links=[{'name':'Мой ресурс','url':'https://example.com/view','image':'https://example.com/image.png'}]
            for kind,media_id in [('movies','999411'),('series','tvmaze_999411')]:
                state=store.save({'action':'watch','kind':kind,'media_id':media_id,'links':links})
                self.assertEqual(state[kind][0]['watchLinks'],links)
                source=(output/f'{"film" if kind=="movies" else "series"}_{media_id}.html').read_text(encoding='utf-8')
                self.assertIn('https://example.com/view',source)
                self.assertIn('https://example.com/image.png',source)
                self.assertIn('В той же атмосфере',source)
                self.assertIn('kinodrop-detail-actions.js',source)
            build_series_pages(load_series(output),output)
            source=(output/'series_tvmaze_999411.html').read_text(encoding='utf-8')
            self.assertIn('https://example.com/view',source)
            self.assertIn('href="#series-studio"',source)
            self.assertIn('Год выхода',source);self.assertIn('Режиссёр',source)
            store.save({'action':'watch','kind':'series','media_id':'tvmaze_999411','links':[]})
            self.assertNotIn('https://example.com/view',(output/'series_tvmaze_999411.html').read_text(encoding='utf-8'))
            self.assertEqual(store.state()['movies'][0]['watchLinks'],links)

    def test_studio_shelf_only_contains_matching_company(self):
        with tempfile.TemporaryDirectory(dir=render.PROJECT_DIR) as output:
            current={'id':'1','title':'Один','network':'HBO','genre':'драма'}
            others=[current,{'id':'2','title':'Два','network':'HBO','genre':'комедия'}, {'id':'3','title':'Три','network':'BBC','genre':'драма'}]
            source=recommendations(current,others,output,'series')
            studio=source.split('id="series-studio"')[1]
            self.assertIn('Два',studio);self.assertNotIn('Три',studio)
