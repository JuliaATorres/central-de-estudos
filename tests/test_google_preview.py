import time
import unittest
from unittest.mock import Mock

from fastapi.testclient import TestClient

from auth_google import (ForbiddenIdentity, GoogleAuthConfig, GoogleAuthenticator,
                         IdentityUnavailable, InvalidIdentity)
from backend_preview_google import create_google_preview
from test_backend_neon import CID, NID, GID, MemoryQueueStorage
from test_preview_render import SyntheticStorage

CLIENT_ID = '123456-testclient.apps.googleusercontent.com'
EMAIL = 'studies@example.invalid'
ALLOWED_EMAIL = 'study-test@gmail.com'
ORIGIN = 'https://student.example.org'
SUBJECT = '123456789'
AUTH = {'Authorization': 'Bearer test.jwt.signature'}
CONFIG = GoogleAuthConfig(CLIENT_ID, ALLOWED_EMAIL, ORIGIN, SUBJECT)


def claims(**overrides):
    return dict({'iss': 'https://accounts.google.com', 'aud': CLIENT_ID,
                 'exp': int(time.time()) + 300, 'email_verified': True,
                 'email': ALLOWED_EMAIL, 'sub': SUBJECT}, **overrides)


class GoogleAuthenticationTests(unittest.TestCase):
    def test_official_verifier_receives_only_configured_audience(self):
        verifier = Mock(return_value=claims())
        user = GoogleAuthenticator(CONFIG, verifier).authenticate('test.jwt.signature')
        verifier.assert_called_once_with('test.jwt.signature', CLIENT_ID)
        self.assertEqual(user.subject, SUBJECT)
        self.assertEqual(user.email, ALLOWED_EMAIL)

    def test_malformed_input_never_calls_verifier(self):
        verifier = Mock()
        for token in ('', 'legacy-static-token', 'a.b.c.' + 'a' * 8200, 'a..b'):
            with self.subTest(token=token[:20]), self.assertRaises(InvalidIdentity):
                GoogleAuthenticator(CONFIG, verifier).authenticate(token)
        verifier.assert_not_called()

    def test_rejects_invalid_issuer_audience_expiry_authorized_party_subject(self):
        for change in ({'iss': 'https://evil.example.org'}, {'aud': 'other-client'},
                       {'exp': int(time.time()) - 10}, {'exp': True},
                       {'azp': 'different-party'}, {'sub': ''}):
            with self.subTest(change=change), self.assertRaises(InvalidIdentity):
                GoogleAuthenticator(CONFIG, Mock(return_value=claims(**change))).authenticate('a.b.c')

    def test_denies_other_email_unverified_and_subject_mismatch(self):
        for change in ({'email': EMAIL}, {'email': 'study-test+other@gmail.com'},
                       {'email_verified': False}, {'email_verified': 'true'},
                       {'sub': 'someone-else'}):
            with self.subTest(change=change), self.assertRaises(ForbiddenIdentity):
                GoogleAuthenticator(CONFIG, Mock(return_value=claims(**change))).authenticate('a.b.c')

    def test_config_rejects_wildcard_http_remote_and_paths(self):
        for origin in ('*', 'http://student.example.org', ORIGIN + '/path',
                       'https://@student.example.org', ORIGIN + '?x=y'):
            with self.subTest(origin=origin), self.assertRaises(ValueError):
                GoogleAuthConfig(CLIENT_ID, ALLOWED_EMAIL, origin)
        with self.assertRaises(ValueError):
            GoogleAuthConfig(CLIENT_ID, EMAIL, ORIGIN)
        with self.assertRaises(ValueError):
            GoogleAuthConfig('', ALLOWED_EMAIL, ORIGIN)


class GooglePreviewTests(unittest.TestCase):
    def test_google_contract_and_read_only(self):
        verifier = Mock(return_value=claims())
        with TestClient(create_google_preview(SyntheticStorage(), CONFIG, verifier)) as c:
            self.assertEqual(c.get('/health').json()['mode'], 'synthetic-google-preview')
            self.assertEqual(c.get('/catalogo').status_code, 401)
            self.assertEqual(c.get('/catalogo', headers={'Authorization': 'Bearer ' + 'x'*64}).status_code, 401)
            self.assertEqual(c.get('/auth/me', headers=AUTH).json(),
                             {'authenticated': True, 'email': ALLOWED_EMAIL, 'subject': SUBJECT})
            self.assertEqual(c.get('/catalogo', headers=AUTH).status_code, 200)
            self.assertEqual(c.get('/docs', headers=AUTH).status_code, 404)
            self.assertEqual(c.post('/catalogo', headers=AUTH).status_code, 405)
            response = c.get(f'/conteudo/{CID}/{NID}/{GID}/quiz', headers=AUTH)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.headers['cache-control'], 'private, no-store')

    def test_rejects_invalid_signature_wrong_account_and_provider_failure(self):
        cases = [(Mock(side_effect=InvalidIdentity()), 401),
                 (Mock(return_value=claims(email=EMAIL)), 403),
                 (Mock(side_effect=IdentityUnavailable()), 503)]
        for verifier, expected in cases:
            with self.subTest(expected=expected):
                with TestClient(create_google_preview(SyntheticStorage(), CONFIG, verifier)) as c:
                    response = c.get('/auth/me', headers=AUTH)
                    self.assertEqual(response.status_code, expected)
                    self.assertNotIn('test.jwt.signature', response.text)

    def test_cors_exact_origin_and_preflight(self):
        with TestClient(create_google_preview(SyntheticStorage(), CONFIG, Mock(return_value=claims()))) as c:
            headers = {'Origin': ORIGIN, 'Access-Control-Request-Method': 'GET',
                       'Access-Control-Request-Headers': 'authorization'}
            r = c.options('/catalogo', headers=headers)
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.headers['access-control-allow-origin'], ORIGIN)
            self.assertNotIn('access-control-allow-credentials', r.headers)
            r = c.get('/catalogo', headers={**AUTH, 'Origin': ORIGIN})
            self.assertEqual(r.headers['access-control-allow-origin'], ORIGIN)
            self.assertEqual(c.options('/catalogo', headers={**headers, 'Origin': 'https://evil.example.org'}).status_code, 400)
            r = c.get('/catalogo', headers={**AUTH, 'Origin': 'https://evil.example.org'})
            self.assertEqual(r.status_code, 403)
            self.assertNotIn('access-control-allow-origin', r.headers)
            self.assertEqual(c.options('/catalogo', headers={**headers, 'Access-Control-Request-Method': 'POST'}).status_code, 400)

    def test_refuses_non_synthetic_and_rechecks_catalog(self):
        verifier = Mock(return_value=claims())
        with self.assertRaises(RuntimeError):
            with TestClient(create_google_preview(MemoryQueueStorage(), CONFIG, verifier)):
                pass
        storage = SyntheticStorage()
        with TestClient(create_google_preview(storage, CONFIG, verifier)) as c:
            storage.state[1]['collections'][0]['name'] = 'Real'
            self.assertEqual(c.get('/catalogo', headers=AUTH).status_code, 503)
