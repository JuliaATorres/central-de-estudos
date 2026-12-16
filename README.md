# Central de Estudos

Sistema completo de gerenciamento de estudos com integração ao **NotebookLM** e **Google Drive**. Desenvolvido para a estudante Julia.

## 🎯 Funcionalidades

- **Dashboard** - Visão geral com retomada de estudos, estatísticas e ações rápidas
- **Disciplinas** - CRUD completo com arquivamento, restauração e exclusão segura
- **Biblioteca** - Visualização de todos os materiais gerados (quizzes, flashcards, resumos)
- **Upload de PDFs** - Envio para NotebookLM + backup automático no Google Drive
- **Geração de Materiais** - Quizzes, flashcards e resumos didáticos
- **Operações** - Acompanhamento de jobs, filas e operações administrativas
- **Configurações** - Token de API, status do backend, armazenamento e zona de perigo

## 🏗️ Arquitetura

```
central-de-estudos/
├── central_estudos/          # Backend Python (FastAPI)
│   ├── __init__.py
│   ├── config.py             # Configurações (pydantic-settings)
│   ├── schemas.py            # Modelos Pydantic (compartilhados)
│   ├── database.py           # SQLAlchemy + SQLite/PostgreSQL
│   ├── client.py             # Wrapper NotebookLM CLI
│   ├── drive.py              # Integração Google Drive
│   ├── engine.py             # Lógica de negócio principal
│   ├── api.py                # FastAPI routes
│   └── main.py               # Entry point
├── frontend/                 # Frontend React + TypeScript + Vite
│   ├── src/
│   │   ├── components/       # Componentes UI reutilizáveis
│   │   ├── pages/            # Páginas da aplicação
│   │   ├── hooks/            # Custom hooks
│   │   ├── utils/            # Utilitários (api, helpers)
│   │   ├── store/            # Estado global (Zustand)
│   │   └── types/            # Tipos TypeScript
│   └── ...
├── gerador_estudos_v05c.py   # Motor original (preservado)
├── drive_estudos.py          # Drive original (preservado)
├── backend_estudos_v01.py    # API original (preservado)
├── pyproject.toml            # Configuração do projeto Python
└── requirements.txt          # Dependências Python
```

## 🚀 Instalação Rápida (Windows)

### Pré-requisitos
- Python 3.11+
- Node.js 18+
- Git
- Conta Google Cloud com OAuth Desktop configurado
- NotebookLM CLI instalado (`pip install notebooklm-py`)

### 1. Clone e configure o backend

```powershell
cd C:\Users\paulo\Projetos\central-de-estudos

# Criar ambiente virtual
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# Instalar dependências
pip install -r requirements.txt
pip install -e .  # Instala o pacote central_estudos
```

### 2. Configure as variáveis de ambiente

Crie um arquivo `.env` na raiz:

```env
# API Security (gere um token seguro: python -c "import secrets; print(secrets.token_urlsafe(32))")
CENTRAL_API_TOKEN=seu-token-super-secreto-com-pelo-menos-32-caracteres

# Environment
ENVIRONMENT=development
DEBUG=True

# Google Drive OAuth (coloque credentials.json na raiz)
# Baixe em: https://console.cloud.google.com/apis/credentials
# Tipo: Aplicativo para computador (Desktop app)
# Escopo: https://www.googleapis.com/auth/drive.file
```

Coloque o arquivo `credentials.json` (OAuth Desktop) na raiz do projeto.

### 3. Configure o frontend

```powershell
cd frontend
npm install
```

### 4. Execute tudo

**Terminal 1 - Backend:**
```powershell
cd C:\Users\paulo\Projetos\central-de-estudos
.\.venv\Scripts\Activate.ps1
python -m central_estudos.main
```
API rodando em: http://127.0.0.1:8000
Docs: http://127.0.0.1:8000/docs

**Terminal 2 - Frontend:**
```powershell
cd C:\Users\paulo\Projetos\central-de-estudos\frontend
npm run dev
```
Frontend rodando em: http://localhost:5173

### 5. Primeiro acesso

