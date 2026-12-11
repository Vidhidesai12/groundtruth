"""How trustworthy is each alert type? Computed from human labels.

    precision = real / (real + false_alarm)

A type is "noisy" when its precision is below 0.70 AND it has at least 10
labels. The minimum keeps a couple of early false alarms from flagging a type
before there is enough evidence. For a noisy type we suggest raising the
model's confidence threshold by 0.10, so only its more confident detections
alert.

These functions are pure (no database), which keeps them easy to test.
"""

from collections.abc import Mapping

from app.models import AlertType, Verdict
from app.schemas import TypePrecision

NOISY_BELOW_PRECISION = 0.70
MIN_LABELS_FOR_NOISY = 10
SUGGESTED_THRESHOLD_INCREASE = 0.10


def precision_for(alert_type: AlertType, real: int, false_alarm: int) -> TypePrecision:
    total = real + false_alarm
    precision = real / total if total else None
    noisy = (
        precision is not None
        and total >= MIN_LABELS_FOR_NOISY
        and precision < NOISY_BELOW_PRECISION
    )
    return TypePrecision(
        alert_type=alert_type,
        real=real,
        false_alarm=false_alarm,
        total=total,
        precision=precision,
        noisy=noisy,
        suggested_threshold_increase=SUGGESTED_THRESHOLD_INCREASE if noisy else None,
    )


def precision_by_type(counts: Mapping[tuple[AlertType, Verdict], int]) -> list[TypePrecision]:
    """One entry per alert type, including types with no labels yet."""
    return [
        precision_for(
            alert_type,
            real=counts.get((alert_type, Verdict.real), 0),
            false_alarm=counts.get((alert_type, Verdict.false_alarm), 0),
        )
        for alert_type in AlertType
    ]
