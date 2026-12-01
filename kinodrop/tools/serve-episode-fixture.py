"""Temporary local backend for the episode constructor browser check."""
import json
from pathlib import Path
import sys
import tempfile
import threading
from urllib.parse import unquote, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from admin_panel import carousels
from movie_parser import render
from movie_parser.gui import PanelHandler, PanelServer


class FixtureHandler(PanelHandler):
    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if path == '/__qa_stop':
            self.send_json({'ok': True})
            threading.Thread(target=self.server.shutdown, daemon=True).start()
        elif path == '/site/' + render.DEFAULT_OUTPUT_DIR.relative_to(render.PROJECT_DIR).as_posix() + '/carousels.json':
            self.send_json(json.loads((self.server.content.output / 'carousels.json').read_text(encoding='utf-8')))
        else:
            super().do_GET()


with tempfile.TemporaryDirectory(prefix='episode-qa-', dir=render.PROJECT_DIR) as temporary:
    output = Path(temporary)
    (output / 'film_999001.json').write_text(json.dumps({'id':'999001','title':'Тестовая карточка','year':2026}), encoding='utf-8')
    settings = carousels.read_settings(output)
    settings['pages']['series']['new']['items'] = []
    render.write_atomic(output / 'carousel-settings.json', json.dumps(settings, ensure_ascii=False))
    carousels.publish(output)
    with PanelServer(('127.0.0.1', 0), output) as server:
        server.RequestHandlerClass = FixtureHandler
        print(json.dumps({'origin':f'http://127.0.0.1:{server.server_port}', 'prefix':output.relative_to(render.PROJECT_DIR).as_posix()}), flush=True)
        server.serve_forever()
