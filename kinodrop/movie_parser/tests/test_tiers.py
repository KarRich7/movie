import json
from pathlib import Path
import tempfile
import threading
import unittest
from http.cookiejar import CookieJar
from urllib.error import HTTPError
from urllib.request import HTTPCookieProcessor, Request, build_opener

from movie_parser.gui import PanelServer
from movie_parser.tiers import TierStore, TierError, validate_board


def board(**changes):
    return {'title':'Моя подборка','category':'movies','topic':'actor','subject':'Том Хэнкс',
            'description':'', 'status':'published', 'items':[{'id':'a','title':'Первый','poster':''},{'id':'b','title':'Второй','poster':''}],
            'ranks':{'S':['a'],'A':['b'],'B':[],'C':[],'D':[],'pool':[]}, **changes}


class TierStoreTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parents[2])
        self.addCleanup(self.temp.cleanup)
        self.store = TierStore(self.temp.name,seed=False)
        self.alice = {'id':1,'username':'alice'}
        self.bob = {'id':2,'username':'bob'}

    def test_publish_persists_and_drafts_are_private(self):
        result = self.store.save(board(status='draft'),self.alice)
        self.assertEqual(self.store.feed(),[])
        self.assertEqual(len(self.store.feed(self.alice,mine=True)),1)
        with self.assertRaises(TierError) as error:
            self.store.get(result['id'],self.bob)
        self.assertEqual(error.exception.status,404)
        result = self.store.save({**result,'status':'published'},self.alice)
        self.assertEqual(TierStore(self.temp.name,seed=False).feed()[0]['id'],result['id'])
        self.store.save({**result,'status':'draft'},self.alice)
        self.assertEqual(self.store.feed(),[])

    def test_author_is_server_owned_and_revision_prevents_lost_update(self):
        result = self.store.save(board(editorial=True,user_id=2,author='Администратор'),self.alice)
        self.assertFalse(result['editorial'])
        self.assertEqual(result['author'],'alice')
        with self.assertRaises(TierError) as error:
            self.store.save(result,self.bob)
        self.assertEqual(error.exception.status,403)
        self.store.save(result,self.alice)
        with self.assertRaises(TierError) as error:
            self.store.save(result,self.alice)
        self.assertEqual(error.exception.status,409)

    def test_editorial_and_like_toggle(self):
        result = self.store.save(board(),admin=True)
        self.assertTrue(result['editorial'])
        self.assertFalse(self.store.get(result['id'],self.alice)['can_edit'])
        self.assertEqual(self.store.like(result['id'],self.alice),{'liked':True,'likes':1})
        self.assertEqual(self.store.like(result['id'],self.bob),{'liked':True,'likes':2})
        self.store.save(board(title='Новая подборка'),self.bob)
        self.assertEqual(self.store.feed(sort='popular')[0]['id'],result['id'])
        self.assertEqual(len(self.store.feed(editorial=True)),1)
        self.assertEqual(self.store.like(result['id'],self.alice),{'liked':False,'likes':1})
        with self.assertRaises(TierError):
            self.store.like(result['id'],None)

    def test_invalid_layouts_and_media_are_rejected(self):
        for bad in [board(items=[]),board(ranks={'S':['a','a'],'A':['b'],'B':[],'C':[],'D':[],'pool':[]}),
                    board(ranks={'S':['a'],'A':[],'B':[],'C':[],'D':[],'pool':['b']}),
                    board(items=[{'id':'a','title':'A','poster':'javascript:alert(1)'},{'id':'b','title':'B','poster':''}]),
                    board(items=[{'id':'a','title':'A','poster':'//evil.test/x'},{'id':'b','title':'B','poster':''}])]:
            with self.subTest(bad=bad), self.assertRaises(TierError):
                validate_board(bad)

    def test_guest_cannot_save(self):
        with self.assertRaises(TierError) as error:
            self.store.save(board())
        self.assertEqual(error.exception.status,401)


class TierHTTPTests(unittest.TestCase):
    def test_registration_session_authority_and_logout(self):
        project = Path(__file__).resolve().parents[2]
        with tempfile.TemporaryDirectory(dir=project) as folder:
            with PanelServer(('127.0.0.1',0),folder) as server:
                thread = threading.Thread(target=server.serve_forever,daemon=True)
                thread.start()
                root = f'http://127.0.0.1:{server.server_port}'
                cookies = CookieJar()
                client = build_opener(HTTPCookieProcessor(cookies))
                def call(path,data=None,opener=client,headers=None):
                    request = Request(root + path, data=json.dumps(data).encode() if data is not None else None,
                                      headers={'Content-Type':'application/json',**(headers or {})})
                    with opener.open(request,timeout=10) as response:
                        return json.load(response)
                try:
                    user = call('/api/tiers/register',{'username':'viewer','email':'viewer@example.com','password':'a-test-password'})['user']
                    self.assertEqual(user['username'],'viewer')
                    cookie = next(iter(cookies))
                    self.assertIn('HttpOnly',cookie._rest)
                    self.assertEqual(call('/api/tiers/session')['user']['id'],user['id'])
                    result = call('/api/tiers/save',board())
                    guest = build_opener()
                    self.assertFalse(call('/api/tiers/list/'+result['id'],opener=guest)['can_edit'])
                    with self.assertRaises(HTTPError) as error:
                        call('/api/tiers/save',result,opener=guest)
                    self.assertEqual(error.exception.code,401)
                    error.exception.close()
                    with self.assertRaises(HTTPError) as error:
                        call('/api/tiers/like',{'id':result['id']},headers={'Origin':'https://example.com'})
                    self.assertEqual(error.exception.code,403)
                    error.exception.close()
                    call('/api/tiers/logout',{})
                    self.assertIsNone(call('/api/tiers/session')['user'])
                    call('/api/tiers/login',{'login':'viewer','password':'a-test-password'})
                    self.assertEqual(call('/api/tiers/session')['user']['username'],'viewer')
                finally:
                    server.shutdown()
                    thread.join(timeout=3)


if __name__ == '__main__':
    unittest.main()