1. Abra http://localhost:5173
2. Na tela de login, cole o mesmo `CENTRAL_API_TOKEN` do `.env`
3. Clique em "Entrar"

## 🔐 Autenticação Google Drive

Na primeira operação que usar o Drive (upload de PDF), o navegador abrirá para autorização:
1. Escolha a conta **exclusiva de estudos**
2. Permita acesso ao Google Drive
3. O token será salvo em `%LOCALAPPDATA%\CentralDeEstudos\drive_token.json`

## 📁 Estrutura de Dados

### Catálogo (SQLite)
- `collections` - Disciplinas
- `notebooks` - Aulas/Notebooks
- `sources` - Fontes do NotebookLM
- `generations` - Gerações de materiais
- `documents` - PDFs locais com metadados Drive
- `admin_operations` - Journal de operações admin
- `jobs` - Fila de operações assíncronas

### Google Drive
```
Central de Estudos/
├── Disciplina 1/
│   ├── Aula 1/
│   │   └── arquivo.pdf
│   └── Aula 2/
└── Disciplina 2/
```

### Materiais Locais
```
materiais/
├── {collection_id}/
│   └── {notebook_id}/
│       └── {generation_id}/
│           ├── manifest.json
│           ├── quiz.json
│           ├── flashcards.json
│           └── resumo.md
```

## 🧪 Testes

```powershell
# Backend
cd C:\Users\paulo\Projetos\central-de-estudos
.\.venv\Scripts\Activate.ps1
pytest tests/ -v

# Frontend
cd frontend
npm run lint
npm run build
```

## 📦 Build para Produção

### Frontend (GitHub Pages)
```powershell
cd frontend
npm run build
# Output em frontend/dist/
# Configure GitHub Pages para servir a pasta dist/
# Ou use: npx serve -s dist
```

### Backend (Windows Service / Docker)
```dockerfile
# Dockerfile exemplo
FROM python:3.11-slim
WORKDIR /app
COPY pyproject.toml requirements.txt ./
RUN pip install -r requirements.txt
COPY . .
RUN pip install -e .
EXPOSE 8000
CMD ["python", "-m", "central_estudos.main"]
```

Para Neon (PostgreSQL), altere no `.env`:
```env
DATABASE_URL=postgresql://user:pass@ep-xxx.us-east-1.aws.neon.tech/centraldb?sslmode=require
```

## 🔧 Scripts Úteis

```powershell
# Backend
python -m central_estudos.main          # Inicia API
python -m pytest tests/ -v              # Testes
ruff check central_estudos/             # Lint
black central_estudos/                  # Format

# Frontend
npm run dev                             # Dev server
npm run build                           # Build produção
npm run preview                         # Preview build
npm run lint                            # ESLint
npm run format                          # Prettier
```

## 🐛 Troubleshooting

### "CLI não encontrada"
```powershell
# Instale o notebooklm-py no mesmo ambiente
pip install notebooklm-py
# Verifique se notebooklm.exe está no PATH do .venv
```

### "Token inválido"
- Verifique se `CENTRAL_API_TOKEN` no `.env` bate com o digitado no login
- Mínimo 32 caracteres

### "Erro no Google Drive"
- Confirme `credentials.json` é OAuth **Desktop app**
- Delete `%LOCALAPPDATA%\CentralDeEstudos\drive_token.json` e reautorize
- Verifique se a API Drive está ativada no Google Cloud Console

### "Banco de dados corrompido"
```powershell
# Delete e recrie (dados locais apenas)
del %LOCALAPPDATA%\CentralDeEstudos\central.db
# Reinicie o backend - migra automaticamente do catalogo.json se existir
```

## 📝 Licença

MIT License - Livre para uso educacional e pessoal.

## 🤝 Contribuição

1. Fork o projeto
2. Crie branch: `git checkout -b feature/nova-funcionalidade`
3. Commit: `git commit -m 'feat: adiciona nova funcionalidade'`
4. Push: `git push origin feature/nova-funcionalidade`
5. Abra Pull Request

---

**Desenvolvido com ❤️ para a Julia** 🎓