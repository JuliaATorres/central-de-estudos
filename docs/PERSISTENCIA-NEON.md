# Central de Estudos — etapa de persistência (pré-integração)

## O que contém

- `persistencia_neon.py`: adaptador PostgreSQL para catálogo schema 3, arquivos gerados e jobs, mais ponte de checkpoints compatível com os hooks do motor v0.5C. Os PDFs permanecem no Google Drive. Não inclui credenciais.
- `importar_neon.py`: preparação de importação integral sem sobrescrever banco inicializado. O padrão é inspeção local, sem conexão nem modificações.
- `migrations/001_persistencia.sql`: definição do esquema 001 já observado na produção. **Não executar novamente** em um banco que já tem essa migração.
- `requirements-neon.txt`: dependência adicional para a integração (versão exata a fixar após homologação com Python 3.11.9).
- `tests/test_persistencia_neon.py`: testes unitários de validação e do contrato de checkpoint, usando armazenamento simulado. Não são teste do driver psycopg.

## Estado verificado

No projeto Neon da conta de estudos da Júlia, a branch `production` possui o schema `central_estudos`, com quatro tabelas: `catalog_state`, `generated_files`, `jobs`, `schema_migrations`. A migração 001 está registrada. Os dados sintéticos foram gravados somente na branch temporária `br-soft-pine-b6nxig5e`. O banco de produção estava vazio no início da sessão, sem importação realizada pelo assistente.

Um checkpoint guarda o catálogo integral (incluindo journal e histórico) e os novos arquivos ou manifestos alterados na mesma transação, com comparação de revisão. Arquivos de geração são preservados mesmo depois de mover o notebook. A leitura de um material verifica seu SHA-256. Não há fallback para disco quando um checkpoint falha. A sincronização do motor com a API ainda precisa ser implementada e homologada.

## Testes puramente locais

Na raiz do repositório:

```powershell
python -m unittest discover -s tests -v
```

O teste acima não acessa a internet ou o Neon. Resultado durante a preparação: 12 testes aprovados em Python 3.12.16. O ambiente do usuário usa Python 3.11.9, que ainda precisa de teste real.

## Preparar a migração dos dados atuais (somente leitura)

Encerre o FastAPI e o motor antes de inspecionar, para evitar alterações durante a leitura. Preserve o diretório `materiais` integral e a pasta de jobs; não envie esses dados ao GitHub. O exemplo usa os caminhos do projeto Windows original e supõe que o pacote foi extraído na pasta de código:

```powershell
cd C:\Users\paulo\central-estudos
.\.venv\Scripts\python.exe .\importar_neon.py --materiais .\materiais --jobs "$env:LOCALAPPDATA\CentralDeEstudos\api-local\jobs" --servidor-parado
```

O dry-run apenas valida as referências e informa contagens. Se um manifesto ou arquivo referenciado estiver ausente, ou houver job em execução, a importação é bloqueada. Ele não corrige silenciosamente inconsistências. Arquivos órfãos não referenciados pelo catálogo não são importados; conservar o backup local completo.

**Não usar `--apply` ainda.** Primeiro homologar o driver em uma branch descartável e integrar o FastAPI. A importação explícita, quando autorizada, aceita apenas um banco vazio e é atômica. Uma resposta ambígua após a conexão exige verificar o banco antes de repetir; não usar fallback nem apagar registros.

## Próxima entrega (não concluída neste pacote)

1. Testar psycopg no Python 3.11.9 e em branch de teste, usando uma URL privada em variável de ambiente; não mostrar nem incluir URL de conexão, cookies ou credenciais em código ou GitHub. A API deve usar conexão SSL e credencial de privilégio mínimo.
2. Integrar `EngineCheckpoint.load/store` explicitamente ao motor e substituir armazenamento em disco da API por `NeonStorage`, inclusive leitura de artefatos. Usar pasta temporária isolada por job e preservar o caminho do PDF staged local. Manter versão local testada intacta.
3. Implementar exclusão mútua e claim de jobs no banco, estado de interrupção e reconciliação conservadora. Este módulo sozinho não implementa uma fila distribuída. Uma falha entre uma chamada remota e a confirmação do checkpoint continua exigindo reconciliação; não repetir mutações incertas automaticamente.
4. Validar reinício abrupto, concorrência, idempotência, recuperação de AUTH_ERROR, ausência de credenciais em logs, proteção dos endpoints e leitura de materiais inativos. Configurar autenticação remota em vez de embutir token no frontend público.
5. Importar catálogo/arquivos/jobs reais com backup e autorização, verificar contagens, publicar API somente quando homologada, e então ligar a interface no GitHub Pages.

O pacote foi preparado para a branch feat/persistencia-neon. Não substituir os scripts v0.5C/v0.1 diretamente. A integração e homologação do driver continuam pendentes.
