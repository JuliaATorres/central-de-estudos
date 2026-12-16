"""Google Drive integration for Central de Estudos."""
from __future__ import annotations

import hashlib
import json
import os
import tempfile
from pathlib import Path
from typing import Any, Optional

from .config import settings


# Constants
SCOPE = "https://www.googleapis.com/auth/drive.file"
FOLDER_MIME = "application/vnd.google-apps.folder"
FIELDS = "id,name,mimeType,size,sha256Checksum,md5Checksum,webViewLink,appProperties"


def token_path() -> Path:
    """Get path to stored OAuth token."""
    return settings.drive_token_dir / "drive_token.json"


def sha256_digest(path: Path) -> str:
    """Calculate SHA-256 hash of file."""
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def qstr(value: str) -> str:
    """Escape string for Drive query."""
    return "'" + value.replace("\\", "\\\\").replace("'", "\\'") + "'"


def authenticate(credentials: Path) -> Any:
    """Authenticate with Google Drive using OAuth Desktop credentials."""
    try:
        from google.auth.exceptions import RefreshError
        from google.auth.transport.requests import Request
        from google.oauth2.credentials import Credentials
        from google_auth_oauthlib.flow import InstalledAppFlow
        from googleapiclient.discovery import build
    except ImportError as exc:
        raise RuntimeError(
            "Dependências ausentes: instale google-api-python-client, "
            "google-auth-httplib2 e google-auth-oauthlib."
        ) from exc

    if not credentials.is_file():
        raise RuntimeError(f"Credencial OAuth Desktop não encontrada: {credentials}")

    try:
        client = json.loads(credentials.read_text(encoding="utf-8-sig"))["installed"]
        client_id = client["client_id"]
    except (KeyError, ValueError) as exc:
        raise RuntimeError(
            "Use o JSON OAuth de aplicativo para computador, não uma chave de API ou cliente Web."
        ) from exc

    token_file = token_path()
    creds = None

    if token_file.is_file():
        try:
            saved = json.loads(token_file.read_text(encoding="utf-8"))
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
        creds = flow.run_local_server(
            host="localhost", port=0, access_type="offline", prompt="consent select_account"
        )

    if not creds.has_scopes([SCOPE]):
        raise RuntimeError("A permissão drive.file não foi concedida.")

    token_file.parent.mkdir(parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(prefix="token-", suffix=".tmp", dir=token_file.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            stream.write(creds.to_json())
        os.replace(name, token_file)
    finally:
        Path(name).unlink(missing_ok=True)

    return build("drive", "v3", credentials=creds, cache_discovery=False)


def search(service: Any, query: str) -> list[dict]:
    """Search Drive files with pagination."""
    matches = []
    page_token = None
    while True:
        response = (
            service.files()
            .list(
                q=query,
                spaces="drive",
                corpora="user",
                fields=f"nextPageToken,incompleteSearch,files({FIELDS})",
                pageSize=100,
                pageToken=page_token,
            )
            .execute(num_retries=2)
        )
        if response.get("incompleteSearch"):
            raise RuntimeError("Busca incompleta no Drive; não será efetuada uma nova criação.")
        matches.extend(response.get("files", []))
        page_token = response.get("nextPageToken")
        if not page_token:
            return matches


def ensure_folder(service: Any, name: str, parent: str = "root") -> str:
    """Get or create folder in Drive."""
    name = name.strip()
    if not name:
        raise ValueError("Nome de pasta vazio.")

    query = (
        f"trashed = false and mimeType = {qstr(FOLDER_MIME)} and "
        f"name = {qstr(name)} and {qstr(parent)} in parents"
    )
    matches = search(service, query)
    if len(matches) > 1:
        raise RuntimeError(
            f"Existem várias pastas acessíveis chamadas {name!r} no mesmo local; "
            "resolva a ambiguidade antes de continuar."
        )
    if matches:
        print(f"Pasta reutilizada: {name}")
        return matches[0]["id"]

    body = {"name": name, "mimeType": FOLDER_MIME, "parents": [parent]}
    folder = service.files().create(body=body, fields="id,name").execute(num_retries=0)
    print(f"Pasta criada: {name}")
    return folder["id"]


def ensure_pdf(service: Any, path: Path, parent: str, sha: str) -> dict:
    """Upload or reuse PDF in Drive with deduplication by hash."""
    # Deduplication by content within the notebook folder
    query = (
        f"trashed = false and mimeType = 'application/pdf' and {qstr(parent)} in parents and "
        f"appProperties has {{ key='sha256' and value={qstr(sha)} }}"
    )
    matches = search(service, query)
    if len(matches) > 1:
        raise RuntimeError(
            "Já existem múltiplos PDFs com o mesmo hash na pasta; "
            "interrompido para evitar nova duplicação."
        )
    if matches:
        result = matches[0]
        if result.get("sha256Checksum") and result["sha256Checksum"] != sha:
            raise RuntimeError(
                "O arquivo anteriormente enviado foi alterado no Drive; confirme manualmente."
            )
        if result.get("size") is not None and int(result["size"]) != path.stat().st_size:
            raise RuntimeError("O tamanho do arquivo existente diverge do PDF local.")
        print("PDF já conhecido; reutilizando arquivo sem novo upload.")
        return result

    from googleapiclient.http import MediaIoBaseUpload

    body = {
        "name": path.name,
        "mimeType": "application/pdf",
        "parents": [parent],
        "appProperties": {"sha256": sha},
    }

    with path.open("rb") as stream:
        media = MediaIoBaseUpload(stream, mimetype="application/pdf", resumable=True, chunksize=1024 * 1024)
        result = service.files().create(body=body, media_body=media, fields=FIELDS).execute(num_retries=0)

    if result.get("sha256Checksum") and result["sha256Checksum"] != sha:
        raise RuntimeError("O checksum retornado pelo Drive não coincide com o original.")
    if result.get("size") is not None and int(result["size"]) != path.stat().st_size:
        raise RuntimeError("O tamanho retornado pelo Drive não coincide com o original.")

    print("PDF enviado ao Drive.")
    return result


def download_verified(service: Any, file_id: str, destination: Path, expected_sha: str) -> Path:
    """Download file from Drive and verify SHA-256."""
    from googleapiclient.http import MediaIoBaseDownload

    destination.parent.mkdir(parents=True, exist_ok=True)

    if destination.exists():
        if destination.is_file() and sha256_digest(destination) == expected_sha:
            pass
        else:
            raise RuntimeError(f"O destino já existe com conteúdo diferente: {destination}")

    fd, name = tempfile.mkstemp(prefix="download-", suffix=".tmp", dir=destination.parent)
    temp = Path(name)
    try:
        with os.fdopen(fd, "wb") as output:
            request = service.files().get_media(fileId=file_id)
            downloader = MediaIoBaseDownload(output, request, chunksize=1024 * 1024)
            done = False
            while not done:
                _, done = downloader.next_chunk(num_retries=2)

        if sha256_digest(temp) != expected_sha:
            raise RuntimeError("FALHA DE INTEGRIDADE: SHA-256 baixado não corresponde ao original.")

        if destination.exists():
            if sha256_digest(destination) != expected_sha:
                raise RuntimeError("O destino foi alterado durante o download; não sobrescrito.")
        else:
            with destination.open("xb") as out, temp.open("rb") as source:
                import shutil

                shutil.copyfileobj(source, out)

        print("Download verificado: SHA-256 idêntico ao PDF original.")
        return destination
    finally:
        temp.unlink(missing_ok=True)


def drive_item(service: Any, file_id: str, extra_fields: str = "") -> dict:
    """Get Drive item with verification."""
    fields = FIELDS
    if extra_fields:
        fields += "," + extra_fields
    row = service.files().get(fileId=file_id, fields=fields).execute(num_retries=2)
    if row.get("id") != file_id or row.get("trashed"):
        raise RuntimeError("Item Drive não confirmado ou na lixeira.")
    return row


def verify_pdf_integrity(
    service: Any, metadata: dict, expected_sha: str, expected_size: int
) -> str:
    """Verify PDF integrity using Drive checksum or download verification."""
    if not metadata.get("id") or metadata.get("mimeType", "application/pdf") != "application/pdf":
        raise RuntimeError("Drive não confirmou um arquivo PDF válido.")
    if metadata.get("trashed"):
        raise RuntimeError("O PDF registrado está na lixeira do Drive.")
    if metadata.get("size") is not None and int(metadata["size"]) != expected_size:
        raise RuntimeError("Tamanho do PDF no Drive diferente do original.")

    remote_hash = metadata.get("sha256Checksum")
    if remote_hash and remote_hash != expected_sha:
        raise RuntimeError("Hash do PDF no Drive diferente do original.")

    if not remote_hash:
        with tempfile.TemporaryDirectory(prefix="central-drive-verificacao-") as folder:
            download_verified(service, metadata["id"], Path(folder) / "verificacao.pdf", expected_sha)
        return "download_sha256"

    return "drive_sha256_checksum"


def rename_drive_item(service: Any, file_id: str, new_name: str, parent_id: str) -> dict:
    """Rename Drive item with conflict check."""
    # Check for conflicts
    query = f"trashed = false and name = {qstr(new_name)} and {qstr(parent_id)} in parents"
    matches = search(service, query)
    if any(m["id"] != file_id for m in matches):
        raise RuntimeError("Já existe item com o novo nome nessa pasta do Drive. Nada foi alterado.")

    # Perform rename
    try:
        service.files().update(fileId=file_id, body={"name": new_name}, fields="id,name").execute(
            num_retries=0
        )
    except Exception:
        pass  # May have been applied before failure; read state instead of resending

    actual = drive_item(service, file_id)
    if actual.get("name") != new_name:
        raise RuntimeError(
            "Renomeação Drive não confirmada. Repita a mesma operação para reconciliar."
        )
    return actual


def move_drive_folder(
    service: Any, folder_id: str, old_parent_id: str, new_parent_id: str
) -> dict:
    """Move Drive folder to new parent."""
    current = drive_item(service, folder_id)
    if current.get("mimeType") != FOLDER_MIME:
        raise RuntimeError("O item não é uma pasta.")

    if current.get("parents") == [new_parent_id]:
        return current

    if current.get("parents") != [old_parent_id]:
        raise RuntimeError("Pasta foi movida fora do plano; não será movida automaticamente.")

    # Check for name conflict in destination
    query = f"trashed = false and name = {qstr(current['name'])} and {qstr(new_parent_id)} in parents"
    matches = search(service, query)
    if matches and matches[0]["id"] != folder_id:
        raise RuntimeError("Pasta homônima detectada no destino; nenhuma pasta será substituída.")

    try:
        service.files().update(
            fileId=folder_id,
            addParents=new_parent_id,
            removeParents=old_parent_id,
            fields="id,parents",
        ).execute(num_retries=0)
    except Exception:
        pass

    actual = drive_item(service, folder_id)
    if actual.get("parents") != [new_parent_id]:
        raise RuntimeError("Movimentação Drive não confirmada. Repita para reconciliar.")
    return actual


def create_drive_folder(service: Any, name: str, parent_id: str) -> str:
    """Create folder in Drive (used for move destination)."""
    body = {"name": name, "mimeType": FOLDER_MIME, "parents": [parent_id]}
    folder = service.files().create(body=body, fields="id,name").execute(num_retries=0)
    return folder["id"]


def find_folder(service: Any, name: str, parent_id: str) -> Optional[str]:
    """Find folder by name in parent."""
    query = (
        f"trashed = false and mimeType = {qstr(FOLDER_MIME)} and "
        f"name = {qstr(name)} and {qstr(parent_id)} in parents"
    )
    matches = search(service, query)
    if len(matches) > 1:
        raise RuntimeError(f"Múltiplas pastas chamadas {name!r} no mesmo local.")
    return matches[0]["id"] if matches else None