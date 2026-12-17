# Learnthru — integração isolada (17/12/2026)

Nova interface React + TypeScript + Tailwind exportada do Google AI Studio, integrada por meio dos contratos existentes do FastAPI. Esta pasta **não substitui** a aplicação publicada em /app/ nem altera o servidor ou os dados. Não há configuração de deploy automático.

## Executar
```bash
npm ci
npm run lint
npm test
npm run build
npm run dev
```

Por padrão, a interface exige login oficial Google e autorização do servidor real. Para uma demonstração isolada, use `VITE_CENTRAL_REAL_MODE=0 npm run dev`. Não copie dados reais para a demonstração; ela usa somente fixtures e armazenamento local próprio. Nunca inclua segredos no Vite.

## Integração efetuada
- Sessão de produção em memória, autenticada pelo mesmo contrato `POST /auth/session`; catálogo e artefatos armazenados consumidos pelas rotas reais existentes.
- Material inválido ou ausente é sinalizado, não substituído por conteúdo fictício. Nenhuma geração automática.
- Gestão de disciplina, notebook, PDF e artefatos por formulário autenticado em Disciplinas, reutilizando o mecanismo existente de integração, jobs, idempotência e prévia de exclusão. Botões locais de mutação ficam desabilitados no modo real.
- Agenda, perfil editado, favoritos, preferências e histórico de desempenho: temporários nesta sessão real, sem persistência remota ainda. Sem vinculação automática ao Google Agenda.
- Sem alterações no backend, fluxo de deploy ou Neon. As operações reais de escrita precisam de homologação autorizada; não foram disparadas durante a integração.

## Próximas etapas
1. Homologar login real na origem autorizada e leitura de materiais existentes (incluindo PDFs; a nova UI ainda não tem visualizador real do Drive).
2. Homologar operações de escrita com dados descartáveis, com autorização e confirmação; aprimorar os botões contextuais e o catálogo arquivado.
3. Implementar persistência remota por conta de perfil, agenda, favoritos e desempenho, com migrações e testes.
4. Autorizar Google Agenda via OAuth separado, sincronização e lembretes no celular; não afirmar conexão até verificar.
5. Testar navegação no celular, acessibilidade e carga; corrigir eventuais diferenças visuais antes de publicação.

## Homologação posterior (17/12/2026)

- Prévia separada em /learnthru-preview/, preservando /app/. Carregamento das abas sob demanda.
- Histórico autentica e pagina por conta, deduplica sessões e tentativas e envia cada sessão com ID estável. O backend precisa do endpoint /estudo/historico e da migração 003; sem ele a interface deixa explícito que o histórico é temporário. Erros de escrita têm retry com a mesma chave.
- Envio manual de compromissos ao Google Agenda via OAuth oficial independente do login. Confere a conta autorizada, envia somente o compromisso selecionado, conserva o ID determinístico e não altera um evento conflitante que não tenha sido criado pelo Learnthru. Não guarda tokens nem importa/apaga eventos. Sincronização automática/bidirecional ainda não habilitada; requer API Calendar habilitada, consentimento e teste de notificações da estudante.
- Nenhuma atividade acadêmica real disparada durante testes locais. Login de homologação e verificação dos artefatos reais ainda precisam da conta autorizada.
