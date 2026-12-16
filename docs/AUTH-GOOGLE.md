# Login Google — prévia sintética

## Objetivo e fronteiras

Validar login oficial com a conta exclusiva de estudos, sem expor o bearer
administrativo, chave do Neon, OAuth do Drive ou sessão do NotebookLM ao
frontend. Implementação isolada da prévia atual: `backend_preview_google.py`
é somente leitura, usa as mesmas guardas de branch sintética/role de leitura
e não disponibiliza motor, jobs de escrita nem dados reais. O teste de
suspensão do modo token foi concluído; a troca de modo preserva as guardas.

### Contrato

- Google Identity Services (GIS), botão oficial e callback JavaScript.
- O navegador envia o ID token Google em `Authorization: Bearer <id_token>`
  **apenas** ao backend HTTPS configurado. Não é um token OAuth de acesso ao
  Drive. O cliente de prova não grava credenciais em URL, cookies,
  localStorage ou sessionStorage. Em logout/após expiração/refresh da página,
  será necessário autenticar novamente. Não há sessão persistente nem
  refresh token nesta prova.
- Backend: usa `google.oauth2.id_token.verify_oauth2_token` com client ID
  Web explícito, verifica assinatura, emissor, audiência e validade;
  confere e-mail Gmail autorizado e verificado, `sub` estável e `azp`
  quando presente. Uma conta Google válida diferente não recebe acesso.
  O subject pode ser fixado em `GOOGLE_ALLOWED_SUBJECT` após a primeira
  homologação. Esse claim será a identidade estável do usuário, nunca
  um e-mail proveniente do browser sem verificação criptográfica.
- Não há fallback para bearer estático ou token administrativo. Não
  aceitar tokens de acesso OAuth, JWT assinados por terceiros ou tokens de
  outro cliente. Erros de transporte Google resultam em 503, sem vazamento.
- CORS exato para uma origem configurada, sem cookies cross-origin,
  autorização em cada leitura. GitHub Pages compartilha a origem inteira
  do proprietário (não o caminho de um repositório); CORS não é autenticação.
- `GET /health` público e mínimo; `GET /auth/me`, `GET /catalogo`,
  `GET /conteudo/...` exigem identidade válida. Métodos de mutação recusados
  (preflight OPTIONS é permitido apenas para leitura da origem aprovada).

## Configuração necessária (sem criar recursos pagos)

1. No projeto Google Cloud da conta de estudos, criar um **novo cliente OAuth
   do tipo aplicativo Web** para o login. Não reutilizar o OAuth Desktop
   do Drive. Usar Google Identity Services para autenticação somente,
   sem solicitar escopos Drive/NotebookLM; manter a tela de consentimento
   de teste e incluir a conta de estudos como testadora se necessário.
2. Autorizar a origem JavaScript exata para o teste: por exemplo
   `http://localhost:8000` para o teste local servido por Python e
   `https://juliaatorres.github.io` quando o GitHub Pages estiver configurado.
   Não cadastrar a rota /central-de-estudos como origem. O popup usa
   callback JS; não incluir client secret no frontend. O ID token recebido
   em memória não deve ser salvo em arquivos, logs, repositório ou chat.
3. Usar o **mesmo serviço gratuito** e a mesma branch de prévia, sem mudar
   comandos de build/start. O modo é selecionado explicitamente no ambiente
   privado do Render. Acrescentar as variáveis abaixo sem substituir as
   existentes. Não usar Neon production. Para rollback, colocar
   PREVIEW_AUTH_MODE=token e reimplantar; o token anterior permanece privado.
   Configuração Google inválida não resulta em fallback de autenticação.

```text
Build: pip install -r requirements-render-preview.txt
Start: python -m uvicorn backend_preview_render:app --host 0.0.0.0 --port $PORT --workers 1
PREVIEW_AUTH_MODE=google
PYTHON_VERSION=3.11.9
DATABASE_URL=conexão da role sintética já provisionada (privada)
PREVIEW_NEON_HOST=hostname sintético já confirmado
GOOGLE_WEB_CLIENT_ID=ID do cliente Web (público)
GOOGLE_ALLOWED_EMAIL=endereço Gmail exclusivo de estudos (configuração no servidor)
CENTRAL_FRONTEND_ORIGIN=http://localhost:8000
GOOGLE_ALLOWED_SUBJECT=opcional na primeira prova; fixar após confirmar a conta
```

O ID público informado já está configurado em `examples/login-google/config.mjs`. A origem da API está
explicitamente configurada em HTTPS para a prévia da Central. Servir a pasta
com `python -m http.server 8000 --bind 127.0.0.1 --directory examples/login-google`
e abrir http://localhost:8000 . Não publicar ou usar antes de implantar
o novo modo Google. O exemplo não é a interface final React.

## Verificações

- `python -m unittest discover -s tests -v` — 44 testes passaram no
  ambiente local Python 3.12.16, dos quais 12 para login/CORS e seleção explícita do modo. O storage
  e verificador Google são simulados; não comprova assinatura real ou
  disponibilidade da dependência em Render/Python 3.11.9.
- `node --test tests/test_google_client.mjs` — 3 testes passaram, com
  fetch simulado, cobrindo origem HTTPS, cabeçalhos sem redirecionamento,
  logout, expiração e rejeição.
- Testar futuramente no navegador real: login da conta autorizada, acesso
  ao catálogo sintético, outra conta negada, logout, token ausente/
  expirado/rejeitado, preflight CORS, rejeição de POST, reinício Render
  e confirmação do Neon sintético. Não compartilhar tokens.
- PENDENTE antes de acesso a produção: definir sessões curtas com revogação
  e autenticação persistente segura, pin de subject, cache de chaves públicas
  conforme Cache-Control, rate limit contra abuso, revisão XSS/CSP,
  política de origem e segurança do frontend, auditoria, credenciais de
  menor privilégio, renovação e armazenamento separado do Drive/NotebookLM,
  homologação do motor Linux, recuperação de jobs e privacidade. O ID token
  direto em cada GET é apenas opção para esta prova isolada; não é uma
  decisão final para sessão de produção.

Referências oficiais:
- https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
- https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid
- https://developers.google.com/identity/gsi/web/guides/integrate
