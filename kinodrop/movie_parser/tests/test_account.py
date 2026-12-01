import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest

from movie_parser.gui import PanelServer
from movie_parser.render import PROJECT_DIR


class AccountAPITests(unittest.TestCase):
    def setUp(self):
        root = self.enterContext(tempfile.TemporaryDirectory(dir=PROJECT_DIR))
        self.output = Path(root)
        (self.output/'film_258687.json').write_text('{}', encoding='utf-8')
        (self.output/'series_kp_796660.json').write_text('{}', encoding='utf-8')
        self.server = PanelServer(('127.0.0.1',0), self.output,
            public_origin='https://kino.example.test', frontend_origin='https://kino.github.io')
        self.thread = threading.Thread(target=self.server.serve_forever)
        self.thread.start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.thread.join)
        self.addCleanup(self.server.shutdown)

    def request(self, method, path, data=None, token=None, origin='https://kino.github.io'):
        request = http.client.HTTPConnection('127.0.0.1',self.server.server_port,timeout=8)
        headers = {'Host':'kino.example.test','X-Forwarded-Proto':'https','Origin':origin}
        if token:
            headers['Authorization'] = 'Bearer ' + token
        if data is not None:
            headers['Content-Type'] = 'application/json'
        try:
            request.request(method, '/api/account/' + path,
                body=json.dumps(data).encode() if data is not None else None, headers=headers)
            response = request.getresponse()
            status, received = response.status, response.read()
            if response.headers.get('Content-Type','').startswith('application/json'):
                received = json.loads(received)
            return status, received, response.headers
        finally:
            request.close()

    def register(self, username):
        status, response, _ = self.request('POST','register',
            {'username':username,'email':username+'@example.test','password':'KinoDrop.Qa.123'})
        self.assertEqual(status,200)
        return response['token']

    def test_library_reviews_and_ownership(self):
        one = self.register('owner')
        two = self.register('guest')
        self.assertEqual(self.request('GET','library')[0],401)
        title = {'kind':'film','id':'258687'}
        self.assertEqual(self.request('POST','mark',{**title,'flag':'planned','value':True},one)[1]['marks'][0]['flags'],1)
        self.assertEqual(self.request('POST','mark',{**title,'flag':'favorite','value':True},one)[1]['marks'][0]['flags'],3)
        self.assertEqual(self.request('GET','library',token=two)[1]['marks'],[])
        collection = self.request('POST','collection',{'action':'create','name':'На выходные'},one)[1]['collections'][0]
        update = {'action':'add','collection':collection['id'],**title}
        self.assertEqual(self.request('POST','collection',update,two)[0],400)
        self.assertEqual(self.request('POST','collection',update,one)[1]['collections'][0]['items'],[title])
        self.assertEqual(self.request('POST','review',{**title,'body':'Мой отзыв','rating':4.5},one)[0],200)
        public = self.request('GET','reviews?kind=film&id=258687')[1]['reviews'][0]
        self.assertFalse(public['mine'])
        self.assertNotIn('email',public)
        self.assertEqual(self.request('POST','review',{**title,'action':'remove'},two)[1]['reviews'][0]['body'],'Мой отзыв')
        self.assertEqual(self.request('POST','logout',{},one)[0],200)
        self.assertEqual(self.request('GET','library',token=one)[0],401)
        _, credentials, _ = self.request('POST','login',{'login':'owner','password':'KinoDrop.Qa.123'})
        self.assertEqual(len(self.request('GET','library',token=credentials['token'])[1]['collections']),1)

    def test_pages_origin_can_call_api_and_only_that_origin(self):
        status, _, headers = self.request('OPTIONS','library')
        self.assertEqual(status,204)
        self.assertEqual(headers['Access-Control-Allow-Origin'],'https://kino.github.io')
        self.assertEqual(self.request('OPTIONS','library',origin='https://elsewhere.test')[0],403)
