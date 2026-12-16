# Central de Estudos — frontend de homologação
Interface React, TypeScript e Vite. Somente leitura do catálogo **sintético** do serviço Render Free homologado. Não é produção e não possui upload, geração, chat, CRUD, progresso persistente ou leitor PDF.js nesta etapa.

## Teste local
Requer Node.js 22.12+ (ou 24 LTS) e npm. Libere a porta 8000 encerrando o servidor Python de teste pelo Ctrl+C.
```powershell
cd C:\Users\paulo\central-estudos-repo\frontend
npm ci
npm test
npm run build
npm run preview
```
Abra **http://localhost:8000** (não 127.0.0.1). Entre com a conta Google de estudos, navegue em Início / Disciplinas / Materiais, abra um artefato e saia. A API pode demorar para despertar; tente atualizar o catálogo. A origem CORS autorizada atualmente é localhost:8000. O cliente OAuth Web público está no código; não use client secret, cookie, token administrativo ou credencial do banco.

`npm run dev` e `http://localhost:8000/?demo=1` oferecem uma **demonstração fictícia independente**, sem rede de API ou dados da Júlia. Esse modo é somente DEV, não é incluído na distribuição. A sessão real guarda ID token só na memória, usa GET autenticado HTTPS para /auth/me, /catalogo e /conteudo, sem cookies, storage, URL com token ou redirecionamento. Logout local não revoga o token no provedor; sessão persistente/revogação e rate limit ainda precisam de homologação de produção.

## Critérios
- Layout responsivo derivado do Design System do projeto (azul #3B5795/coral #EE929C, três regiões desktop, menu inferior no celular). Busca, filtros, navegação, calendário, leitura de formatos e estados de vazio/erro/carregamento.
- Não mostrar lembretes, atividades ou progresso inventados; demonstração DEV marcada como fictícia. Conteúdo de resumo ainda é texto simples, e questões/flashcards são visualizadores, não motor interativo validado.
- Produção: publicar build estático no GitHub Pages após confirmar URL/origem e alterar CORS explicitamente; ainda não habilitado. Não mudar repositório main nem banco real nesta etapa.
