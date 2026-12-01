import unittest
from movie_parser.cast import parse_cast_html


class CastTests(unittest.TestCase):
    def test_link_wrapped_heading_finds_cast_without_importing_next_section(self):
        source = '''<section><div><a href="/film/1/cast/"><h3>В главных ролях</h3></a></div>
        <ul><li><a href="/name/797/">Мэттью Макконахи</a></li></ul></section>
        <section><h3>Актёры дубляжа</h3><a href="/name/1078858/">Василий Дахненко</a></section>'''
        self.assertEqual(parse_cast_html(source), [('Мэттью Макконахи','797')])

    def test_main_cast_uses_principal_link_in_each_row(self):
        html = '''<a href="/name/10/">Режиссёр</a><h3><span>В главных ролях</span></h3><ul>
        <li><a href="/name/797/">Мэттью Макконахи</a><span class="dubbing"><a href="/name/1078858/">Василий Дахненко</a></span></li>
        <li><a href="/name/38702/">Чарли Ханнэм</a><a href="/name/2340955/">Сергей Смирнов</a></li></ul>
        <h3>Актёры дубляжа</h3><ul><li><a href="/name/2340955/">Сергей Смирнов</a></li></ul>'''
        self.assertEqual(parse_cast_html(html), [('Мэттью Макконахи','797'), ('Чарли Ханнэм','38702')])

    def test_cast_page_ignores_crew_and_dubbed_credits(self):
        html = '''<div><a href="/name/10/">Режиссёр</a></div><div id="actorList">
        <div class="actorInfo"><a href="/name/797/">Мэттью Макконахи</a><div class="dub"><a href="/name/1078858/">Дубляж</a></div></div>
        <div class="actorInfo"><a href="/name/38703/">Энн Хэтэуэй</a></div></div>
        <div id="producerList"><a href="/name/11/">Продюсер</a></div>'''
        self.assertEqual(parse_cast_html(html), [('Мэттью Макконахи','797'), ('Энн Хэтэуэй','38703')])

    def test_unknown_layout_does_not_import_all_person_links(self):
        self.assertEqual(parse_cast_html('<a href="/name/10/">Режиссёр</a><a href="/name/20/">Озвучка</a>'), [])

