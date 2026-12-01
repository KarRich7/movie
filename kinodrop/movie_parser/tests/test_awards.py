import copy
import json
from pathlib import Path
import re
import tempfile
import unittest

from movie_parser.awards import normalise_awards, parse_awards_text
from movie_parser.render import DEFAULT_OUTPUT_DIR, DEFAULT_TEMPLATE, PROJECT_DIR, generate_awards_html, render_single_movie_html


class AwardsTests(unittest.TestCase):
    def test_all_saved_award_types_have_local_photographs(self):
        names = set()
        for path in DEFAULT_OUTPUT_DIR.glob('film_*.json'):
            movie = json.loads(path.read_text(encoding='utf-8'))
            for award in normalise_awards(movie.get('awards')):
                names.add(award['id'])
                self.assertTrue((PROJECT_DIR / award['image']).is_file(), award['name'])
        self.assertTrue({'oscar','bafta','golden-globes','saturn','sag','mtv','georges'} <= names)

    def test_movie_heading_and_empty_awards_are_ignored(self):
        source = '''Джентльмены
The Gentlemen 2019
Сатурн, 2021 год
Номинации (1):
Лучший приключенческий фильм или боевик
Другой фильм, 2020 год'''
        data = parse_awards_text(source, ('Джентльмены', 'The Gentlemen'))
        self.assertEqual([award['name'] for award in data], ['Сатурн'])
        self.assertEqual([award['name'] for award in parse_awards_text(source)], ['Сатурн'])
        self.assertEqual(normalise_awards([{'name': 'The Gentlemen', 'year': '2019', 'results': []}]), [])
        self.assertEqual(normalise_awards([{'name': 'Оскар', 'year': '2020'}]), [])
        self.assertEqual(normalise_awards([{'name': 'Оскар', 'nomination': ['', {'category': ' '}]}]), [])

    def test_unlisted_award_with_results_is_preserved(self):
        source = 'Жорж, 2015 год\nПобедитель (1):\nЛучший зарубежный фильм'
        self.assertEqual(normalise_awards(parse_awards_text(source))[0]['summary'], '1 победа')

    def test_parser_separates_results_and_keeps_more_than_three_categories(self):
        source = '''Оскар, 2020 год
Победитель (1):
Категория победы
Номинации (5):
Категория A
Категория B
Категория C
Категория D
Категория E
Британская академия, 2020 год
Номинации (1):
Лучший фильм (драма)
Смотрите также:
Другой фильм, 2019 год'''
        awards = parse_awards_text(source)
        self.assertEqual(len(awards), 2)
        self.assertEqual(len(awards[0]['results']), 6)
        self.assertEqual(awards[0]['results'][0]['status'], 'Победа')
        self.assertEqual(awards[0]['results'][-1]['status'], 'Номинация')
        self.assertEqual(awards[1]['results'][0]['category'], 'Лучший фильм (драма)')

    def test_parser_skips_multiline_person_credits(self):
        source = '''Оскар, 2021 год
Номинации (2):
Первая категория
(
Имя Персоны
)
Вторая категория (Имя Персоны)'''
        self.assertEqual([item['category'] for item in parse_awards_text(source)[0]['results']], ['Первая категория', 'Вторая категория'])

    def test_split_heading_and_repeated_ceremony_are_supported(self):
        data = parse_awards_text('Оскар\n2020 год\nПобедитель (1):\nКатегория A\nОскар, 2021 год\nПобедитель (1):\nКатегория B')
        normalised = normalise_awards(data)
        self.assertEqual({item['key'] for item in normalised}, {'oscar-2020','oscar-2021'})

    def test_card_groups_and_summaries_match_reference(self):
        data = json.loads((PROJECT_DIR / 'assets/awards/awards-data.json').read_text(encoding='utf-8'))
        markup = generate_awards_html(list(data.values()))
        self.assertIn('Победы <span>(1)</span>', markup)
        self.assertIn('Номинации <span>(4)</span>', markup)
        self.assertIn('1 победа · 3 номинации', markup)
        self.assertIn('6 побед', markup)
        self.assertIn('class="film-award-card is-featured" data-award-card="oscar-2015"', markup)
        self.assertIn('assets/awards/bafta.jpg', markup)
        self.assertLess(markup.index('award-title-bafta-2015'), markup.index('award-title-golden-globes-2015'))

    def test_legacy_unknown_outcomes_are_not_invented(self):
        data = normalise_awards([{'name':'Оскар','nomination':'• Категория A<br>• Категория B'}])
        self.assertEqual(data[0]['summary'], '2 категории')
        self.assertTrue(all(item['status'] == '' for item in data[0]['results']))
        self.assertIn('Категории <span>(2)</span>', generate_awards_html(data))

    def test_counts_use_russian_plural_forms(self):
        award = {'name':'BAFTA','wins':[f'Победа {index}' for index in range(21)],'nominations':['Категория A','Категория B']}
        self.assertEqual(normalise_awards([award])[0]['summary'], '21 победа · 2 номинации')

    def test_same_category_for_two_nominees_counts_as_two_results(self):
        award = {'name':'Премия Гильдии актеров','year':'2020','results':[{'category':'Лучшая мужская роль','status':'Номинация','people':'Первый актёр'},{'category':'Лучшая мужская роль','status':'Номинация','people':'Второй актёр'}]}
        self.assertEqual(normalise_awards([award])[0]['summary'], '2 номинации')

    def test_generated_page_uses_its_own_awards_and_supports_one_award(self):
        movie = json.loads((DEFAULT_OUTPUT_DIR / 'film_258687.json').read_text(encoding='utf-8'))
        movie = copy.deepcopy(movie)
        movie['id'] = '999002'
        movie['awards'] = [{'name':'Оскар','year':'2022','results':[{'category':'Категория другого фильма','status':'Победа'}]}]
        with tempfile.TemporaryDirectory(dir=PROJECT_DIR) as directory:
            page = Path(render_single_movie_html(movie, [movie], DEFAULT_TEMPLATE.read_text(encoding='utf-8'), directory)).read_text(encoding='utf-8')
        self.assertIn('class="film-awards-switcher is-single" style="--award-rows:1"', page)
        film_data = json.loads(re.search(r'window.KinoDropFilmData = (.*?);</script>', page)[1])
        self.assertEqual(set(film_data['awards']), {'oscar-2022'})
        self.assertNotIn('oscar-2015', page)
        self.assertIn('kinodrop-awards.js', page)


if __name__ == '__main__':
    unittest.main()
