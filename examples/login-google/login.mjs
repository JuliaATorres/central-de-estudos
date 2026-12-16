import {CLIENT_ID, API_ORIGIN} from './config.mjs';
import {GooglePreviewSession} from './auth-client.mjs';

const output = document.getElementById('status');
const read = document.getElementById('read');
const logout = document.getElementById('logout');
const button = document.getElementById('google-button');
const session = new GooglePreviewSession(API_ORIGIN);
let uiEpoch = 0;

function status(message) {
  output.textContent = message;
  read.hidden = logout.hidden = !session.signedIn;
}

async function onCredential(response) {
  const epoch = ++uiEpoch;
  status('Verificando sua conta...');
  try {
    await session.signIn(response.credential);
    if (epoch === uiEpoch) status('Conta Google autorizada.');
  } catch (err) {
    if (epoch === uiEpoch) {
      const message = err?.code === 'NETWORK' ? 'Falha de conexão com a API (rede/CORS).'
        : err?.status === 401 ? 'Identificação Google rejeitada (HTTP 401).'
        : err?.status === 403 ? 'Conta ou origem não autorizada (HTTP 403).'
        : err?.status === 503 ? 'Verificação Google ou API indisponível (HTTP 503).'
        : Number.isInteger(err?.status) ? 'Erro na API (HTTP ' + err.status + ').'
        : 'Não foi possível validar a credencial Google.';
      status(message);
    }
  }
}

logout.addEventListener('click', () => {
  uiEpoch++;
  session.signOut();
  globalThis.google?.accounts?.id?.disableAutoSelect();
  status('Sessão encerrada.');
});

read.addEventListener('click', async () => {
  const epoch = uiEpoch;
  try {
    const catalog = await session.readCatalog();
    if (epoch === uiEpoch) status('Catálogo recebido: ' + catalog.collections.length + ' disciplina(s) sintética(s).');
  } catch {
    if (epoch === uiEpoch) status('Não foi possível ler o catálogo. Entre novamente se necessário.');
  }
});

if (/^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(CLIENT_ID)) {
  // Callback JavaScript (popup): não utiliza login_uri, cookie de autenticação
  // do hub nem redireciona tokens para parâmetros de URL.
  const gis = document.createElement('script');
  gis.src = 'https://accounts.google.com/gsi/client';
  gis.async = true;
  gis.onload = () => {
    globalThis.google.accounts.id.initialize({client_id: CLIENT_ID, callback: onCredential,
      auto_select: false, ux_mode: 'popup'});
    globalThis.google.accounts.id.renderButton(button, {type: 'standard', theme: 'outline', size: 'large'});
    status('Entre com a conta de estudos.');
  };
  gis.onerror = () => status('Login Google indisponível.');
  document.head.append(gis);
} else {
  status('Configure o ID OAuth Web antes de testar.');
}
