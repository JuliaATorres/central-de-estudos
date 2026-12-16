# Prévia Render Free — implantada, homologação externa pendente

## Confirmação do gate local
Em 15/12/2026 o fluxo FastAPI v0.2 com PostgreSQL remoto, NotebookLM e Google Drive reais foi homologado pelo operador: criação de disciplina e notebook isolados, upload duplo com hash e sem geração automática, geração de quiz (26 questões), leitura pelo HTTP e recuperação após reinício. Consulta independente ao banco confirmou revisão 26, quatro jobs completos, zero ativos, um quiz no notebook de teste e zero hashes divergentes. Validação científica pendente. Dados de teste preservados.

## Próxima etapa: prévia de hospedagem isolada
`render.yaml` descreve um único serviço Python no plano **free** (sem banco Render, sem workers pagos, sem deploy automático). Região Virginia como escolha inicial entre regiões suportadas, não aferida quanto à latência. Python 3.11.9 e dependências mínimas fixadas segundo as versões homologadas. O build real Linux passou em 15/12/2026: Python 3.11.9 e as dependências fixadas foram instalados com sucesso.

`backend_preview_render.py` não disponibiliza endpoints de mutação, documentos OpenAPI ou CORS, não inicia o motor e rejeita:
- ausência de token privado da prévia;
- credencial com permissão de escrita/criação no schema;
- endpoint de banco diferente do indicado;
- catálogo sem marcador sintético ou que contenha disciplina não sintética.

A role deve ser criada especificamente na branch de teste existente, sem permissões além de uso do schema e leitura das tabelas necessárias. Não usar a role proprietária. Não inserir dados reais, credenciais Google ou cookies no Render nesta fase.

### Provisionamento
1. **Concluído:** conector Render autenticado na conta exclusiva de estudos; workspace confirmado pelo operador. Serviço no plano gratuito. Não habilitar faturamento.
2. **Concluído:** role dedicada criada exclusivamente na branch sintética, com `LOGIN`, `NOINHERIT`, `NOCREATEDB`, `NOCREATEROLE`, conexão limitada e permissões `CONNECT`, `USAGE` e `SELECT` nas quatro tabelas necessárias. Verificadas ausência de atributos elevados, memberships e privilégios de escrita nas tabelas do sistema. Não usar production.
3. **Concluído:** Web Service `central-estudos-preview` criado diretamente no Render, seguindo `render.yaml` da branch `feat/persistencia-neon`, com deploy automático desligado. Credencial de leitura e token aleatório configurados como variáveis privadas do serviço, sem publicação no GitHub. `PREVIEW_NEON_HOST` aponta exclusivamente para o host direto da branch sintética. Não compartilhar segredos no chat.
4. **Parcialmente concluído:** primeiro deploy `live`, build bem-sucedido, startup confirmou validação de role/destino/catálogo sintético; logs do Render mostram `GET /health` com HTTP 200. A verificação HTTP externa independente não conseguiu acessar a URL pela ferramenta disponível. Ainda testar leitura com token, bloqueio sem token/de escrita pela URL pública, suspensão/retomada e persistência no Neon.
5. Somente após homologação, desenvolver autenticação de usuário remoto (por exemplo, Google OIDC com allowlist, validação no servidor), CORS limitado ao frontend, estratégia de execução e renovação de autenticação NotebookLM/Drive. Não publicar o bearer administrativo no frontend. Sessões NotebookLM são credenciais de conta; não transferir para terceiros ou para o servidor sem avaliação de risco e autorização específica.

## Limitações do plano gratuito
Render informa 15 minutos sem tráfego HTTP/WebSocket de entrada para suspensão, retomada com espera e armazenamento local efêmero. O workspace dispõe de uma franquia mensal de horas; tráfego de saída incomum pode causar suspensão. Não configurar serviços para contornar ociosidade/cotas. Jobs em voo podem ser interrompidos; usar a fila persistente Neon e reconciliação, sem repetição automática. Dados finais permanecem no Neon/Drive.

Referências oficiais consultadas:
- https://render.com/docs/free
- https://render.com/docs/deploy-fastapi
- https://render.com/docs/blueprint-spec
- https://render.com/docs/configure-environment-variables
- https://render.com/docs/python-version

## Resultado do primeiro deploy — 15/12/2026

- URL pública prevista pelo Render: https://central-estudos-preview.onrender.com/health
- Commit executado: `d336b36c53901a2c1ccee968d91505d2f788b1dd`.
- Serviço `live`, plano Free, Virginia, auto deploy desligado; nenhuma infraestrutura paga provisionada. O limite de gratuidade depende das franquias e da configuração de faturamento da conta.
- Ambiente Linux: build e startup confirmados; duas respostas HTTP 200 no health check do Render.
- Nenhum dado real, credencial Google, cookie ou role de produção transferido. Nenhuma modificação no banco de produção.
- Os 32 testes locais cumulativos com armazenamento simulado permanecem como evidência anterior; não substituem a validação HTTP externa.
- Não publicar o backend de escrita ou o frontend autenticado antes de estabelecer autenticação remota, CORS restrito, recuperação de jobs e estratégia de sessões Google.
