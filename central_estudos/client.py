"""NotebookLM CLI client wrapper."""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path
from typing import Any, Optional
from uuid import UUID

from .config import settings
from .schemas import UUID as UUID_PATTERN


UUID_REGEX = r"[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}"


class CLIError(RuntimeError):
    """Error from CLI execution."""

    def __init__(self, message: str, payload: Optional[dict] = None, exit_code: int = 1):
        super().__init__(message)
        self.payload = payload or {}
        self.exit_code = exit_code


def _find_cli() -> Path:
    """Find the notebooklm CLI executable."""
    cli = Path(sys.executable).parent / ("notebooklm.exe" if sys.platform == "win32" else "notebooklm")
    if not cli.is_file():
        raise RuntimeError(
            "CLI notebooklm não encontrada. Use o Python do ambiente virtual (.venv)."
        )
    return cli


def run_cli(
    *args: str,
    timeout: int = 720,
    machine: bool = False,
    capture_json: bool = False,
) -> Any:
    """Run notebooklm CLI command.

    Args:
        args: Command arguments
        timeout: Timeout in seconds
        machine: Expect JSON output
        capture_json: Try to parse JSON from stdout even if not --json flag

    Returns:
        Parsed JSON if machine/capture_json, else stdout string
    """
    cli = _find_cli()
    env = {
        **os.environ,
        "PYTHONIOENCODING": "utf-8",
        "PYTHONUTF8": "1",
        "NO_COLOR": "1",
    }

    cmd = [str(cli), *map(str, args)]
    result = subprocess.run(
        cmd,
        capture_output=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
        env=env,
    )

    payload = None
    if machine or result.returncode or capture_json:
        try:
            payload = json.loads(result.stdout)
        except json.JSONDecodeError:
            # Try to extract JSON from last lines
            lines = result.stdout.splitlines()
            for i in reversed(range(len(lines))):
                if lines[i].lstrip().startswith(("{", "[")):
                    try:
                        payload = json.loads("\n".join(lines[i:]))
                        break
                    except json.JSONDecodeError:
                        continue

    if result.returncode or (isinstance(payload, dict) and payload.get("error")):
        code = payload.get("code", "CLI_ERROR") if isinstance(payload, dict) else "CLI_ERROR"
        raise CLIError(
            f"Falha em {args[0]}: {code} (exit {result.returncode}).",
            payload if isinstance(payload, dict) else None,
            result.returncode,
        )

    if machine:
        if not isinstance(payload, dict):
            raise RuntimeError(f"Resposta JSON inesperada em {args[0]}.")
        return payload

    if capture_json and payload is not None:
        return payload

    return result.stdout


def api(*args: str, timeout: int = 720) -> dict:
    """Run CLI with --json flag and return parsed dict."""
    return run_cli(*args, "--json", machine=True, timeout=timeout)


def unique(items: list[dict], field: str, value: Any) -> Optional[dict]:
    """Find unique item by field value."""
    matches = [item for item in items if item.get(field) == value]
    if len(matches) > 1:
        raise RuntimeError(f"Mais de um item corresponde a {value!r}. Use o ID explícito.")
    return matches[0] if matches else None


def validate_uuid(value: str) -> UUID:
    """Validate and parse UUID string."""
    if not re.fullmatch(UUID_REGEX, value):
        raise ValueError(f"UUID inválido: {value}")
    return UUID(value)


# Collection operations
def list_collections() -> list[dict]:
    """List all collections."""
    return api("collection", "list")["collections"]


def get_collection(cid: UUID | str) -> Optional[dict]:
    """Get collection by ID."""
    collections = list_collections()
    return unique(collections, "id", str(cid))


def ensure_collection(name: str, cid: Optional[UUID | str] = None) -> dict:
    """Ensure collection exists, create if needed."""
    before = list_collections()
    if cid:
        row = unique(before, "id", str(cid))
        if not row:
            raise RuntimeError("ID de coleção não encontrado.")
        if name and row["name"] != name:
            raise RuntimeError("Nome e ID da coleção não correspondem.")
        return row

    existing = unique(before, "name", name)
    if existing:
        return existing

    candidate_ids = set()
    uncertain = False
    try:
        created = api("collection", "create", name)
        c = created.get("collection", created)
        if c.get("id"):
            candidate_ids.add(c["id"])
    except CLIError as exc:
        if exc.payload.get("code") != "UNCONFIRMED_WRITE":
            raise
        uncertain = True
        candidate_ids = {
            x["id"]
            for x in exc.payload.get("reconciliation", {}).get("candidates", [])
            if x.get("id")
        }

    previous = {r["id"] for r in before}
    for attempt in range(5):
        rows = [
            r for r in list_collections() if r["name"] == name and r["id"] not in previous
        ]
        if len(rows) > 1:
            raise RuntimeError(
                "Criação ambígua: múltiplas coleções novas. Não será repetida."
            )
        if len(rows) == 1 and (not candidate_ids or rows[0]["id"] in candidate_ids):
            if uncertain:
                print(
                    "Criação reconciliada pela listagem; nenhuma nova tentativa de escrita.",
                    flush=True,
                )
            return rows[0]
        if attempt < 4:
            import time

            time.sleep(2)
    raise RuntimeError(
        "Criação da coleção não confirmada. Inspecione collection list antes de repetir."
    )


