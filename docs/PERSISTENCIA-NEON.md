# Central de Estudos — persistência Neon e FastAPI v0.2

## Entrega da branch `feat/persistencia-neon`

- `persistencia_neon.py`: adaptador PostgreSQL para catálogo schema 3, arquivos gerados e jobs. Checkpoints atômicos com revisão e integridade SHA-256; histórico preservado.
- `importar_neon.py`: importação integral, inicialmente em modo de inspeção. Não sobrescreve banco inicializado.
- `fila_neon.py`: fila durável, uma operação ativa global, claim exclusivo, chaves de idempotência opcionais, controle de revisão e propriedade do job. Operações interrompidas exigem reconciliação.
- `motor_estudos_neon.py`: ponte entre o motor v0.5C e os checkpoints Neon, em subprocesso isolado por job.
- `backend_estudos_v02.py`: API FastAPI integrada à fila, catálogo e materiais Neon, preservando os contratos HTTP principais da versão anterior. PDFs permanecem no Google Drive, upload não gera conteúdo automaticamente.
- `recuperar_job_neon.py`: recuperação administrativa de job abandonado. Só executar depois de parar **todos** os servidores e confirmar que nenhum subprocesso do job está vivo. Não reenvia operações remotas; exige reconciliação e reconhecimento antes de novas escritas.
- `testar_neon.py`: teste real do driver Python e do armazenamento em branch sintética, sem NotebookLM e Drive.
- `migrations/001_persistencia.sql`, `002_job_exclusivo.sql`: esquema inicial e índice exclusivo de operação ativa.
- `requirements-neon.txt`: dependência adicional psycopg 3. Versão `3.3.10` fixada após homologação no Python 3.11.9.

Os scripts locais v0.1 e v0.5C permanecem intactos. Nenhuma credencial, PDF, catálogo real ou material gerado é publicado neste repositório.

## Estado verificado em 15/12/2026

- Projeto Neon da conta de estudos de Júlia: `super-bread-24359068`, banco `neondb`.
- Produção `br-late-salad-b6jjet6p`: migrações 001 e 002 aplicadas e verificadas; a 002 foi autorizada explicitamente após homologação. Índice `jobs_one_active_idx` presente. Importação inicial realizada pelo operador a partir do backup e confirmada por consulta independente: revisão 1, contagens coincidentes com dry-run, todos os hashes SHA-256 dos arquivos corretos, nenhum job ativo.
- Branch temporária `br-soft-pine-b6nxig5e`: migrações 001 e 002; dados exclusivamente sintéticos.
- No Neon de teste, foi verificada a rejeição SQL de uma segunda operação ativa (restrição de unicidade) e a transição queued → running → completed.
- 32 testes locais em Python 3.12.16 (12 de persistência, 13 de API/backend, 3 de validação do destino de importação, 1 de configuração privada do motor e 3 da prévia Render), com armazenamento e chamadas externas simulados.
- Homologação real concluída no Windows com Python 3.11.9, psycopg 3.3.10 e PostgreSQL 18.7, exclusivamente na branch de teste. Conexão, idempotência, exclusão mútua, checkpoint, integridade SHA-256 e rejeição de revisão antiga aprovados. Job sintético confirmado no Neon como completed, revisão 3, 3 arquivos sintéticos e 0 jobs ativos. Não implica homologação de chamadas reais ao NotebookLM/Drive pela API v0.2.
- A produção, o NotebookLM e o Drive não sofreram mutações por este teste.

A fila não promete execução exatamente uma vez em serviços externos: uma falha entre uma chamada remota e o checkpoint exige reconciliação; não reenviar automaticamente, nem usar fallback ao disco. Jobs queued/running encontrados no reinício não são executados ou marcados como abandonados automaticamente. A recuperação manual exige confirmar o encerramento do executor original. O frontend público nunca deve carregar credencial do Neon, Drive, NotebookLM ou token administrativo.

## Homologar o driver no Windows

No Neon, selecione **somente** a branch temporária `br-soft-pine-b6nxig5e` e copie a URL de conexão direta (SSL). Não cole essa URL no chat, GitHub ou linha de comando; o script aceita entrada oculta no terminal. O marcador sintético é conferido antes de qualquer escrita. Não use o banco de produção neste teste. Use o ambiente Python 3.11.9 já instalado:

```powershell
cd C:\Users\paulo\central-estudos-repo
git fetch origin
git switch feat/persistencia-neon
git pull --ff-only
$py = "C:\Users\paulo\central-estudos\.venv\Scripts\python.exe"
& $py -m pip install -r .\requirements-neon.txt
& $py .\testar_neon.py --smoke-test
```

O script usa `DATABASE_URL` se definida. Para forçar a entrada oculta da URL de teste, remova primeiro essa variável **apenas da sessão atual** com `Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue`. Confirme que a saída apresenta `connection: ok`, `status: ok`, `exclusive_job: true`, `idempotency: true`, `hash_ok: true`, `stale_revision_rejected: true`. Sem `--smoke-test`, apenas a conexão e o esquema são inspecionados. Em falha, confira o job sintético; não repita escritas incertas.

