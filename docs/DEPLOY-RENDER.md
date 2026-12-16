# Prévia Render Free — implantação pendente

## Confirmação do gate local
Em 15/12/2026 o fluxo FastAPI v0.2 com PostgreSQL remoto, NotebookLM e Google Drive reais foi homologado pelo operador: criação de disciplina e notebook isolados, upload duplo com hash e sem geração automática, geração de quiz (26 questões), leitura pelo HTTP e recuperação após reinício. Consulta independente ao banco confirmou revisão 26, quatro jobs completos, zero ativos, um quiz no notebook de teste e zero hashes divergentes. Validação científica pendente. Dados de teste preservados.

## Próxima etapa: prévia de hospedagem isolada
`render.yaml` descreve um único serviço Python no plano **free** (sem banco Render, sem workers pagos, sem deploy automático). Região Virginia como escolha inicial entre regiões suportadas, não aferida quanto à latência. Python 3.11.9 e dependências mínimas fixadas segundo as versões homologadas. O build real Linux ainda precisa ser testado.

`backend_preview_render.py` não disponibiliza endpoints de mutação, documentos OpenAPI ou CORS, não inicia o motor e rejeita:
- ausência de token privado da prévia;
- credencial com permissão de escrita/criação no schema;
- endpoint de banco diferente do indicado;
- catálogo sem marcador sintético ou que contenha disciplina não sintética.

A role deve ser criada especificamente na branch de teste existente, sem permissões além de uso do schema e leitura das tabelas necessárias. Não usar a role proprietária. Não inserir dados reais, credenciais Google ou cookies no Render nesta fase.

### Provisionamento
1. Autenticar o conector Render na conta exclusiva de estudos e confirmar workspace/plano gratuito. Não habilitar faturamento.
2. Preparar, mediante autorização, role PostgreSQL de leitura na branch sintética. Não usar production.
3. Criar Web Service a partir do `render.yaml` na branch `feat/persistencia-neon`, sem gravar valores privados no GitHub. `DATABASE_URL` precisa ser fornecida no painel seguro do Render; `PREVIEW_NEON_HOST` recebe o hostname direto da branch sintética; `PREVIEW_API_TOKEN` é gerado pelo Render. Não compartilhar segredos no chat.
4. Conferir build, health e leitura com token, bloqueio de escrita e sem token. Testar suspensão/retomada; verificar que dados permaneceram no Neon.
5. Somente após homologação, desenvolver autenticação de usuário remoto (por exemplo, Google OIDC com allowlist, validação no servidor), CORS limitado ao frontend, estratégia de execução e renovação de autenticação NotebookLM/Drive. Não publicar o bearer administrativo no frontend. Sessões NotebookLM são credenciais de conta; não transferir para terceiros ou para o servidor sem avaliação de risco e autorização específica.

## Limitações do plano gratuito
Render informa 15 minutos sem tráfego HTTP/WebSocket de entrada para suspensão, retomada com espera e armazenamento local efêmero. O workspace dispõe de uma franquia mensal de horas; tráfego de saída incomum pode causar suspensão. Não configurar serviços para contornar ociosidade/cotas. Jobs em voo podem ser interrompidos; usar a fila persistente Neon e reconciliação, sem repetição automática. Dados finais permanecem no Neon/Drive.

Referências oficiais consultadas:
- https://render.com/docs/free
- https://render.com/docs/deploy-fastapi
- https://render.com/docs/blueprint-spec
- https://render.com/docs/configure-environment-variables
- https://render.com/docs/python-version

A prévia foi testada com armazenamento simulado (32 testes locais cumulativos); nenhum serviço Render criado, role criada, segredo transferido ou hospedagem homologada neste commit.
