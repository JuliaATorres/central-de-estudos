import unittest
from fastapi.testclient import TestClient
from backend_preview_render import create_preview, require_synthetic
from persistencia_neon import StorageError
from test_backend_neon import MemoryQueueStorage, CID,NID,GID

TOKEN='x'*43

class SyntheticStorage(MemoryQueueStorage):
    def __init__(self):
        super().__init__()
        self.state[1]['pending_admin_operation']={'kind':'synthetic_test'}
        self.state[1]['collections'][0]['name']='Teste sintético do driver'
    def verify_role(self):
        return None

class PreviewTest(unittest.TestCase):
    def test_protected_read_only_routes(self):
        with TestClient(create_preview(SyntheticStorage(), TOKEN)) as c:
            head={'Authorization':'Bearer '+TOKEN}
            self.assertEqual(c.get('/health').json()['read_only'],True)
            self.assertEqual(c.get('/catalogo').status_code,401)
            self.assertEqual(c.get('/catalogo',headers=head).status_code,200)
            self.assertEqual(c.get('/docs').status_code,404)
            self.assertEqual(c.post('/disciplinas',headers=head,json={'name':'Nunca criar'}).status_code,405)
            r=c.get(f'/conteudo/{CID}/{NID}/{GID}/quiz',headers=head)
            self.assertEqual(r.status_code,200)
            self.assertEqual(r.headers['cache-control'],'private, no-store')

    def test_refuses_production(self):
        with self.assertRaises(RuntimeError):
            with TestClient(create_preview(MemoryQueueStorage(),TOKEN)):
                pass

    def test_refuses_mixed_catalog_and_lost_marker(self):
        s=SyntheticStorage()
        s.state[1]['collections'][0]['name']='Real'
        with self.assertRaises(StorageError):
            require_synthetic(s.state)
        s=SyntheticStorage()
        s.state[1]['pending_admin_operation']=None
        with self.assertRaises(StorageError):
            require_synthetic(s.state)
