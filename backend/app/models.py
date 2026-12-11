import enum
from datetime import UTC, datetime

from sqlalchemy import DateTime, Enum, ForeignKey, String, event
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.db import Base


# Member names equal their values so the database stores e.g. "false_alarm".
class AlertType(enum.StrEnum):
    queue_buildup = "queue_buildup"
    safety_violation = "safety_violation"
    smoking = "smoking"
    unattended_counter = "unattended_counter"


class Severity(enum.StrEnum):
    low = "low"
    medium = "medium"
    high = "high"


class Verdict(enum.StrEnum):
    real = "real"
    false_alarm = "false_alarm"


def utcnow() -> datetime:
    return datetime.now(UTC)


class Site(Base):
    __tablename__ = "sites"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True)


class Alert(Base):
    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(primary_key=True)
    site_id: Mapped[int] = mapped_column(ForeignKey("sites.id"), index=True)
    type: Mapped[AlertType] = mapped_column(Enum(AlertType))
    severity: Mapped[Severity] = mapped_column(Enum(Severity))
    confidence: Mapped[float]  # detection model's score, 0.0 to 1.0
    snapshot_url: Mapped[str] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Label(Base):
    """A person's verdict on an alert.

    Labels are the audit trail, so they are append-only: re-labelling an alert
    adds a new row, and the newest row is the alert's current verdict.
    created_at is set by the server, never taken from the client.
    """

    __tablename__ = "labels"

    id: Mapped[int] = mapped_column(primary_key=True)
    alert_id: Mapped[int] = mapped_column(ForeignKey("alerts.id"), index=True)
    verdict: Mapped[Verdict] = mapped_column(Enum(Verdict))
    labeled_by: Mapped[str] = mapped_column(String(100))
    voice_note_url: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


@event.listens_for(Session, "before_flush")
def _labels_are_append_only(session, flush_context, instances):
    """Refuse to UPDATE or DELETE a label through the ORM."""
    changed = [obj for obj in session.dirty if session.is_modified(obj)]
    changed += list(session.deleted)
    if any(isinstance(obj, Label) for obj in changed):
        raise ValueError("Labels are append-only: add a new label instead of changing one.")
