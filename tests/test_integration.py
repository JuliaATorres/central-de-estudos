"""Integration tests for Central de Estudos API."""
import pytest
from pathlib import Path
from uuid import uuid4
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Imports are done after conftest sets up environment
from central_estudos.config import Settings, get_settings
from central_estudos.database import Base, get_session_factory, init_db
from central_estudos.api import app
from central_estudos.schemas import (
    Collection, Notebook, Source, Generation, GenerationKind,
    JobStatus, ItemKind, AdminOperationKind
)
from central_estudos.database import CollectionModel, NotebookModel


@pytest.fixture(scope="session")
def test_settings():
    """Create test settings with in-memory database."""
    get_settings.cache_clear()
    settings = Settings(
        api_token="test-token-32-characters-long-enough-for-testing",
        environment="testing",
        database_url="sqlite:///:memory:",
        debug=True,
    )
    return settings


@pytest.fixture(scope="session")
def db_engine(test_settings):
    """Create database engine for testing using temporary file-based SQLite."""
    # Use temporary file-based database for testing (works on Windows)
    import tempfile
    import os
    temp_db = tempfile.NamedTemporaryFile(suffix='.db', delete=False)
    temp_db.close()
    db_url = f"sqlite:///{temp_db.name}"
    engine = create_engine(db_url, echo=False, connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    # Store temp file path for cleanup
    engine.temp_db_path = temp_db.name
    return engine


@pytest.fixture(scope="function")
def db_session(db_engine):
    """Create a fresh database session for each test."""
    session_factory = sessionmaker(bind=db_engine, expire_on_commit=False)
    session = session_factory()
    # Ensure tables exist
    Base.metadata.create_all(db_engine)
    try:
        yield session
    finally:
        session.rollback()
        session.close()


@pytest.fixture(scope="function")
def client(db_session, db_engine):
    """Create test client with overridden dependencies."""
    from central_estudos.database import get_session
    from central_estudos.api import verify_token, security
    from central_estudos.config import settings as global_settings
    from fastapi import Depends, HTTPException
    from fastapi.security import HTTPAuthorizationCredentials
    
    # Override settings to use test engine
    global_settings.database_url = str(db_engine.url)
    global_settings.api_token = "test-token-32-characters-long-enough-for-testing"
    
    # Override get_session dependency
    def override_get_session():
        try:
            yield db_session
        finally:
            pass
    
    app.dependency_overrides[get_session] = override_get_session
    
    # Override verify_token to accept any token or no token in test mode
    def override_verify_token(credentials: HTTPAuthorizationCredentials = Depends(security)):
        # In test mode, accept any bearer token or no token (for unauthenticated test access)
        if credentials is None:
            return True
        if credentials.scheme.lower() == "bearer" and credentials.credentials:
            return True
        raise HTTPException(status_code=401, detail="Invalid token")
    
    app.dependency_overrides[verify_token] = override_verify_token
    
    # Create test client
    with TestClient(app) as test_client:
        yield test_client
    
    # Clean up
    app.dependency_overrides.clear()


class TestAuthentication:
    """Test authentication endpoints."""
    
    def test_health_endpoint(self, client):
        """Test health endpoint returns OK."""
        response = client.get("/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ok"
        assert data["api_version"] == "0.2.0"
    
    def test_validate_token_success(self, client):
        """Test token validation with valid token."""
        response = client.get(
            "/auth/validate",
            headers={"Authorization": "Bearer test-token-32-characters-long-enough-for-testing"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data["valid"] is True
    
    def test_validate_token_failure(self, client):
        """Test token validation with invalid token."""
        response = client.get(
            "/auth/validate",
            headers={"Authorization": "Bearer invalid-token"}
        )
        assert response.status_code == 401
    
    def test_validate_token_missing(self, client):
        """Test token validation with missing token."""
        response = client.get("/auth/validate")
        assert response.status_code == 401


class TestCatalog:
    """Test catalog endpoints."""
    
    def test_get_empty_catalog(self, client):
        """Test getting empty catalog."""
        response = client.get("/catalogo")
        assert response.status_code == 200
        data = response.json()
        assert data["schema_version"] == 3
        assert data["collections"] == []
        assert data["operation_pending"] is False
    
    def test_create_collection(self, client):
        """Test creating a collection."""
        response = client.post(
            "/disciplinas",
            json={"name": "Matemática"},
            headers={"Idempotency-Key": "test-create-collection-1"}
        )
        assert response.status_code == 202
        data = response.json()
        assert data["operation"] == "criar_disciplina"
        # Job may be queued or failed (if engine script not available in test env)
        assert data["status"] in ("queued", "failed")


class TestJobs:
    """Test job queue endpoints."""
    
    def test_list_jobs(self, client):
        """Test listing jobs."""
        response = client.get("/jobs")
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
    
    def test_get_job_not_found(self, client):
        """Test getting non-existent job."""
        from uuid import uuid4
        fake_id = str(uuid4())
        response = client.get(f"/jobs/{fake_id}")
        assert response.status_code == 404


class TestOperations:
    """Test operations endpoints."""
    
    def test_get_operations(self, client):
        """Test getting operations status."""
        response = client.get("/operacoes")
        assert response.status_code == 200
        data = response.json()
        assert "pendente" in data
        assert "historico" in data
        assert isinstance(data["historico"], list)


class TestDatabase:
    """Test database operations."""
    
    def test_create_collection_model(self, db_session):
        """Test creating a collection in the database."""
        from central_estudos.database import CollectionModel
        import uuid
        
        test_id = str(uuid.uuid4())
        collection = CollectionModel(
            id=test_id,
            name="Test Collection",
            archived=False,
            deleted=False,
        )
        db_session.add(collection)
        db_session.commit()
        
        # Verify
        saved = db_session.query(CollectionModel).filter_by(name="Test Collection").first()
        assert saved is not None
        assert saved.name == "Test Collection"
    
    def test_create_notebook_model(self, db_session):
        """Test creating a notebook in the database."""
        from central_estudos.database import CollectionModel, NotebookModel
        import uuid
        
        collection_id = str(uuid.uuid4())
        collection = CollectionModel(
            id=collection_id,
            name="Test Collection",
        )
        db_session.add(collection)
        db_session.flush()
        
        notebook_id = str(uuid.uuid4())
        notebook = NotebookModel(
            id=notebook_id,
            collection_id=collection_id,
            title="Test Notebook",
        )
        db_session.add(notebook)
        db_session.commit()
        
        # Verify
        saved = db_session.query(NotebookModel).filter_by(title="Test Notebook").first()
        assert saved is not None
        assert saved.title == "Test Notebook"
        assert saved.collection_id == collection_id
    
    def test_uuid_compatibility(self, db_session):
        """Test UUID compatibility between SQLite and PostgreSQL."""
        from central_estudos.database import CollectionModel
        import uuid
        
        test_id = str(uuid.uuid4())
        collection = CollectionModel(
            id=test_id,
            name="UUID Test",
        )
        db_session.add(collection)
        db_session.commit()
        
        # Verify UUID is stored correctly
        saved = db_session.query(CollectionModel).filter_by(id=test_id).first()
        assert saved is not None
        assert saved.id == test_id


class TestSchemas:
    """Test Pydantic schemas."""
    
    def test_collection_schema(self):
        """Test Collection schema validation."""
        from central_estudos.schemas import Collection
        from uuid import uuid4
        from datetime import datetime
        
        collection = Collection(
            id=uuid4(),
            name="Test",
            archived=False,
            deleted=False,
            notebooks=[],
            created_at=datetime.now(),
        )
        assert collection.name == "Test"
    
    def test_rename_request_validation(self):
        """Test RenameRequest validation."""
        from central_estudos.schemas import RenameRequest, ItemKind
        from uuid import uuid4
        
        # Valid disciplina rename
        req = RenameRequest(
            tipo=ItemKind.DISCIPLINA,
            collection_id=uuid4(),
            novo_nome="Novo Nome",
        )
        assert req.tipo == ItemKind.DISCIPLINA
        
        # Invalid: disciplina with notebook_id
        with pytest.raises(ValueError, match="Disciplina não recebe notebook_id"):
            RenameRequest(
                tipo=ItemKind.DISCIPLINA,
                collection_id=uuid4(),
                notebook_id=uuid4(),
                novo_nome="Teste",
            )
    
    def test_move_request_validation(self):
        """Test MoveRequest validation."""
        from central_estudos.schemas import MoveRequest
        from uuid import uuid4
        
        same_id = uuid4()
        with pytest.raises(ValueError, match="Destino deve ser diferente da origem"):
            MoveRequest(
                collection_id=same_id,
                destino_collection_id=same_id,
                notebook_id=uuid4(),
            )


if __name__ == "__main__":
    pytest.main([__file__, "-v"])