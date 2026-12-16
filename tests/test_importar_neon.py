import unittest

from importar_neon import validate_destination
from persistencia_neon import StorageError


class TestImportDestination(unittest.TestCase):
    def setUp(self):
        self.host = 'ep-example.sa-east-1.aws.neon.tech'
        self.info = {'host': self.host, 'dbname': 'neondb', 'sslmode': 'require'}

    def test_direct_tls(self):
        validate_destination(self.info, self.host)

    def test_refuses_wrong_branch_database_or_unsafe_connection(self):
        for patch in ({'host':'ep-other.sa-east-1.aws.neon.tech'},
                      {'dbname':'wrong'}, {'sslmode':'disable'},
                      {'hostaddr':'192.0.2.1'}, {'service':'unexpected'}):
            with self.subTest(patch=patch), self.assertRaises(StorageError):
                validate_destination({**self.info, **patch}, self.host)

    def test_no_pooler(self):
        host = 'ep-example-pooler.sa-east-1.aws.neon.tech'
        with self.assertRaises(StorageError):
            validate_destination({**self.info, 'host':host}, host)
