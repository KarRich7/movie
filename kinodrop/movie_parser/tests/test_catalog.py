import json
from pathlib import Path
import tempfile
import unittest
from urllib.parse import unquote

from movie_parser import render


class SiteCatalogTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(dir=render.PROJECT_DIR)
        self.output = Path(self.temp.name)
        self.template = render.DEFAULT_TEMPLATE.read_text(encoding='utf-8')
        self.movie = {'id': '999201', 'title': 'Первый фильм', 'original_title': 'First film', 'year': '2024', 'ratingKP': '8,4', 'genre': 'Драма, Комедия', 'poster': 'https://example.com/poster.jpg', 'parsed_at': '2026-10-13T12:00:00+00:00'}

    def tearDown(self):
        self.temp.cleanup()

    def catalog(self):
        return json.loads((self.output / 'catalog.json').read_text(encoding='utf-8'))['movies']

    def test_new_film_publishes_its_link_and_preserves_existing_page(self):
        render.build_pages([self.movie], self.template, self.output)
        original = self.output / 'film_999201.html'
        original.write_text('Existing manually edited page', encoding='utf-8')
        second = {**self.movie, 'id': '999202', 'title': 'Второй фильм', 'ratingKP': '—'}
        render.build_pages([self.movie, second], self.template, self.output, render_movies=[second])
        self.assertEqual(original.read_text(encoding='utf-8'), 'Existing manually edited page')
        entries = self.catalog()
        self.assertEqual([movie['id'] for movie in entries], ['999201', '999202'])
        self.assertEqual(entries[0]['rating'], 8.4)
        self.assertIsNone(entries[1]['rating'])
        self.assertEqual(entries[0]['genres'], ['драма', 'комедия'])
        self.assertEqual(entries[0]['originalTitle'], 'First film')
        self.assertEqual(entries[0]['addedAt'], self.movie['parsed_at'])
        for entry in entries:
            self.assertTrue((render.PROJECT_DIR / unquote(entry['href'])).is_file())

    def test_missing_pages_are_generated_before_publication(self):
        render.build_pages([self.movie], self.template, self.output, render_movies=[])
        self.assertTrue((self.output / 'film_999201.html').is_file())
        self.assertEqual(len(self.catalog()), 1)

    def test_new_film_updates_shared_filmography_without_rerendering_old_page(self):
        first = {**self.movie, 'actors': [['Мэттью Макконахи', '797']]}
        render.build_pages([first], self.template, self.output)
        original = (self.output / 'film_999201.html').read_text(encoding='utf-8')
        second = {**first, 'id': '999202', 'title': 'Второй фильм', 'year': '2025'}
        render.build_pages([first, second], self.template, self.output, render_movies=[second])
        self.assertEqual((self.output / 'film_999201.html').read_text(encoding='utf-8'), original)
        data = json.loads((self.output / 'catalog.json').read_text(encoding='utf-8'))
        films = data['people']['797']['films']
        self.assertEqual([film['id'] for film in films], ['999202', '999201'])
        self.assertEqual(films[0]['title'], 'Второй фильм')
        self.assertTrue((render.PROJECT_DIR / unquote(films[0]['href'])).is_file())
        snapshot = (self.output / 'catalog-data.js').read_text(encoding='utf-8')
        saved = json.loads(snapshot.removeprefix('window.KinoDropParsedCatalog = ').removesuffix(';\n'))
        self.assertEqual(saved['people'], data['people'])

    def test_file_mode_snapshot_matches_json_and_escapes_script_content(self):
        movie = {**self.movie, 'title': 'Фильм </script><script> & <тест>'}
        render.build_pages([movie], self.template, self.output)
        snapshot = (self.output / 'catalog-data.js').read_text(encoding='utf-8')
        data = json.loads(snapshot.removeprefix('window.KinoDropParsedCatalog = ').removesuffix(';\n'))
        self.assertEqual(data['movies'], self.catalog())
        self.assertNotIn('</script>', snapshot)
        self.assertNotIn('<script>', snapshot)

    def test_unready_and_unnamed_films_are_not_published(self):
        (self.output / 'film_999201.html').write_text('Page', encoding='utf-8')
        missing = {**self.movie, 'id': '999202'}
        unnamed = {**self.movie, 'id': '999203', 'title': 'Не найдено'}
        (self.output / 'film_999203.html').write_text('Page', encoding='utf-8')
        error_page = {**self.movie, 'id': '999204', 'title': '404. Страница не найдена'}
        (self.output / 'film_999204.html').write_text('Page', encoding='utf-8')
        render.publish_site_catalog([self.movie, missing, unnamed, error_page], self.output)
        self.assertEqual([movie['id'] for movie in self.catalog()], ['999201'])


if __name__ == '__main__':
    unittest.main()