# Notebook operations
def list_notebooks(cid: UUID | str) -> list[dict]:
    """List notebooks in a collection."""
    return api("collection", "notebooks", str(cid))["notebooks"]


def get_notebook(cid: UUID | str, nid: UUID | str) -> Optional[dict]:
    """Get notebook by ID in collection."""
    notebooks = list_notebooks(cid)
    return unique(notebooks, "id", str(nid))


def ensure_notebook(
    cid: UUID | str, title: str, nid: Optional[UUID | str] = None
) -> dict:
    """Ensure notebook exists in collection."""
    if nid:
        if not re.fullmatch(UUID_REGEX, str(nid)):
            raise ValueError("Informe o UUID completo do notebook.")
        all_notebooks = api("list")["notebooks"]
        row = unique(all_notebooks, "id", str(nid))
        if not row:
            raise RuntimeError("Notebook não encontrado na conta.")
        if title and row["title"] != title:
            raise RuntimeError("Título e ID do notebook não correspondem.")
    else:
        row = unique(list_notebooks(cid), "title", title)
        if not row:
            all_notebooks = api("list")["notebooks"]
            if any(r.get("title") == title for r in all_notebooks):
                raise RuntimeError(
                    "Já existe notebook com esse título fora da coleção. Use --notebook-id para associá-lo."
                )
            try:
                raw = run_cli("create", title)
            except CLIError as exc:
                raise RuntimeError(
                    "Criação do notebook falhou ou não foi confirmada. Consulte list antes de repetir."
                ) from exc
            match = re.search(r"Created notebook:\s*(" + UUID_REGEX + ")", raw)
            if not match:
                raise RuntimeError(
                    "ID do notebook não confirmado. Consulte list antes de repetir."
                )
            row = {"id": match.group(1), "title": title}

    ensure_membership(cid, row["id"])
    return row


def ensure_membership(cid: UUID | str, nid: UUID | str) -> None:
    """Ensure notebook is member of collection."""
    if unique(list_notebooks(cid), "id", str(nid)):
        return
    try:
        api("collection", "add", str(cid), str(nid))
    except CLIError as exc:
        if exc.payload.get("code") != "UNCONFIRMED_WRITE":
            raise
    if not unique(list_notebooks(cid), "id", str(nid)):
        raise RuntimeError(
            "Associação não confirmada. Inspecione a coleção antes de repetir."
        )


# Source operations
def list_sources(nid: UUID | str) -> list[dict]:
    """List sources in a notebook."""
    return api("source", "list", "--notebook", str(nid))["sources"]


def refresh_sources(notebook_data: dict) -> list[dict]:
    """Refresh and sync sources from NotebookLM."""
    rows = api("source", "list", "--notebook", notebook_data["id"])["sources"]
    for s in notebook_data.get("sources", []):
        s["available"] = False
    for s in rows:
        row = unique(notebook_data.setdefault("sources", []), "id", s["id"])
        if row is None:
            row = {"id": s["id"], "sha256": None}
            notebook_data["sources"].append(row)
        row.update(
            title=s.get("title") or s.get("name"),
            status=s.get("status", "unknown"),
            available=True,
        )
    return rows


def wait_source(sid: str, nid: UUID | str, timeout: int = 300, interval: int = 5) -> dict:
    """Wait for source to be ready."""
    return api(
        "source",
        "wait",
        sid,
        "--notebook",
        str(nid),
        "--timeout",
        str(timeout),
        "--interval",
        str(interval),
        timeout=timeout + 60,
    )


# Generation operations
def generate_content(
    kind: str,
    nid: UUID | str,
    source_ids: list[str],
    options: list[str],
    language: str = "pt_BR",
    no_wait: bool = True,
) -> dict:
    """Start content generation."""
    common = ["--notebook", str(nid), "--language", language]
    if no_wait:
        common.append("--no-wait")
    for sid in source_ids:
        common += ["--source", sid]
    return api("generate", kind, *options, *common)


def wait_artifact(
    aid: str, nid: UUID | str, timeout: int = 600
) -> dict:
    """Wait for artifact generation to complete."""
    return api(
        "artifact", "wait", aid, "--notebook", str(nid), "--timeout", str(timeout)
    )


