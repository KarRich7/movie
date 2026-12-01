import io
import json
from pathlib import Path
import tempfile
import subprocess
import sys
import threading
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from movie_parser import render
from admin_panel.content import ContentStore
from movie_parser.database import MovieDatabase, database_dir_for_output
from movie_parser.editorial import validate_tags
from movie_parser.gui import PanelServer
from movie_parser.tests.test_media import fragmented_mp4


class AdminTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(dir=render.PROJECT_DIR)
        self.output = Path(self.temp.name)
        self.film = {'id':'999301','title':'Фильм редактора','genre':'Драма','year':'2025','poster':'https://example.com/poster.jpg'}
        (self.output / 'film_999301.json').write_text(json.dumps(self.film), encoding='utf-8')
        render.build_pages([self.film],render.DEFAULT_TEMPLATE.read_text(encoding='utf-8'),self.output)
        self.store = ContentStore(self.output)

    def tearDown(self):
        self.temp.cleanup()

    def test_separate_entry_point_imports_project_from_another_directory(self):
        result = subprocess.run([sys.executable, str(render.PROJECT_DIR / 'admin_panel/server.py'), '--help'], cwd=self.output, capture_output=True, text=True, encoding='utf-8')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('--output-dir', result.stdout)

    def test_tags_are_separate_from_genres_and_survive_reparse(self):
        self.assertEqual(render.topics(self.film), [])
        self.store.save({'action':'tags','film_id':'999301','tags':['Космос','космос','Нелинейный сюжет']})
        movie = render.load_movies(self.output)[0]
        self.assertEqual([tag['label'] for tag in movie['topics']], ['Космос','Нелинейный сюжет'])
        self.assertEqual(movie['genre'],'Драма')
        (self.output / 'film_999301.json').write_text(json.dumps({**self.film,'title':'После парсинга'}), encoding='utf-8')
        render.build_pages([self.film],render.DEFAULT_TEMPLATE.read_text(encoding='utf-8'),self.output)
        database = MovieDatabase(database_dir_for_output(self.output))
        self.assertEqual(database.get('999301')['topics'], movie['topics'])
        self.assertIn('Похожие фильмы: Космос', (self.output / 'film_999301.html').read_text(encoding='utf-8'))

    def test_featured_publishes_custom_media_text_and_local_movie_link(self):
        self.store.save({'action':'featured','featured':[{'film_id':'999301','headline':'Мой заголовок <тест>','text':'Мой текст','poster':'https://example.com/cover.jpg','trailer':'https://example.com/trailer.mp4'}]})
        catalog=json.loads((self.output / 'catalog.json').read_text(encoding='utf-8'))
        item=catalog['featured'][0]
        self.assertEqual(item['title'],'Мой заголовок <тест>')
        self.assertEqual(item['text'],'Мой текст')
        self.assertEqual(item['poster'],'https://example.com/cover.jpg')
        self.assertTrue(item['href'].endswith('film_999301.html'))
        self.assertNotIn('<тест>',(self.output / 'catalog-data.js').read_text(encoding='utf-8'))
        self.assertEqual(render.load_movies(self.output)[0]['title'],self.film['title'])
        self.store.save({'action':'featured','featured':[]})
        self.assertEqual(json.loads((self.output / 'catalog.json').read_text(encoding='utf-8'))['featured'],[])

    def test_series_tags_use_the_same_editor_and_survive_reparse_without_changing_films(self):
        from movie_parser.series_store import load_series
        from movie_parser.series_render import build_series_pages
        item={'id':'imdb_tt1234567','imdb_id':'tt1234567','title':'Сериал редактора','genre':'Драма, фэнтези','episodes':[],'seasons':[]}
        build_series_pages([item],self.output)
        self.store.save({'action':'tags','film_id':'999301','tags':['Тема фильма']})
        film_page=(self.output/'film_999301.html').read_bytes()
        state=self.store.save({'action':'tags','kind':'series','series_id':item['id'],'tags':['Семья','семья','Магия']})
        self.assertEqual(state['series'][0]['tags'],['Семья','Магия'])
        self.assertEqual(state['movies'][0]['tags'],['Тема фильма'])
        self.assertEqual((self.output/'film_999301.html').read_bytes(),film_page)
        # A later scrape replaces raw metadata, while editorial tags remain.
        build_series_pages([{**item,'title':'Обновлённый сериал'}],self.output)
        self.assertEqual([tag['label'] for tag in load_series(self.output)[0]['topics']],['Семья','Магия'])
        source=(self.output/'series_imdb_tt1234567.html').read_text(encoding='utf-8')
        self.assertIn('Похожие сериалы: Магия',source)
        self.store.save({'action':'tags','kind':'series','series_id':item['id'],'tags':[]})
        self.assertNotIn('data-series-tag=',(self.output/'series_imdb_tt1234567.html').read_text(encoding='utf-8'))
        before=(self.output/'editorial.json').read_bytes()
        with self.assertRaises(ValueError):
            self.store.save({'action':'tags','kind':'series','series_id':'../bad','tags':['Тема']})
        self.assertEqual((self.output/'editorial.json').read_bytes(),before)

    def test_upload_checks_file_type_and_does_not_use_user_filename_as_path(self):
        png=b'\x89PNG\r\n\x1a\n' + b'fixture'*10
        item=self.store.upload(io.BytesIO(png),len(png),'poster','../../unsafe.png')
        self.assertTrue((self.output / item['path']).is_file())
        self.assertNotIn('unsafe',item['path'])
        mp4=b'\x00\x00\x00\x18ftypisom' + b'\x00'*32
        trailer=self.store.upload(io.BytesIO(mp4),len(mp4),'trailer','clip.mp4')
        self.assertEqual((self.output / trailer['path']).read_bytes(),mp4)
        for kind,name,data in [('poster','file.svg',b'<svg/>'),('poster','file.jpg',b'<script>bad</script>'),('trailer','file.mp4',b'wrong')]:
            with self.assertRaises(ValueError): self.store.upload(io.BytesIO(data),len(data),kind,name)

    def test_carousel_metadata_is_editable_without_changing_scraped_movie(self):
        self.film['ratingKP'] = '8,7'
        (self.output / 'film_999301.json').write_text(json.dumps(self.film), encoding='utf-8')
        self.assertEqual(self.store.state()['movies'][0]['rating'], 8.7)
        custom = {'film_id':'999301', 'headline':'Мой фильм', 'year':'2002', 'genres':'Ужасы, боевик', 'rating':'6,5'}
        result = self.store.save({'action':'featured', 'featured':[custom]})
        self.assertEqual(result['featured'][0]['rating'], 6.5)
        item = json.loads((self.output / 'catalog.json').read_text(encoding='utf-8'))['featured'][0]
        self.assertEqual((item['year'], item['genres'], item['rating']), ('2002', 'Ужасы, боевик', 6.5))
        self.assertEqual(render.load_movies(self.output)[0], self.film)
        # A later parse keeps the manually edited carousel values.
        render.build_pages([self.film], render.DEFAULT_TEMPLATE.read_text(encoding='utf-8'), self.output)
        self.assertEqual(json.loads((self.output / 'catalog.json').read_text(encoding='utf-8'))['featured'][0]['rating'], 6.5)
        self.store.save({'action':'featured', 'featured':[{**custom,'year':'','genres':'','rating':'0'}]})
        item = json.loads((self.output / 'catalog.json').read_text(encoding='utf-8'))['featured'][0]
        self.assertEqual((item['year'], item['genres'], item['rating']), ('2025','Драма',0))
        self.store.save({'action':'featured', 'featured':[{**custom,'rating':''}]})
        self.assertEqual(json.loads((self.output / 'catalog.json').read_text(encoding='utf-8'))['featured'][0]['rating'], 8.7)

    def test_invalid_carousel_metadata_does_not_replace_saved_content(self):
        self.store.save({'action':'featured', 'featured':[{'film_id':'999301','headline':'Сохранённый фильм'}]})
        before = (self.output / 'editorial.json').read_bytes()
        for changes in [{'year':'20x5'}, {'year':2025}, {'genres':['Драма']}, {'genres':'x'*201}, {'rating':'-1'}, {'rating':11}, {'rating':'NaN'}, {'rating':'Infinity'}, {'rating':True}]:
            with self.subTest(changes=changes):
                with self.assertRaises(ValueError):
                    self.store.save({'action':'featured','featured':[{'film_id':'999301', **changes}]})
                self.assertEqual((self.output / 'editorial.json').read_bytes(), before)

    def test_published_carousel_has_full_uploaded_fragmented_duration(self):
        payload = fragmented_mp4()
        uploaded = self.store.upload(io.BytesIO(payload), len(payload), 'trailer', 'fragmented.mp4')
        self.store.save({'action':'featured','featured':[{'film_id':'999301','trailer':uploaded['path']}]})
        item = json.loads((self.output / 'catalog.json').read_text(encoding='utf-8'))['featured'][0]
        self.assertEqual(item['trailerDuration'],20)

    def test_invalid_changes_do_not_overwrite_settings(self):
        self.store.save({'action':'tags','film_id':'999301','tags':['Мой тег']})
        before=(self.output/'editorial.json').read_bytes()
        for data in [{'action':'tags','film_id':'no','tags':[]},{'action':'featured','featured':[{'film_id':'999301','poster':'../outside.jpg'}]}, {'action':'featured','featured':[{'film_id':'999301','trailer':'javascript:alert(1)'}]}]:
            with self.assertRaises(ValueError): self.store.save(data)
            self.assertEqual((self.output/'editorial.json').read_bytes(),before)
        self.assertEqual(validate_tags(['Зелёный', 'зеленый'])[0]['label'], 'Зелёный')

    def test_admin_http_save_upload_and_external_origin_rejection(self):
        with PanelServer(('127.0.0.1',0),self.output) as server:
            thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
            base=f'http://127.0.0.1:{server.server_port}'
            try:
                with urlopen(base+'/admin/') as response:
                    html = response.read().decode()
                    self.assertIn('Страницы каталога', html)
                    self.assertIn('src="/admin/parser/?embedded=1"', html)
                with urlopen(base+'/admin/styles.css') as response: self.assertIn('text/css',response.headers['Content-Type'])
                with urlopen(base+'/admin/app.js') as response: self.assertEqual(response.read(), (render.PROJECT_DIR / 'admin_panel/app.js').read_bytes())
                with urlopen(base+'/admin.html') as response: self.assertEqual(response.url,base+'/admin/')
                with urlopen(base+'/api/admin/state') as response: self.assertEqual(json.load(response)['movies'][0]['id'],'999301')
                request=Request(base+'/api/admin/save',data=json.dumps({'action':'tags','film_id':'999301','tags':['Тег']}).encode(),headers={'Content-Type':'application/json'})
                with urlopen(request) as response: self.assertEqual(json.load(response)['movies'][0]['tags'],['Тег'])
                png=b'\x89PNG\r\n\x1a\n' + b'fixture'*10
                request=Request(base+'/api/admin/upload?kind=poster&filename=test.png',data=png,headers={'Content-Type':'image/png'})
                with urlopen(request) as response: self.assertTrue(json.load(response)['path'].endswith('.png'))
                request=Request(base+'/api/admin/save',data=b'{}',headers={'Content-Type':'application/json','Origin':'https://example.com'})
                with self.assertRaises(HTTPError) as caught: urlopen(request)
                self.assertEqual(caught.exception.code,403);caught.exception.close()
            finally: server.shutdown();thread.join(timeout=3)
