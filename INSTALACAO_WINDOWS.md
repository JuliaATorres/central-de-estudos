# Guia de Instalação e Execução - Central de Estudos (Windows)

## 📋 Pré-requisitos

- **Python 3.11+** (recomendado 3.11 ou 3.12)
- **Node.js 18+** (recomendado 20+)
- **Git**
- **Conta Google Cloud** com OAuth Desktop configurado
- **NotebookLM CLI** instalado (`pip install notebooklm-py`)

---

## 🚀 Instalação Rápida

### 1. Clone o repositório

```powershell
git clone <url-do-repositorio>
cd central-de-estudos
```

### 2. Configure o Backend (Python)

```powershell
# Criar ambiente virtual
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# Instalar dependências
pip install -r requirements.txt
pip install -e .
```

### 3. Configure as variáveis de ambiente

Crie um arquivo `.env` na raiz do projeto:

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

### 4. Configure o Google Drive OAuth

1. Acesse [Google Cloud Console](https://console.cloud.google.com/apis/credentials)
2. Crie credenciais OAuth 2.0 → **Aplicativo para computador (Desktop app)**
3. Escopo: `https://www.googleapis.com/auth/drive.file`
4. Baixe o JSON e salve como `credentials.json` na raiz do projeto

### 5. Configure o Frontend

```powershell
cd frontend
npm install
```

### 6. Execute tudo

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

### 7. Primeiro acesso

1. Abra http://localhost:5173
2. Na tela de login, cole o mesmo `CENTRAL_API_TOKEN` do `.env`
3. Clique em "Entrar"

---

## 🔐 Autenticação Google Drive

Na primeira operação que usar o Drive (upload de PDF), o navegador abrirá para autorização:
1. Escolha a conta **exclusiva de estudos**
2. Permita acesso ao Google Drive
3. O token será salvo em `%LOCALAPPDATA%\CentralDeEstudos\drive_token.json`

---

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

---

## 🧪 Testes

```powershell
# Backend
cd C:\Users\paulo\Projetos\central-de-estudos
.\.venv\Scripts\Activate.ps1
python -m pytest tests/ -v

# Frontend
cd frontend
npm run lint
npm run build
```

---

## 📦 Build para Produção

### Frontend (GitHub Pages)
```powershell
cd frontend
npm run build
# Output em frontend/dist/
# Configure GitHub Pages para servir a pasta dist/
```

### Backend (Docker)
```dockerfile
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

---

## 🐛 Troubleshooting

### "CLI não encontrada"
```powershell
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
del %LOCALAPPDATA%\CentralDeEstudos\central.db
# Reinicie o backend - migra automaticamente do catalogo.json se existir
```

---

## 📝 Licença

MIT License - Livre para uso educacional e pessoal.

---

## 🤝 Contribuição

1. Fork o projeto
2. Crie branch: `git checkout -b feature/nova-funcionalidade`
3. Commit: `git commit -m 'feat: adiciona nova funcionalidade'`
4. Push: `git push origin feature/nova-funcionalidade`
5. Abra Pull Request

---

**Desenvolvido com ❤️ para a Julia** 🎓