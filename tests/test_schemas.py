"""Tests for Pydantic schemas."""
import pytest
from uuid import uuid4
from central_estudos.schemas import (
    Collection,
    Notebook,
    Source,
    Generation,
    GenerationOutput,
    Document,
    AdminOperation,
    Job,
    JobStatus,
    GenerationKind,
    ItemKind,
    NameRequest,
    RenameRequest,
    MoveRequest,
    DeleteConfirmRequest,
    GenerationRequest,
)


def test_collection_schema():
    """Test Collection model validation."""
    collection = Collection(
        id=uuid4(),
        name="Biologia",
        archived=False,
        deleted=False,
        notebooks=[],
    )
    assert collection.name == "Biologia"
    assert collection.archived is False

    # Test name validation
    with pytest.raises(ValueError):
        Collection(id=uuid4(), name="")  # Empty name

    with pytest.raises(ValueError):
        Collection(id=uuid4(), name="a" * 181)  # Too long


def test_notebook_schema():
    """Test Notebook model validation."""
    notebook = Notebook(
        id=uuid4(),
        title="Aula 1: Células",
        archived=False,
        deleted=False,
        sources=[],
        generations=[],
        documents={},
        artifact_titles={},
        artifact_states={},
        pending_uploads={},
    )
    assert notebook.title == "Aula 1: Células"


def test_source_schema():
    """Test Source model validation."""
    source = Source(
        id="src-123",
        title="Capítulo 1.pdf",
        status="ready",
        available=True,
        sha256="abc123",
    )
    assert source.status == "ready"
    assert source.available is True


def test_generation_schema():
    """Test Generation model validation."""
    output = GenerationOutput(
        kind=GenerationKind.QUIZ,
        file="quiz.json",
        artifact_id="art-123",
        questions=10,
    )
    generation = Generation(
        id=uuid4(),
        collection_id=uuid4(),
        collection_name="Biologia",
        notebook_id=uuid4(),
        notebook_title="Aula 1",
        source_ids=["src-1"],
        requested=[GenerationKind.QUIZ],
        outputs={GenerationKind.QUIZ: output},
        tasks={},
        manifest="manifest.json",
    )
    assert generation.requested == [GenerationKind.QUIZ]
    assert generation.outputs[GenerationKind.QUIZ].questions == 10


def test_document_schema():
    """Test Document model validation."""
    doc = Document(
        sha256="abc123def456",
        filename="aula.pdf",
        bytes=1024000,
        status="complete",
        drive={"id": "drive-123", "folder_id": "folder-123"},
    )
    assert doc.status == "complete"
    assert doc.drive is not None


def test_admin_operation_schema():
    """Test AdminOperation model validation."""
    op = AdminOperation(
        id=uuid4(),
        kind="rename_disciplina",
        collection_id=uuid4(),
        old_title="Biologia",
        new_title="Biologia Celular",
        nlm_status="pending",
        status="pending",
    )
    assert op.kind == "rename_disciplina"
    assert op.old_title == "Biologia"


def test_job_schema():
    """Test Job model validation."""
    job = Job(
        id=uuid4(),
        operation="upload",
        status=JobStatus.QUEUED,
    )
    assert job.status == JobStatus.QUEUED


def test_name_request():
    """Test NameRequest validation."""
    req = NameRequest(name="Nova Disciplina")
    assert req.name == "Nova Disciplina"

    with pytest.raises(ValueError):
        NameRequest(name="")  # Empty

    with pytest.raises(ValueError):
        NameRequest(name="a" * 181)  # Too long


def test_rename_request():
    """Test RenameRequest validation."""
    # Valid disciplina rename
    req = RenameRequest(
        tipo=ItemKind.DISCIPLINA,
        collection_id=uuid4(),
        novo_nome="Novo Nome",
    )
    assert req.tipo == ItemKind.DISCIPLINA
    assert req.notebook_id is None

    # Valid notebook rename
    req = RenameRequest(
        tipo=ItemKind.NOTEBOOK,
        collection_id=uuid4(),
        notebook_id=uuid4(),
        novo_nome="Nova Aula",
    )
    assert req.notebook_id is not None

    # Invalid: disciplina with notebook_id
    with pytest.raises(ValueError):
        RenameRequest(
            tipo=ItemKind.DISCIPLINA,
            collection_id=uuid4(),
            notebook_id=uuid4(),
            novo_nome="Teste",
        )

    # Invalid: pdf without item_id
    with pytest.raises(ValueError):
        RenameRequest(
            tipo=ItemKind.PDF,
            collection_id=uuid4(),
            notebook_id=uuid4(),
            novo_nome="Teste",
        )


def test_move_request():
    """Test MoveRequest validation."""
    req = MoveRequest(
        collection_id=uuid4(),
        destino_collection_id=uuid4(),
        notebook_id=uuid4(),
    )
    assert req.collection_id != req.destino_collection_id

    # Same origin and destination should fail
    same_id = uuid4()
    with pytest.raises(ValueError):
        MoveRequest(
            collection_id=same_id,
            destino_collection_id=same_id,
            notebook_id=uuid4(),
        )


def test_delete_confirm_request():
    """Test DeleteConfirmRequest validation."""
    req = DeleteConfirmRequest(
        tipo=ItemKind.NOTEBOOK,
        collection_id=uuid4(),
        notebook_id=uuid4(),
        codigo_confirmacao="a1b2c3d4e5f678901234",
    )
    assert req.codigo_confirmacao == "a1b2c3d4e5f678901234"

    # Invalid confirmation code format
    with pytest.raises(ValueError):
        DeleteConfirmRequest(
            tipo=ItemKind.NOTEBOOK,
            collection_id=uuid4(),
            notebook_id=uuid4(),
            codigo_confirmacao="invalid",  # Not 20 hex chars
        )


def test_generation_request():
    """Test GenerationRequest validation."""
    req = GenerationRequest(
        tipos=[GenerationKind.QUIZ, GenerationKind.FLASHCARDS],
        fontes=[uuid4(), uuid4()],
    )
    assert len(req.tipos) == 2
    assert GenerationKind.QUIZ in req.tipos

    # Too many types
    with pytest.raises(ValueError):
        GenerationRequest(
            tipos=[GenerationKind.QUIZ, GenerationKind.FLASHCARDS, GenerationKind.REPORT, GenerationKind.QUIZ],
            fontes=[],
        )


if __name__ == "__main__":
    pytest.main([__file__, "-v"])