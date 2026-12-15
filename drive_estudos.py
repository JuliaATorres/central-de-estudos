"""Teste local da integração Drive da Central de Estudos (Python 3.11+).

Não altera o catálogo do NotebookLM e não torna arquivos públicos.
O Drive recebe somente o PDF escolhido. Tokens ficam fora do repositório.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import tempfile
from pathlib import Path

SCOPE = "https://www.googleapis.com/auth/drive.file"
FOLDER_MIME = "application/vnd.google-apps.folder"
FIELDS = "id,name,mimeType,size,sha256Checksum,md5Checksum,webViewLink,appProperties"
BASE = Path(__file__).resolve().parent


def token_path() -> Path:
    base = os.environ.get("LOCALAPPDATA") or os.environ.get("XDG_CONFIG_HOME")
    return (Path(base) if base else Path.home() / ".config") / "CentralDeEstudos" / "drive_token.json"


def digest(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def authenticate(credentials: Path):
    try:
        from google.auth.exceptions import RefreshError
        from google.auth.transport.requests import Request
        from google.oauth2.credentials import Credentials
        from google_auth_oauthlib.flow import InstalledAppFlow
        from googleapiclient.discovery import build
    except ImportError as exc:
        raise RuntimeError("Dependências ausentes: instale google-api-python-client, google-auth-httplib2 e google-auth-oauthlib.") from exc
    if not credentials.is_file():
        raise RuntimeError(f"Credencial OAuth Desktop não encontrada: {credentials}")
    try:
        client = json.loads(credentials.read_text(encoding="utf-8-sig"))["installed"]
        client_id = client["client_id"]
    except (KeyError, ValueError) as exc:
        raise RuntimeError("Use o JSON OAuth de aplicativo para computador, não uma chave de API ou cliente Web.") from exc
    token = token_path()
    creds = None
    if token.is_file():
        try:
            saved = json.loads(token.read_text(encoding="utf-8"))
            if saved.get("client_id") == client_id and SCOPE in (saved.get("scopes") or []):
                creds = Credentials.from_authorized_user_info(saved, [SCOPE])
        except (ValueError, KeyError):
            creds = None
    if creds and creds.expired and creds.refresh_token:
        try:
            creds.refresh(Request())
        except RefreshError:
            print("Autorização expirada ou revogada. Será necessário entrar novamente.")
            creds = None
    if not creds or not creds.valid:
        print("Autorize a conta EXCLUSIVA DE ESTUDOS na página que abrirá no navegador.")
        flow = InstalledAppFlow.from_client_secrets_file(str(credentials), [SCOPE])
        creds = flow.run_local_server(host="localhost", port=0, access_type="offline", prompt="consent select_account")
    if not creds.has_scopes([SCOPE]):
        raise RuntimeError("A permissão drive.file não foi concedida.")
    token.parent.mkdir(parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(prefix="token-", suffix=".tmp", dir=token.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            stream.write(creds.to_json())
        os.replace(name, token)
    finally:
        Path(name).unlink(missing_ok=True)
    return build("drive", "v3", credentials=creds, cache_discovery=False)


def qstr(value: str) -> str:
    return "'" + value.replace("\\", "\\\\").replace("'", "\\'") + "'"


def search(service, query: str) -> list[dict]:
    matches = []
    page = None
    while True:
        response = service.files().list(
            q=query, spaces="drive", corpora="user",
            fields=f"nextPageToken,incompleteSearch,files({FIELDS})", pageSize=100,
            pageToken=page,
        ).execute(num_retries=2)
        if response.get("incompleteSearch"):
            raise RuntimeError("Busca incompleta no Drive; não será efetuada uma nova criação.")
        matches.extend(response.get("files", []))
        page = response.get("nextPageToken")
        if not page:
            return matches


def ensure_folder(service, name: str, parent: str = "root") -> str:
    name = name.strip()
    if not name:
        raise ValueError("Nome de pasta vazio.")
    query = (f"trashed = false and mimeType = {qstr(FOLDER_MIME)} and "
             f"name = {qstr(name)} and {qstr(parent)} in parents")
    matches = search(service, query)
    if len(matches) > 1:
        raise RuntimeError(f"Existem várias pastas acessíveis chamadas {name!r} no mesmo local; resolva a ambiguidade antes de continuar.")
    if matches:
        print(f"Pasta reutilizada: {name}")
        return matches[0]["id"]
    body = {"name": name, "mimeType": FOLDER_MIME, "parents": [parent]}
    folder = service.files().create(body=body, fields="id,name").execute(num_retries=0)
    print(f"Pasta criada: {name}")
    return folder["id"]


def ensure_pdf(service, path: Path, parent: str, sha: str) -> dict:
    # Deduplicação por conteúdo dentro da aula, não pelo nome.
    query = (f"trashed = false and mimeType = 'application/pdf' and {qstr(parent)} in parents and "
             f"appProperties has {{ key='sha256' and value={qstr(sha)} }}")
    matches = search(service, query)
    if len(matches) > 1:
        raise RuntimeError("Já existem múltiplos PDFs com o mesmo hash na pasta; interrompido para evitar nova duplicação.")
    if matches:
        result = matches[0]
        if result.get("sha256Checksum") and result["sha256Checksum"] != sha:
            raise RuntimeError("O arquivo anteriormente enviado foi alterado no Drive; confirme manualmente.")
        if result.get("size") is not None and int(result["size"]) != path.stat().st_size:
            raise RuntimeError("O tamanho do arquivo existente diverge do PDF local.")
        print("PDF já conhecido; reutilizando arquivo sem novo upload.")
        return result
    from googleapiclient.http import MediaIoBaseUpload
    body = {"name": path.name, "mimeType": "application/pdf", "parents": [parent],
            "appProperties": {"sha256": sha}}
    # Mantemos controle explícito do descritor: no Windows o PDF temporário não pode
    # ser removido até o último handle fechar, mesmo quando o envio já terminou.
    with path.open("rb") as stream:
        media = MediaIoBaseUpload(stream, mimetype="application/pdf", resumable=True, chunksize=1024*1024)
        # Em falha ambígua não repetimos automaticamente o create; uma nova execução busca pelo hash.
        result = service.files().create(body=body, media_body=media, fields=FIELDS).execute(num_retries=0)
    if result.get("sha256Checksum") and result["sha256Checksum"] != sha:
        raise RuntimeError("O checksum retornado pelo Drive não coincide com o original.")
    if result.get("size") is not None and int(result["size"]) != path.stat().st_size:
        raise RuntimeError("O tamanho retornado pelo Drive não coincide com o original.")
    print("PDF enviado ao Drive.")
    return result


def download_verified(service, file_id: str, destination: Path, expected_sha: str) -> Path:
    from googleapiclient.http import MediaIoBaseDownload
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.exists():
        if destination.is_file() and digest(destination) == expected_sha:
            # Ainda recuperamos os bytes do Drive em toda execução, sem sobrescrever o arquivo anterior.
            pass
        else:
            raise RuntimeError(f"O destino já existe com conteúdo diferente: {destination}")
    fd, name = tempfile.mkstemp(prefix="download-", suffix=".tmp", dir=destination.parent)
    temp = Path(name)
    try:
        with os.fdopen(fd, "wb") as output:
            request = service.files().get_media(fileId=file_id)
            downloader = MediaIoBaseDownload(output, request, chunksize=1024*1024)
            done = False
            while not done:
                _, done = downloader.next_chunk(num_retries=2)
        if digest(temp) != expected_sha:
            raise RuntimeError("FALHA DE INTEGRIDADE: SHA-256 baixado não corresponde ao original.")
        if destination.exists():
            if digest(destination) != expected_sha:
                raise RuntimeError("O destino foi alterado durante o download; não sobrescrito.")
        else:
            # Publica o conteúdo sem sobrescrever um arquivo que apareça durante o download.
            with destination.open("xb") as out, temp.open("rb") as source:
                import shutil
                shutil.copyfileobj(source, out)
        print("Download verificado: SHA-256 idêntico ao PDF original.")
        return destination
    finally:
        temp.unlink(missing_ok=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="Teste privado do Google Drive: upload e recuperação de PDF.")
    parser.add_argument("pdf", type=Path, help="Caminho do PDF local")
    parser.add_argument("--disciplina", required=True)
    parser.add_argument("--aula", required=True)
    parser.add_argument("--credentials", type=Path, default=BASE / "credentials.json")
    parser.add_argument("--saida", type=Path, default=BASE / "downloads_drive", help="Pasta de saída do PDF verificado")
    args = parser.parse_args()
    try:
        path = args.pdf.resolve(strict=True)
        if not path.is_file() or path.suffix.lower() != ".pdf":
            raise ValueError("Informe um arquivo PDF válido.")
        with path.open("rb") as f:
            if b"%PDF-" not in f.read(1024):
                raise ValueError("O arquivo não contém o cabeçalho PDF esperado.")
        if not args.disciplina.strip() or not args.aula.strip():
            raise ValueError("Disciplina e aula não podem ser vazias.")
        sha = digest(path)
        service = authenticate(args.credentials)
        root = ensure_folder(service, "Central de Estudos")
        disciplina = ensure_folder(service, args.disciplina, root)
        aula = ensure_folder(service, args.aula, disciplina)
        file = ensure_pdf(service, path, aula, sha)
        dest = args.saida.resolve() / (sha[:12] + "-" + path.name)
        if dest == path:
            raise ValueError("O destino de teste não pode ser o próprio arquivo original.")
        download_verified(service, file["id"], dest, sha)
        print(json.dumps({"status": "sucesso", "drive_file_id": file["id"], "drive_folder_id": aula,
                          "sha256": sha, "bytes": path.stat().st_size, "download": str(dest),
                          "link": file.get("webViewLink")}, ensure_ascii=False, indent=2))
        return 0
    except Exception as exc:
        # Não exibir payloads OAuth, tokens, ou URLs de erros que possam conter segredos.
        if type(exc).__name__ == "HttpError":
            status = getattr(getattr(exc, "resp", None), "status", "desconhecido")
            print(f"Erro na API Drive (HTTP {status}). Verifique permissões e a pasta antes de repetir qualquer escrita.", file=sys.stderr)
        elif isinstance(exc, (RuntimeError, ValueError, OSError)):
            print(f"Erro: {exc}", file=sys.stderr)
        else:
            print(f"Falha ({type(exc).__name__}). Verifique a autorização e a conexão; não houve nova tentativa automática de criação.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