def download_artifact(
    kind: str,
    target: Path,
    nid: UUID | str,
    aid: str,
    download_options: list[str],
) -> None:
    """Download generated artifact."""
    run_cli(
        "download",
        kind,
        str(target),
        "--notebook",
        str(nid),
        "--artifact",
        aid,
        *download_options,
    )


def list_artifacts(nid: UUID | str) -> list[dict]:
    """List artifacts in a notebook."""
    response = api("artifact", "list", "--notebook", str(nid))
    rows = response.get("artifacts")
    if not isinstance(rows, list) or not all(isinstance(r, dict) for r in rows):
        raise RuntimeError(
            "Formato da listagem de artefatos não reconhecido."
        )
    result = []
    for row in rows:
        aid = row.get("id") or row.get("artifact_id")
        title = row.get("title") or row.get("name")
        if not aid or not isinstance(title, str):
            raise RuntimeError("Listagem de artefatos incompleta.")
        result.append({"id": aid, "title": title})
    return result


# Rename operations
def rename_collection(cid: UUID | str, new_name: str) -> None:
    """Rename collection."""
    api("collection", "rename", str(cid), new_name)


def rename_notebook(nid: UUID | str, new_name: str) -> None:
    """Rename notebook."""
    api("rename", new_name, "--notebook", str(nid))


def rename_source(sid: str, nid: UUID | str, new_name: str) -> None:
    """Rename source."""
    api("source", "rename", sid, new_name, "--notebook", str(nid))


def rename_artifact(aid: str, nid: UUID | str, new_name: str) -> None:
    """Rename artifact."""
    api("artifact", "rename", aid, new_name, "--notebook", str(nid))


# Move operations
def move_notebook(nid: UUID | str, dest_cid: UUID | str) -> None:
    """Add notebook to destination collection (move is add + remove)."""
    api("collection", "add", str(dest_cid), str(nid))


def remove_notebook_from_collection(cid: UUID | str, nid: UUID | str) -> None:
    """Remove notebook from collection."""
    api("collection", "remove", str(cid), str(nid))


# Archive/Restore
def archive_collection(cid: UUID | str) -> None:
    """Archive collection."""
    api("collection", "archive", str(cid))


def restore_collection(cid: UUID | str) -> None:
    """Restore collection."""
    api("collection", "restore", str(cid))


def archive_notebook(nid: UUID | str) -> None:
    """Archive notebook."""
    api("archive", "--notebook", str(nid))


def restore_notebook(nid: UUID | str) -> None:
    """Restore notebook."""
    api("restore", "--notebook", str(nid))


# Delete operations
def delete_preview(kind: str, cid: UUID | str, nid: Optional[UUID | str], item_id: Optional[str]) -> dict:
    """Get delete preview."""
    args = ["excluir", "--tipo", kind, "--collection-id", str(cid)]
    if nid:
        args += ["--notebook-id", str(nid)]
    if item_id:
        args += ["--item-id", item_id]
    return api(*args)


def delete_confirm(
    kind: str,
    cid: UUID | str,
    nid: Optional[UUID | str],
    item_id: Optional[str],
    confirmation_code: str,
) -> dict:
    """Confirm deletion."""
    args = ["excluir", "--tipo", kind, "--collection-id", str(cid), "--confirmar", confirmation_code]
    if nid:
        args += ["--notebook-id", str(nid)]
    if item_id:
        args += ["--item-id", item_id]
    return api(*args)


# Validation
def validate_quiz(path: Path) -> int:
    """Validate quiz JSON file."""
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    questions = data["questions"]
    if not isinstance(questions, list) or not questions:
        raise ValueError("Quiz sem questões.")
    for q in questions:
        if q["type"] != "multiple_choice" or not q["question"].strip():
            raise ValueError("Questão inválida ou tipo não suportado.")
        opts = q["answerOptions"]
        if len(opts) < 2 or any(
            type(o["isCorrect"]) is not bool or not o["text"].strip() or not o["rationale"].strip()
            for o in opts
        ):
            raise ValueError("Alternativas incompletas.")
        if sum(o["isCorrect"] for o in opts) != 1:
            raise ValueError("Gabarito inválido.")
    return len(questions)


def validate_cards(path: Path) -> int:
    """Validate flashcards JSON file."""
    cards = json.loads(path.read_text(encoding="utf-8-sig"))["cards"]
    if not isinstance(cards, list) or not cards:
        raise ValueError("Baralho vazio.")
    for card in cards:
        for side in ("front", "back"):
            blocks = card[side]["flashcardContentBlock"]
            if not blocks or not all(
                b["type"] == "text" and isinstance(b["content"], str) and b["content"].strip()
                for b in blocks
            ):
                raise ValueError("Flashcard vazio ou com bloco não textual.")
    return len(cards)


import os  # noqa: E402