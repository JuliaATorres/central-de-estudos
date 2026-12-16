import copy
import json
import tempfile
import unittest
from pathlib import Path

from persistencia_neon import (
    Conflict, EngineCheckpoint, StorageError, catalog_paths, checked_file,
    checked_job, checked_path, digest, read_snapshot,
)

PREFIX = '00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000002/20261215-220000-abcdef12/'
MANIFEST = PREFIX + 'manifest.json'
QUIZ = PREFIX + 'quiz.json'
CID = PREFIX.split('/')[0]
NID = PREFIX.split('/')[1]


def make_catalog(with_quiz=True):
    return {'schema_version': 3, 'collections': [{'id': CID, 'archived': True, 'notebooks': [{'id': NID, 'deleted': True, 'generations': [{'id': '20261215-220000-abcdef12', 'manifest': MANIFEST, 'outputs': {'quiz': {'file': QUIZ}} if with_quiz else {}}]}]}], 'pending_admin_operation': {'kind': 'test'}}


def job(status='completed'):
    return {'id': '00000000-0000-4000-8000-000000000003', 'operation': 'gerar', 'status': status, 'created_at': '2026-12-15T22:00:00Z', 'key_hash': 'a'*64, 'fingerprint': 'b'*64}


class FakeStorage:
    """Simula apenas a interface; não substitui testes PostgreSQL."""
    def __init__(self):
        self.state = (1, {'schema_version': 3, 'collections': []})
        self.files = {}
        self.calls = []
        self.fail = False

    def catalog(self):
        return copy.deepcopy(self.state)

    def checkpoint(self, revision, catalog, files):
        self.calls.append((revision, copy.deepcopy(catalog), dict(files)))
        if self.fail or revision != self.state[0]:
            raise Conflict('simulated conflict')
        if not catalog_paths(catalog) <= (self.files.keys() | files.keys()):
            raise StorageError('missing blob')
        self.state = (revision + 1, copy.deepcopy(catalog))
        self.files.update(files)
        return revision + 1


class ValidationTests(unittest.TestCase):
    def test_paths_for_inactive_and_moved_notebook_preserved(self):
        cat = make_catalog()
        cat['collections'][0]['id'] = '00000000-0000-4000-8000-000000000099'
        self.assertEqual(catalog_paths(cat), {MANIFEST, QUIZ})

    def test_traversal_and_pdf_rejected(self):
        for path in ('../quiz.json', PREFIX+'secret.pdf', '/'+MANIFEST, MANIFEST+'\n'):
            with self.subTest(path=path), self.assertRaises(StorageError):
                checked_path(path)

    def test_wrong_output_folder(self):
        cat = make_catalog()
        cat['collections'][0]['notebooks'][0]['generations'][0]['outputs']['quiz']['file'] = QUIZ.replace('abcdef12','abcdef13')
        with self.assertRaises(StorageError):
            catalog_paths(cat)

    def test_bad_version(self):
        with self.assertRaises(StorageError):
            catalog_paths({'schema_version': 2, 'collections': []})

    def test_bytes_and_json(self):
        payload = b'{"questions": []}'
        self.assertEqual(checked_file(QUIZ,payload), (QUIZ,payload,digest(payload)))
        for bad in (b'', b'not-json', b'[]', b'\xff'):
            with self.subTest(bad=bad), self.assertRaises(StorageError):
                checked_file(QUIZ,bad)

    def test_job_schema(self):
        self.assertEqual(checked_job(job())[2], 'completed')
        for bad in ({'status': 'unknown'}, {'key_hash':'bad'}, {'created_at':'2026-12-15T22:00:00'}):
            with self.subTest(bad=bad), self.assertRaises(StorageError):
                checked_job({**job(), **bad})

    def test_import_read_only_and_complete(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / 'materials'; root.mkdir()
            jobs = Path(tmp) / 'jobs'; jobs.mkdir()
            cat = make_catalog()
            (root/'catalogo.json').write_text(json.dumps(cat))
            (root/MANIFEST).parent.mkdir(parents=True)
            (root/MANIFEST).write_text('{}')
            (root/QUIZ).write_text('{"questions": []}')
            j = job(); (jobs/(j['id']+'.json')).write_text(json.dumps(j))
            catalog, files, records = read_snapshot(root, jobs)
            self.assertEqual(catalog, cat)
            self.assertEqual(set(files), {MANIFEST, QUIZ})
            self.assertEqual(records, [j])
            (root/QUIZ).unlink()
            with self.assertRaises(StorageError):
                read_snapshot(root, jobs)

    def test_active_job_blocks_import(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp); jobs = root/'jobs'; jobs.mkdir()
            (root/'catalogo.json').write_text('{"schema_version":3,"collections":[]}')
            j = job('running'); (jobs/(j['id']+'.json')).write_text(json.dumps(j))
            with self.assertRaises(StorageError):
                read_snapshot(root,jobs)


class CheckpointTests(unittest.TestCase):
    def test_manifest_before_submission_and_delta_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp); storage = FakeStorage(); bridge = EngineCheckpoint(storage)
            bridge.load(root)
            cat = make_catalog(False)
            (root/MANIFEST).parent.mkdir(parents=True)
            (root/MANIFEST).write_text('{"status":"submitting"}')
            bridge.store(root,cat)
            self.assertEqual(storage.calls[-1][2], {MANIFEST:b'{"status":"submitting"}'})
            bridge.store(root,cat)
            self.assertEqual(storage.calls[-1][2], {})
            (root/QUIZ).write_text('{"questions":[]}')
            (root/MANIFEST).write_text('{"status":"completed"}')
            bridge.store(root,make_catalog())
            self.assertEqual(set(storage.calls[-1][2]), {MANIFEST, QUIZ})
            self.assertEqual(bridge.revision, 4)

    def test_fail_closed_after_uncertain_checkpoint(self):
        with tempfile.TemporaryDirectory() as tmp:
            storage = FakeStorage(); root = Path(tmp); bridge = EngineCheckpoint(storage)
            cat = bridge.load(root); storage.fail = True
            with self.assertRaises(Conflict):
                bridge.store(root,cat)
            storage.fail = False
            with self.assertRaises(StorageError):
                bridge.store(root,cat)
            self.assertEqual(len(storage.calls),1)

    def test_nonempty_local_folder_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp); (root/'catalogo.json').write_text('{}')
            with self.assertRaises(StorageError):
                EngineCheckpoint(FakeStorage()).load(root)

    def test_uninitialized_database_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            storage = FakeStorage(); storage.state = None
            with self.assertRaises(StorageError):
                EngineCheckpoint(storage).load(Path(tmp))


if __name__ == '__main__':
    unittest.main()
