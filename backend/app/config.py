"""Settings, read from environment variables (docker-compose.yml sets them)."""

import os
from pathlib import Path

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql+psycopg://groundtruth:groundtruth@localhost:5432/groundtruth",
)

# Where uploaded voice notes are written. Served back at /uploads/<file>.
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", "uploads"))

FAKE_ALERT_INTERVAL_SECONDS = float(os.getenv("FAKE_ALERT_INTERVAL_SECONDS", "5"))

# Browser origins allowed to call the API: the Expo web dev server.
CORS_ORIGINS = os.getenv(
    "CORS_ORIGINS", "http://localhost:8081,http://127.0.0.1:8081"
).split(",")
