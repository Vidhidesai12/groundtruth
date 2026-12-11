"""Shapes of the JSON the API returns."""

from datetime import UTC, datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict

from app.models import AlertType, Severity, Verdict


def _mark_as_utc(value: datetime) -> datetime:
    # All times are stored in UTC, but some databases (SQLite) drop the time zone.
    # Without it, clients would read the time as their own local time.
    return value if value.tzinfo else value.replace(tzinfo=UTC)


UtcDatetime = Annotated[datetime, AfterValidator(_mark_as_utc)]


class SiteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class AlertOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    site_id: int
    type: AlertType
    severity: Severity
    confidence: float
    snapshot_url: str
    created_at: UtcDatetime
    latest_verdict: Verdict | None = None  # verdict of the newest label; None = not labelled yet


class LabelOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    alert_id: int
    verdict: Verdict
    labeled_by: str
    voice_note_url: str | None
    created_at: UtcDatetime


class TypePrecision(BaseModel):
    alert_type: AlertType
    real: int
    false_alarm: int
    total: int
    precision: float | None  # None when the type has no labels yet
    noisy: bool
    suggested_threshold_increase: float | None  # set only when noisy


class SitePrecision(BaseModel):
    site_id: int
    alert_types: list[TypePrecision]
