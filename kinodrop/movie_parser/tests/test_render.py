import copy
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest
from urllib.parse import unquote

from movie_parser import render


class FilmGenerationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(dir=render.PROJECT_DIR)
        self.output = Path(self.temp.name)
        self.movie = json.loads((render.DEFAULT_OUTPUT_DIR / "film_258687.json").read_text(encoding="utf-8"))
        self.template = render.DEFAULT_TEMPLATE.read_text(encoding="utf-8")

    def tearDown(self):
        self.temp.cleanup()

    def generate(self, movie, movies=None):
        return Path(render.render_single_movie_html(movie, movies or [movie], self.template, self.output)).read_text(encoding="utf-8")

    def test_new_film_has_own_data_without_reference_film_content(self):
        movie = {"id": "999001", "title": "Новый фильм (2025)", "year": "2025", "genre": "Комедия", "director": "Другой режиссёр", "actors": [["Новая актриса", "999002"]]}
        page = self.generate(movie)
        for reference in ("258687", "Interstellar", "Интерстеллар", "41477", "2015", "Космос, достойный", "Следующий шаг", "film_258687.mp4"):
            self.assertNotIn(reference, page)
        self.assertIn('data-media-id="999001"', page)
        self.assertIn("KinoDropFilmRatings.create('999001'", page)
        self.assertIn("Новый фильм (2025) — О фильме", page)
        self.assertIn('"sampleReviews": []', page)
        self.assertIn('id="open-trailer-btn" hidden', page)
        self.assertIn("Пока без оценки", page)
        self.assertIn('data-person="999002"', page)
        self.assertIn('id="film-rating-chart"', page)
        self.assertNotRegex(page, render.PLACEHOLDER)

    def test_rating_controls_share_authenticated_five_star_value(self):
        page = self.generate(self.movie)
        self.assertIn('kinodrop-film-rating.js?v=1', page)
        self.assertRegex(page, r'<fieldset[^>]+id="rating-widget-container"[^>]+disabled>')
        self.assertRegex(page, r'<fieldset[^>]+id="film-review-rating-widget"[^>]+disabled>')
        self.assertIn('id="film-review-stars"', page)
        self.assertIn('data-review-account-name', page)
        self.assertNotIn('id="film-review-author"', page)
        self.assertNotRegex(page, r'<select[^>]+id="film-review-rating"')
        self.assertIn('id="film-rating-average"', page)
        self.assertIn('Распределение оценок от 0,5 до 5', page)
        self.assertNotIn('из 10</span>', page)

    def test_html_and_script_data_are_escaped_without_recursive_substitution(self):
        movie = copy.deepcopy(self.movie)
        movie["title"] = 'Фильм "A" & <B> {{YEAR}} </script><script>alert(1)</script>'
        movie["actors"] = [[movie["title"], "797"]]
        page = self.generate(movie)
        self.assertIn("&quot;A&quot; &amp; &lt;B&gt; {{YEAR}}", page)
        data = re.search(r"window.KinoDropFilmData = (.*?);</script>", page)[1]
        self.assertNotIn("</script>", data)
        self.assertEqual(json.loads(data)["people"]["797"]["name"], movie["title"])

    def test_nested_output_has_working_local_dependencies(self):
        self.output = self.output / "nested" / "pages"
        page = self.generate(self.movie)
        for target in re.findall(r'(?:src|href)="([^"]+)"', page):
            if "kinodrop" in target or "anime.umd" in target:
                self.assertTrue((self.output / unquote(target.split("?")[0])).resolve().is_file(), target)

    def test_individual_json_overrides_catalog(self):
        render.save_movies([self.movie], self.output)
        edited = {**self.movie, "title": "Правка в JSON", "ratingSite": "7.2"}
        (self.output / "film_258687.json").write_text(json.dumps(edited), encoding="utf-8")
        self.assertEqual(render.load_movies(self.output), [edited])

    def test_no_awards_omits_entire_section_without_affecting_other_sections(self):
        for awards in (None, [], [{"name":"Оскар", "results":[]}]):
            with self.subTest(awards=awards):
                page = self.generate({**self.movie, "awards":awards})
                self.assertNotIn('id="film-awards"', page)
                self.assertNotIn('id="awards-container"', page)
                self.assertNotIn('id="awards-scroller"', page)
                self.assertNotIn('Информация о наградах пока отсутствует.', page)
                self.assertIn('id="film-cast"', page)
                self.assertIn('id="film-reviews"', page)

    def test_awards_section_is_preserved_for_a_nomination(self):
        page = self.generate({**self.movie, "awards":[{"name":"Оскар", "year":"2020", "results":[{"category":"Лучший фильм", "status":"Номинация"}]}]})
        self.assertIn('id="film-awards"', page)
        self.assertIn('Номинации <span>(1)</span>', page)

    def test_refresh_cli_works_from_different_directory_without_scraping_packages(self):
        (self.output / "film_258687.json").write_text(json.dumps(self.movie), encoding="utf-8")
        result = subprocess.run([sys.executable, str(render.PROJECT_DIR / "movie_parser/pars.py"), "--refresh", "--output-dir", str(self.output)], cwd=self.output, capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue((self.output / "film_258687.html").is_file())
        self.assertEqual(json.loads((self.output / "movies.json").read_text(encoding="utf-8"))[0]["id"], "258687")
        self.assertIn('href="film_258687.html"', (self.output / "index.html").read_text(encoding="utf-8"))

    def test_catalog_and_related_links_use_generated_pages(self):
        other = {"id": "999001", "title": "Другой фильм", "genre": "Драма", "year": "2020"}
        page = self.generate(self.movie, [self.movie, other])
        self.assertIn('href="film_999001.html"', page)
        self.assertNotIn('href="https://www.kinopoisk.ru/film/447301/"', page)

    def test_person_card_embeds_all_saved_films_and_static_poster(self):
        other = {"id": "999001", "title": "Другой фильм", "year": "2020", "actors": [["Мэттью Макконахи", "797"], ["Мэттью Макконахи", "797"]]}
        page = self.generate(self.movie, [self.movie, other])
        data = json.loads(re.search(r"window.KinoDropFilmData = (.*?);</script>", page)[1])
        films = data["people"]["797"]["films"]
        self.assertEqual([film["id"] for film in films], ["999001", "258687"])
        self.assertTrue(all(film["href"].endswith(f'film_{film["id"]}.html') for film in films))
        poster = re.search(r'<figure class="detail-poster">(.*?)</figure>', page, re.S)[1]
        self.assertIn('<img ', poster)
        self.assertNotIn('<button', poster)
        self.assertNotIn('Галерея постеров', page)

    def test_legacy_awards_do_not_invent_wins(self):
        markup = render.generate_awards_html([{"name":"Оскар", "year":"2020", "nomination":"• Лучшие визуальные эффекты<br>• Другой результат"}])
        self.assertNotIn('is-winner', markup)
        self.assertNotIn('Номинации <span>', markup)
        self.assertIn("Лучшие визуальные эффекты", markup)
        self.assertNotRegex(markup, r"<li>[^<]*<br>")

    def test_unknown_template_token_and_invalid_id_fail(self):
        with self.assertRaisesRegex(ValueError, "Неизвестные поля"):
            render.render_single_movie_html(self.movie, [self.movie], "{{UNKNOWN_FIELD}}", self.output)
        with self.assertRaisesRegex(ValueError, "Некорректный ID"):
            self.generate({**self.movie, "id": "../film"})


if __name__ == "__main__":
    unittest.main()
