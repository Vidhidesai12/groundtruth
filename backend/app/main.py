"""Groundtruth API: store managers label camera AI alerts as real or false alarms."""

import asyncio
import logging
import shutil
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

from fastapi import (
    Depends,
    FastAPI,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import config, crud
from app.db import Base, SessionLocal, engine, get_db
from app.models import Alert, Site, Verdict
from app.precision import precision_by_type
from app.realtime import generate_fake_alerts, hub
from app.schemas import AlertOut, LabelOut, SitePrecision, SiteOut

logging.basicConfig(level=logging.INFO)

# Phones record .m4a; browsers record .webm (Chrome, Edge) or .ogg (Firefox).
AUDIO_EXTENSIONS = {".m4a", ".aac", ".mp3", ".wav", ".caf", ".3gp", ".webm", ".ogg"}


@asynccontextmanager
async def lifespan(app: FastAPI):
    # create_all keeps the demo simple; a real deployment would use Alembic migrations.
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        crud.seed_sites(db)
    generator = asyncio.create_task(generate_fake_alerts(config.FAKE_ALERT_INTERVAL_SECONDS))
    yield
    generator.cancel()


app = FastAPI(title="Groundtruth API", lifespan=lifespan)

# The web app runs on a different port than the API, so the browser needs CORS.
# (Native apps and WebSockets aren't subject to CORS.)
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

config.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=config.UPLOAD_DIR), name="uploads")

DB = Annotated[Session, Depends(get_db)]


def get_site_or_404(db: Session, site_id: int) -> Site:
    site = db.get(Site, site_id)
    if site is None:
        raise HTTPException(404, f"Site {site_id} not found")
    return site


@app.get("/sites", response_model=list[SiteOut])
def list_sites(db: DB):
    return db.scalars(select(Site).order_by(Site.id)).all()


@app.get("/sites/{site_id}/alerts", response_model=list[AlertOut])
def list_site_alerts(site_id: int, db: DB, limit: Annotated[int, Query(ge=1, le=200)] = 50):
    get_site_or_404(db, site_id)
    return crud.list_alerts(db, site_id, limit)


@app.post("/alerts/{alert_id}/label", response_model=LabelOut, status_code=201)
def label_alert(
    alert_id: int,
    db: DB,
    verdict: Annotated[Verdict, Form()],
    labeled_by: Annotated[str, Form(min_length=1, max_length=100)],
    voice_note: Annotated[UploadFile | None, File()] = None,
):
    """Append a label. Sent as multipart form data so a voice note can ride along."""
    if db.get(Alert, alert_id) is None:
        raise HTTPException(404, f"Alert {alert_id} not found")
    voice_note_url = save_voice_note(voice_note) if voice_note else None
    return crud.create_label(db, alert_id, verdict, labeled_by, voice_note_url)


def save_voice_note(upload: UploadFile) -> str:
    extension = Path(upload.filename or "").suffix.lower()
    if extension not in AUDIO_EXTENSIONS:
        allowed = ", ".join(sorted(AUDIO_EXTENSIONS))
        raise HTTPException(400, f"voice_note must be an audio file ({allowed})")
    # A random name: never build a path from the client's filename.
    filename = f"{uuid.uuid4().hex}{extension}"
    with open(config.UPLOAD_DIR / filename, "wb") as out:
        shutil.copyfileobj(upload.file, out)
    # Relative URL, so it keeps working if the server's address changes.
    return f"/uploads/{filename}"


@app.get("/metrics/precision", response_model=SitePrecision)
def site_precision(site_id: int, db: DB):
    get_site_or_404(db, site_id)
    counts = crud.label_counts(db, site_id)
    return SitePrecision(site_id=site_id, alert_types=precision_by_type(counts))


@app.websocket("/ws/sites/{site_id}/alerts")
async def stream_site_alerts(websocket: WebSocket, site_id: int):
    await hub.connect(site_id, websocket)
    try:
        while True:
            # The server only pushes. Waiting on receive is how we notice the client leaving.
            await websocket.receive_text()
    except WebSocketDisconnect:
        hub.disconnect(site_id, websocket)
