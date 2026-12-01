import copy
import json
from pathlib import Path
import tempfile
import threading
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from admin_panel.content import ContentStore
from movie_parser import render
from movie_parser.gui import PanelServer
from movie_parser.tests.test_media import fragmented_mp4


class CollectionTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(dir=render.PROJECT_DIR)
        self.output = Path(self.temp.name)
        self.film = {'id':'999301','title':'Мой фильм','year':'2026','genre':'Драма','ratingKP':'8,2','poster':'https://example.com/poster.jpg'}
        (self.output / 'film_999301.json').write_text(json.dumps(self.film), encoding='utf-8')
        render.build_pages([self.film], render.DEFAULT_TEMPLATE.read_text(encoding='utf-8'), self.output)
        self.store = ContentStore(self.output)

    def tearDown(self):
        self.temp.cleanup()

    def collection(self, **values):
        return {'title':'Моя подборка','description':'Премьеры','enabled':True,'interval':5,
                'items':[{'sourceId':'movie:999301'}], **values}

    def save(self, collection, page='movies', slot='new'):
        return self.store.save({'action':'carousel','page':page,'slot':slot,'carousel':collection})

    def test_independent_page_collections_order_visibility_and_persistence(self):
        initial = self.store.state()['carousels']
        manual = {'title':'Анонс','releaseDate':'2027-02-03','image':'assets/my-cover.jpg','href':'game.html?id=next','note':'Новая история'}
        result = self.save(self.collection(items=[manual,{'sourceId':'movie:999301','title':'Выбор редакции','rating':'0'}]))
        self.assertEqual(result['carousels']['pages']['series'], initial['pages']['series'])
        self.assertEqual(result['carousels']['pages']['games'], initial['pages']['games'])
        self.assertEqual(result['carousels']['pages']['movies']['soon'], initial['pages']['movies']['soon'])
        published = json.loads((self.output/'carousels.json').read_text(encoding='utf-8'))
        items = published['pages']['movies']['new']['items']
        self.assertEqual([item['title'] for item in items], ['Анонс','Выбор редакции'])
        self.assertEqual(items[1]['rating'], 0)
        self.assertEqual(items[1]['year'], '2026')
        self.assertEqual(items[0]['releaseDate'], '2027-02-03')
        self.assertEqual(render.load_movies(self.output)[0], self.film)
        self.assertEqual(ContentStore(self.output).state()['carousels'], result['carousels'])
        self.save(self.collection(enabled=False,items=[]), 'games', 'day')
        render.build_pages([self.film], render.DEFAULT_TEMPLATE.read_text(encoding='utf-8'), self.output)
        after = json.loads((self.output/'carousels.json').read_text(encoding='utf-8'))
        self.assertEqual(after['pages']['movies']['new'], published['pages']['movies']['new'])
        self.assertFalse(after['pages']['games']['day']['enabled'])
        self.assertEqual(after['pages']['games']['day']['items'], [])

    def test_catalog_references_follow_later_parsing_and_custom_fields_survive(self):
        self.save(self.collection(items=[{'sourceId':'movie:999301','note':'Мой текст'}]))
        updated = {**self.film,'title':'Название после парсинга','ratingKP':'9,1'}
        (self.output/'film_999301.json').write_text(json.dumps(updated),encoding='utf-8')
        render.build_pages([updated],render.DEFAULT_TEMPLATE.read_text(encoding='utf-8'),self.output)
        item = json.loads((self.output/'carousels.json').read_text(encoding='utf-8'))['pages']['movies']['new']['items'][0]
        self.assertEqual((item['title'],item['rating'],item['note']),('Название после парсинга',9.1,'Мой текст'))

    def test_invalid_changes_leave_both_settings_and_published_files_unchanged(self):
        self.save(self.collection())
        before = {name:(self.output/name).read_bytes() for name in ['carousel-settings.json','carousels.json','carousels-data.js']}
        invalid = [self.collection(title=''),self.collection(interval=1),self.collection(interval=True),self.collection(enabled='yes'),
                   self.collection(items=[{'sourceId':'series:44776'}]),self.collection(items=[{'sourceId':'movie:999301'}]*2),
                   self.collection(items=[{'title':'Анонс','image':'../outside.jpg'}]),self.collection(items=[{'title':'Анонс','href':'javascript:alert(1)'}]),
                   self.collection(items=[{'title':'Анонс','href':'%2f%2fevil.test/path'}]),self.collection(items=[{'title':'Анонс','href':'%2e%2e/outside.html'}]),
                   self.collection(items=[{'title':'Анонс','releaseDate':'2026-02-30'}]),self.collection(items=[{'title':'Анонс','rating':'NaN'}]),
                   self.collection(items=[{'title':'Анонс','rating':True}]),self.collection(items=[{'title':'Анонс','year':'202x'}])]
        for collection in invalid:
            with self.subTest(collection=collection):
                with self.assertRaises(ValueError): self.save(collection)
                self.assertEqual(before,{name:(self.output/name).read_bytes() for name in before})
        with self.assertRaises(ValueError): self.save(self.collection(), page='other')
        with self.assertRaises(ValueError): self.save(self.collection(), slot='other')

    def test_public_snapshot_escapes_script_markup_and_contains_all_nine_collections(self):
        self.save(self.collection(items=[{'title':'</script><script>test</script>','href':'https://example.com/game?one=1&two=2'}]))
        source = (self.output/'carousels-data.js').read_text(encoding='utf-8')
        self.assertNotIn('</script>',source)
        data = json.loads(source.split(' = ',1)[1].rstrip(';\n'))
        self.assertEqual(sum(len(page) for page in data['pages'].values()),9)
        self.assertEqual(data['pages']['movies']['new']['items'][0]['title'],'</script><script>test</script>')

    def test_http_save_publishes_collection_for_site(self):
        with PanelServer(('127.0.0.1',0),self.output) as server:
            thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
            base=f'http://127.0.0.1:{server.server_port}'
            try:
                body={'action':'carousel','page':'series','slot':'soon','carousel':self.collection(items=[{'title':'Будущий сезон','releaseDate':'2027-03-03'}])}
                request=Request(base+'/api/admin/save',json.dumps(body).encode(),headers={'Content-Type':'application/json'})
                with urlopen(request) as response: result=json.load(response)
                self.assertEqual(result['carousels']['pages']['series']['soon']['items'][0]['title'],'Будущий сезон')
                relative=self.output.relative_to(render.PROJECT_DIR).as_posix()
                with urlopen(base+'/site/'+relative+'/carousels.json') as response: published=json.load(response)
                self.assertEqual(published['pages']['series']['soon']['items'][0]['releaseDate'],'2027-03-03')
                bad=copy.deepcopy(body);bad['carousel']['items'][0]['href']='data:text/html,test'
                with self.assertRaises(HTTPError) as caught:
                    urlopen(Request(base+'/api/admin/save',json.dumps(bad).encode(),headers={'Content-Type':'application/json'}))
                self.assertEqual(caught.exception.code,400)
            finally:
                server.shutdown();thread.join()

    def test_uploaded_trailer_keeps_full_duration_and_catalog_items_keep_original_hub_reference(self):
        import io
        clip = fragmented_mp4()
        uploaded = self.store.upload(io.BytesIO(clip), len(clip), 'trailer', 'trailer.mp4')
        root_path = self.output.relative_to(render.PROJECT_DIR).as_posix() + '/' + uploaded['path']
        self.save(self.collection(items=[{'sourceId':'movie:999301','trailer':root_path}]))
        public = json.loads((self.output/'carousels.json').read_text(encoding='utf-8'))
        self.assertEqual(public['pages']['movies']['new']['items'][0]['trailerDuration'],20)
        self.save(self.collection(items=[{'sourceId':'series:44458'}]), 'series', 'soon')
        self.save(self.collection(items=[{'sourceId':'game:1245620'}]), 'games', 'new')
        public = json.loads((self.output/'carousels.json').read_text(encoding='utf-8'))
        self.assertEqual(public['pages']['series']['soon']['items'][0]['catalogIndex'],11)
        self.assertEqual(public['pages']['games']['new']['items'][0]['catalogIndex'],1)
        self.assertIn('youtube.com',public['pages']['games']['new']['items'][0]['trailer'])
        self.assertFalse(public['pages']['series']['day']['enabled'])

    def test_upcoming_releases_never_inherit_ratings_on_any_page(self):
        for page, source_id in [('movies','movie:999301'),('series','series:44458'),('games','game:1245620')]:
            with self.subTest(page=page):
                self.save(self.collection(items=[{'sourceId':source_id,'rating':'9.9','releaseDate':'2026-10-22'}]),page,'soon')
                public=json.loads((self.output/'carousels.json').read_text(encoding='utf-8'))
                item=public['pages'][page]['soon']['items'][0]
                self.assertIsNone(item['rating'])
                self.assertEqual(item['releaseDate'],'2026-10-22')
        self.assertEqual(render.load_movies(self.output)[0],self.film)
        self.assertEqual(json.loads((self.output/'carousels.json').read_text(encoding='utf-8'))['pages']['movies']['new']['items'][0]['rating'],8.2)

    def test_game_tile_and_ordered_trailers_survive_save_and_republish(self):
        card = {'sourceId':'game:1245620', 'image':'assets/wide.jpg', 'poster':'assets/tile.webp',
                'trailer':'assets/old.mp4', 'trailers':[{'src':'assets/gameplay.mp4','title':'Игровой процесс'},
                                                      {'src':'assets/story.mp4','title':'История'}]}
        self.save(self.collection(items=[card]), 'games')
        render.build_pages([self.film],render.DEFAULT_TEMPLATE.read_text(encoding='utf-8'),self.output)
        item=json.loads((self.output/'carousels.json').read_text(encoding='utf-8'))['pages']['games']['new']['items'][0]
        self.assertEqual(item['image'],'assets/wide.jpg')
        self.assertEqual(item['poster'],'assets/tile.webp')
        self.assertEqual(item['trailers'],card['trailers'])
        self.assertEqual(item['trailer'],'assets/gameplay.mp4')
        stored=ContentStore(self.output).state()['carousels']['pages']['games']['new']['items'][0]
        self.assertEqual(stored['trailers'],card['trailers'])
        self.save(self.collection(items=[{**card,'trailers':[]}]), 'games')
        item=json.loads((self.output/'carousels.json').read_text(encoding='utf-8'))['pages']['games']['new']['items'][0]
        self.assertEqual(item['trailers'],[])
        self.assertEqual(item['trailer'],'')

    def test_invalid_trailer_lists_do_not_change_saved_content(self):
        self.save(self.collection())
        path=self.output/'carousel-settings.json';before=path.read_bytes()
        invalid = ['assets/game.mp4', [None], [{'src':''}], [{'src':'javascript:alert(1)'}],
                   [{'src':'%2e%2e/outside.mp4'}], [{'src':'assets/game.mp4'}]*9,
                   [{'src':'assets/game.mp4','title':'a'*101}]]
        for clips in invalid:
            with self.subTest(clips=clips):
                with self.assertRaises(ValueError):
                    self.save(self.collection(items=[{'title':'Игра','trailers':clips}]),'games')
                self.assertEqual(path.read_bytes(),before)

    def test_manual_episodes_publish_with_stable_ids_and_survive_rebuild(self):
        card={'title':'Новый сериал','episodeSource':'Оценки редакции','seasons':[
            {'number':2,'episodes':[{'number':2,'name':'Финал','rating':'','airdate':'2030-01-01'},
                                   {'number':1,'name':'Начало','rating':'8,6','image':'assets/my-still.jpg','synopsis':'Первый день','runtime':42}]},
            {'number':1,'episodes':[{'number':1,'name':'Пилот','rating':0}]}]}
        result=self.save(self.collection(items=[card]),'series')
        stored=result['carousels']['pages']['series']['new']['items'][0]
        self.assertTrue(stored['episodeKey'])
        read=lambda:json.loads((self.output/'carousels.json').read_text(encoding='utf-8'))['pages']['series']['new']['items'][0]
        public=read();ids=[e['id'] for e in public['episodes']]
        self.assertTrue(public['manualEpisodes'])
        self.assertEqual([(e['season'],e['number']) for e in public['episodes']],[(1,1),(2,1),(2,2)])
        self.assertEqual([e['rating'] for e in public['episodes']],[0,8.6,None])
        self.assertEqual(public['episodes'][1]['image'],'assets/my-still.jpg')
        self.assertEqual(public['episodeSource'],'Оценки редакции')
        self.assertEqual(len(set(ids)),3)
        self.assertTrue(all(-2**53<ident<0 for ident in ids))
        render.build_pages([self.film],render.DEFAULT_TEMPLATE.read_text(encoding='utf-8'),self.output)
        self.assertEqual([e['id'] for e in read()['episodes']],ids)
        stored['title']='Другое название';stored['seasons'][1]['episodes'][0]['rating']='9.1'
        self.save(self.collection(items=[stored]),'series')
        self.assertEqual([e['id'] for e in read()['episodes']],ids)
        self.assertEqual(read()['episodes'][1]['rating'],9.1)

    def test_invalid_episodes_do_not_change_saved_or_published_files(self):
        self.save(self.collection())
        paths=['carousel-settings.json','carousels.json','carousels-data.js']
        before={p:(self.output/p).read_bytes() for p in paths}
        row={'number':1,'name':'Пилот','rating':8.5,'airdate':'2026-10-19'}
        bad_rows=[{**row,'number':True},{**row,'number':0},{**row,'rating':'NaN'},{**row,'rating':True},
                  {**row,'rating':11},{**row,'airdate':'2026-02-30'},{**row,'image':'javascript:alert(1)'},
                  {**row,'url':'../outside'},{**row,'runtime':-1},{**row,'synopsis':'a'*2001}]
        bad_seasons=[None,[{'number':True,'episodes':[]}],[{'number':1,'episodes':[row,row]}],
                     [{'number':1,'episodes':[]},{'number':1,'episodes':[]}]]
        bad_seasons += [[{'number':1,'episodes':[e]}] for e in bad_rows]
        for seasons in bad_seasons:
            with self.subTest(seasons=seasons):
                with self.assertRaises(ValueError):
                    self.save(self.collection(items=[{'title':'Сериал','seasons':seasons}]),'series')
                self.assertEqual({p:(self.output/p).read_bytes() for p in paths},before)

    def test_catalog_and_imported_series_include_normalized_episode_data(self):
        imported={'id':'tvmaze_999','title':'Импортированный сериал','year':2026,'poster':'assets/poster.jpg',
                  'seasons':[{'number':3}], 'ratingIMDb':8.2,
                  'episodes':[{'id':'imdb_episode','season':3,'number':1,'name':'Пилот','airdate':'2026-10-01',
                               'rating':{'average':8.7},'ratingSource':'IMDb','image':{'original':'assets/still.jpg'},'summary':'Текст серии'}]}
        (self.output/'series_tvmaze_999.json').write_text(json.dumps(imported),encoding='utf-8')
        (self.output/'series_tvmaze_999.html').write_text('<html></html>',encoding='utf-8')
        state=self.store.state()
        entry=next(e for e in state['carouselLibrary']['series'] if e['sourceId']=='parsed-series:tvmaze_999')
        self.assertEqual(entry['episodes'][0]['rating'],8.7)
        self.assertEqual(entry['episodes'][0]['synopsis'],'Текст серии')
        self.assertTrue(entry['episodes'][0]['image'].endswith('assets/still.jpg'))
        self.save(self.collection(items=[{'sourceId':entry['sourceId']},{'sourceId':'series:44776'}]),'series')
        public=json.loads((self.output/'carousels.json').read_text(encoding='utf-8'))['pages']['series']['new']['items']
        self.assertEqual(public[0]['episodeSource'],'IMDb')
        self.assertEqual(public[0]['episodes'][0]['season'],3)
        self.assertTrue(public[1]['episodes'])
        self.assertNotIn('manualEpisodes',public[1])

    def test_http_save_accepts_a_season_larger_than_old_form_limit(self):
        with PanelServer(('127.0.0.1',0),self.output) as server:
            thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
            try:
                data={'action':'carousel','page':'series','slot':'new','carousel':self.collection(items=[{
                    'title':'Длинный сезон','seasons':[{'number':1,'episodes':[{'number':i+1,'synopsis':'Текст '*250} for i in range(80)]}]}])}
                body=json.dumps(data).encode();self.assertGreater(len(body),65536)
                with urlopen(Request(f'http://127.0.0.1:{server.server_port}/api/admin/save',body,headers={'Content-Type':'application/json'})) as response:
                    result=json.load(response)
                self.assertEqual(len(result['carousels']['pages']['series']['new']['items'][0]['seasons'][0]['episodes']),80)
            finally:
                server.shutdown();thread.join()


if __name__ == '__main__':
    unittest.main()