## Rodar testes locais

```powershell
& $py -m unittest discover -s tests -v
```

Não acessa internet ou serviços reais.

## Preparar a migração dos dados atuais (somente leitura)

Encerre o FastAPI e o motor antes da inspeção. Preserve um backup integral do diretório `materiais` e dos jobs; não publique os dados no GitHub. Na pasta do repositório:

```powershell
& $py .\importar_neon.py --materiais "C:\Users\paulo\central-estudos\materiais" --jobs "$env:LOCALAPPDATA\CentralDeEstudos\api-local\jobs" --servidor-parado
```

Dry-run verifica referências e conta registros. Ausências ou jobs ativos bloqueiam importação; arquivos órfãos não referenciados não são importados. Guarde backup completo. O dry-run real foi aprovado. Faça uma cópia independente de `materiais` e `jobs` antes de importar. A importação explícita usa o backup, exige confirmação interativa `IMPORTAR`, hostname direto esperado (sem credencial), URL de conexão oculta, TLS e migrações 001/002. Aceita banco vazio e é atômica; em resposta ambígua, verificar estado antes de repetir.

```powershell
# $backup precisa apontar para a cópia de segurança criada localmente.
# Substitua HOST_DIRETO_PRODUCAO pelo hostname do endpoint de produção confirmado no Neon, sem usuário/senha.
& $py .\importar_neon.py --materiais "$backup\materiais" --jobs "$backup\jobs" --servidor-parado --apply --expected-host "HOST_DIRETO_PRODUCAO"
```

Não envie a URL de conexão pelo chat. Nenhuma senha deve ir ao repositório.

## Homologação HTTP de leitura

`testar_api_neon.py` cria o FastAPI v0.2 em memória via TestClient, abre conexões PostgreSQL explicitamente read-only, bloqueia chamadas externas, gera um token efêmero e verifica catálogo, histórico, materiais ativos/inativos, autenticação, hashes e reinício. Digite a URL direta do endpoint correto na entrada oculta. O script não publica servidor.

```powershell
& $py .\testar_api_neon.py --expected-host "HOST_DIRETO_PRODUCAO"
```

Homologação real de leitura aprovada com Python 3.11.9: autenticação e reinício confirmados, integridade de todos os arquivos, conteúdos ativos acessíveis e conteúdos inativos bloqueados. Não houve chamadas externas nem alterações no banco.

## Homologação integrada do motor

`testar_motor_neon.py` requer a confirmação explícita `HOMOLOGAR`, o hostname direto correto, uma coleção já existente para conferir a sessão NotebookLM, e a conta Drive esperada. Consulta a conta do Drive sem abrir login interativo. Cria exclusivamente uma nova disciplina de teste, um notebook, envia um PDF e gera um quiz selecionando somente a fonte enviada. Verifica o hash e a recuperação do quiz pelo FastAPI após reinício. Os dados de teste ficam preservados; nenhuma exclusão é automática. Ao falhar, não reenvie a operação: confira os jobs e o catálogo.

**Homologado por execução real do operador:** quatro operações concluídas, upload duplo com integridade e sem geração automática, quiz de 26 questões, conteúdo recuperado via HTTP após reinício. O conector Neon confirmou revisão 26, quatro jobs completed, nenhum ativo, um quiz novo e nenhum hash divergente. O primeiro teste foi interrompido na verificação de sessão antes das escritas, e a tentativa seguinte passou. Validação científica permanece pendente.

Configure o caminho privado do JSON OAuth Desktop com `CENTRAL_DRIVE_CREDENTIALS` ao iniciar a API ou `--drive-credentials` no teste de integração. Não copie segredos para o repositório. O código usa essa configuração apenas nos comandos que aceitam a opção.

## Próximos passos

1. **Concluído:** homologar driver real no Python 3.11.9 (branch sintética).
2. **Concluído:** dry-run, migração 002 de produção, importação inicial pelo operador e validação do banco. Configurar credencial de privilégio mínimo/SSL para o backend, sem exposição pública.
3. **Concluído para o fluxo principal:** leitura real, upload duplo, quiz seletivo e reinício da API v0.2. Pendentes as regressões multigeradores e a homologação de falhas/recuperação no Linux remoto. O teste local simulado não substitui essa etapa.
4. **Prévia gratuita Render implantada:** serviço Free `live`, build Linux Python 3.11.9 e health check interno HTTP 200 confirmados; role exclusiva de leitura e catálogo sintético. Pendente validar HTTP externo (token, bloqueio de mutação, suspensão/retomada e persistência), estratégia de renovação de sessões NotebookLM/Drive e autenticação remota segura. Ver [DEPLOY-RENDER.md](DEPLOY-RENDER.md). Não publicar o backend de escrita na internet: a gestão de acesso remoto permanece pendente.
5. Conectar frontend no GitHub Pages, visualizador de PDFs, geração seletiva, gerenciamento, chat e evolução dos simulados.
