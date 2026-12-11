"""Database reads and writes."""

import random
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Alert, AlertType, Label, Severity, Site, Verdict
from app.schemas import AlertOut

SEED_SITE_NAMES = ["Downtown Market", "Airport Kiosk", "Riverside Mall"]


def seed_sites(db: Session) -> None:
    if db.scalar(select(func.count()).select_from(Site)) == 0:
        db.add_all(Site(name=name) for name in SEED_SITE_NAMES)
        db.commit()


def create_random_alert(db: Session) -> Alert:
    alert = Alert(
        site_id=random.choice(db.scalars(select(Site.id)).all()),
        type=random.choice(list(AlertType)),
        severity=random.choice(list(Severity)),
        confidence=round(random.uniform(0.5, 0.99), 2),
        # Fake: there are no camera images in this demo; the app shows a placeholder.
        snapshot_url=f"/snapshots/{uuid.uuid4().hex}.jpg",
    )
    db.add(alert)
    db.commit()
    return alert


def latest_labels():
    """Subquery: for each labelled alert, the id of its newest label.

    Labels are append-only, so the newest one is the current verdict. Ids come
    from a sequence, so the highest id is the most recent insert.
    """
    return (
        select(Label.alert_id, func.max(Label.id).label("label_id"))
        .group_by(Label.alert_id)
        .subquery()
    )


def list_alerts(db: Session, site_id: int, limit: int) -> list[AlertOut]:
    """Newest alerts first, each with its current verdict (or None)."""
    latest = latest_labels()
    rows = db.execute(
        select(Alert, Label.verdict)
        .outerjoin(latest, latest.c.alert_id == Alert.id)
        .outerjoin(Label, Label.id == latest.c.label_id)
        .where(Alert.site_id == site_id)
        .order_by(Alert.created_at.desc(), Alert.id.desc())
        .limit(limit)
    ).all()
    return [
        AlertOut.model_validate(alert).model_copy(update={"latest_verdict": verdict})
        for alert, verdict in rows
    ]


def create_label(
    db: Session, alert_id: int, verdict: Verdict, labeled_by: str, voice_note_url: str | None
) -> Label:
    label = Label(
        alert_id=alert_id,
        verdict=verdict,
        labeled_by=labeled_by,
        voice_note_url=voice_note_url,
    )
    db.add(label)
    db.commit()
    return label


def label_counts(db: Session, site_id: int) -> dict[tuple[AlertType, Verdict], int]:
    """Count current verdicts (one per labelled alert) by alert type for a site."""
    latest = latest_labels()
    rows = db.execute(
        select(Alert.type, Label.verdict, func.count())
        .select_from(Alert)
        .join(latest, latest.c.alert_id == Alert.id)
        .join(Label, Label.id == latest.c.label_id)
        .where(Alert.site_id == site_id)
        .group_by(Alert.type, Label.verdict)
    ).all()
    return {(alert_type, verdict): count for alert_type, verdict, count in rows}
