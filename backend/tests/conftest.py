"""Test fixtures.

Tests use an in-memory SQLite database, so they run in seconds and need no
Postgres. The app's queries use only portable SQL, so the same code runs on both.
"""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.main import app
from app.models import Alert, AlertType, Severity, Site


@pytest.fixture
def make_session():
    # StaticPool + check_same_thread=False: every session shares the one in-memory
    # database, including sessions opened in TestClient's worker threads.
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    yield sessionmaker(bind=engine, expire_on_commit=False)
    engine.dispose()


@pytest.fixture
def db(make_session):
    with make_session() as session:
        yield session


@pytest.fixture
def client(make_session):
    def test_db():
        with make_session() as session:
            yield session

    app.dependency_overrides[get_db] = test_db
    # Not used as a context manager, so the app's lifespan (site seeding and the
    # fake alert generator) does not run during tests.
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def site(db) -> Site:
    site = Site(name="Test Store")
    db.add(site)
    db.commit()
    return site


@pytest.fixture
def make_alert(db, site):
    def _make_alert(alert_type: AlertType = AlertType.smoking) -> Alert:
        alert = Alert(
            site_id=site.id,
            type=alert_type,
            severity=Severity.medium,
            confidence=0.8,
            snapshot_url="/snapshots/test.jpg",
        )
        db.add(alert)
        db.commit()
        return alert

    return _make_alert
