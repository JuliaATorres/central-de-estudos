"""Autenticação Google OIDC, sem sessão Google/Drive ou token administrativo.

O verificador oficial confirma assinatura, emissor, expiração e audiência.
O servidor autoriza exclusivamente um endereço Gmail explicitamente configurado;
o identificador estável do usuário é o claim sub (opcionalmente fixado).
"""
import os
import re
import time
from dataclasses import dataclass
from urllib.parse import urlsplit


class InvalidIdentity(Exception):
    pass


class ForbiddenIdentity(Exception):
    pass


class IdentityUnavailable(Exception):
    pass


@dataclass(frozen=True)
class GoogleAuthConfig:
    client_id: str
    allowed_email: str
    frontend_origin: str
    allowed_subject: str | None = None

    def __post_init__(self):
        if not re.fullmatch(r'[0-9]+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com', self.client_id):
            raise ValueError('Configure o ID do cliente OAuth Web.')
        if not re.fullmatch(r'[^@\s]+@gmail\.com', self.allowed_email, re.I):
            raise ValueError('Configure um único endereço Gmail autorizado.')
        origin = urlsplit(self.frontend_origin)
        if (origin.username is not None or origin.password is not None or not origin.hostname
                or not re.fullmatch(r'[a-z0-9.-]+', origin.hostname)
                or self.frontend_origin != f'{origin.scheme}://{origin.netloc}'
                or origin.scheme not in ('https', 'http')
                or (origin.scheme == 'http' and origin.hostname not in ('localhost', '127.0.0.1'))):
            raise ValueError('Configure uma origem HTTPS exata (HTTP apenas em loopback).')
        if origin.port is not None and not 1 <= origin.port <= 65535:
            raise ValueError('Porta de origem inválida.')
        if origin.netloc != origin.hostname + (f':{origin.port}' if origin.port is not None else ''):
            raise ValueError('A origem deve ter hostname e porta canônicos.')
        if self.allowed_subject is not None and (not self.allowed_subject.strip()
                or len(self.allowed_subject) > 255):
            raise ValueError('Identificador Google inválido.')

    @classmethod
    def from_env(cls):
        return cls(os.environ['GOOGLE_WEB_CLIENT_ID'],
                   os.environ['GOOGLE_ALLOWED_EMAIL'],
                   os.environ['CENTRAL_FRONTEND_ORIGIN'],
                   os.getenv('GOOGLE_ALLOWED_SUBJECT') or None)


@dataclass(frozen=True)
class GoogleIdentity:
    subject: str
    email: str


def verify_google_token(token, client_id):
    """A biblioteca oficial Google valida a assinatura com chaves públicas HTTPS."""
    try:
        import requests
        from google.auth.exceptions import GoogleAuthError, TransportError
        from google.auth.transport.requests import Request
        from google.oauth2.id_token import verify_oauth2_token
    except ImportError:
        raise IdentityUnavailable() from None
    try:
        with requests.Session() as session:
            request = Request(session=session)

            def transport(url, method='GET', **kwargs):
                kwargs['timeout'] = 8
                return request(url, method=method, **kwargs)

            return verify_oauth2_token(token, transport, audience=client_id)
    except TransportError:
        raise IdentityUnavailable() from None
    except (ValueError, GoogleAuthError):
        raise InvalidIdentity() from None
    except Exception:
        # Falha fechada: não registrar corpo, JWT ou dados do provedor.
        raise IdentityUnavailable() from None


class GoogleAuthenticator:
    def __init__(self, config, verifier=verify_google_token):
        self.config = config
        self.verifier = verifier

    def authenticate(self, token):
        # Rejeita entrada arbitrária ou longa antes de buscar chaves do Google.
        if (not isinstance(token, str) or len(token) > 8192
                or not re.fullmatch(r'[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+', token)):
            raise InvalidIdentity()
        claims = self.verifier(token, self.config.client_id)
        if not isinstance(claims, dict):
            raise InvalidIdentity()
        expiry = claims.get('exp')
        subject = claims.get('sub')
        if (claims.get('iss') not in ('accounts.google.com', 'https://accounts.google.com')
                or claims.get('aud') != self.config.client_id
                or ('azp' in claims and claims['azp'] != self.config.client_id)
                or type(expiry) is not int or expiry <= time.time()
                or not isinstance(subject, str) or not subject.strip() or len(subject) > 255):
            raise InvalidIdentity()
        email = claims.get('email')
        if (claims.get('email_verified') is not True
                or not isinstance(email, str)
                or email.casefold() != self.config.allowed_email.casefold()
                or (self.config.allowed_subject is not None and subject != self.config.allowed_subject)):
            raise ForbiddenIdentity()
        return GoogleIdentity(subject, email)
