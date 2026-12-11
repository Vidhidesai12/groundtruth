import pytest
from sqlalchemy import select

from app import config
from app.models import Label


def test_label_is_stored_with_who_and_when(client, db, make_alert):
    alert = make_alert()

    response = client.post(
        f"/alerts/{alert.id}/label", data={"verdict": "real", "labeled_by": "priya"}
    )

    assert response.status_code == 201
    body = response.json()
    assert body["alert_id"] == alert.id
    assert body["verdict"] == "real"
    assert body["labeled_by"] == "priya"
    assert body["created_at"].endswith("Z")  # always sent as UTC
    assert body["voice_note_url"] is None
    assert len(db.scalars(select(Label)).all()) == 1


def test_label_for_unknown_alert_returns_404(client):
    response = client.post("/alerts/999/label", data={"verdict": "real", "labeled_by": "priya"})

    assert response.status_code == 404


@pytest.mark.parametrize(
    "form",
    [
        {"verdict": "maybe", "labeled_by": "priya"},  # not a valid verdict
        {"verdict": "real", "labeled_by": ""},  # who labelled it is required
    ],
)
def test_invalid_label_is_rejected(client, make_alert, form):
    alert = make_alert()

    assert client.post(f"/alerts/{alert.id}/label", data=form).status_code == 422


def test_voice_note_is_saved_with_the_label(client, make_alert, tmp_path, monkeypatch):
    monkeypatch.setattr(config, "UPLOAD_DIR", tmp_path)
    alert = make_alert()

    response = client.post(
        f"/alerts/{alert.id}/label",
        data={"verdict": "false_alarm", "labeled_by": "priya"},
        files={"voice_note": ("note.m4a", b"fake audio bytes", "audio/mp4")},
    )

    assert response.status_code == 201
    url = response.json()["voice_note_url"]
    assert url.startswith("/uploads/") and url.endswith(".m4a")
    saved_file = tmp_path / url.removeprefix("/uploads/")
    assert saved_file.read_bytes() == b"fake audio bytes"


def test_relabelling_appends_and_newest_verdict_wins(client, db, site, make_alert):
    alert = make_alert()

    client.post(f"/alerts/{alert.id}/label", data={"verdict": "real", "labeled_by": "priya"})
    client.post(f"/alerts/{alert.id}/label", data={"verdict": "false_alarm", "labeled_by": "omar"})

    # Both labels are kept as history...
    labels = db.scalars(select(Label).order_by(Label.id)).all()
    assert [(l.verdict, l.labeled_by) for l in labels] == [("real", "priya"), ("false_alarm", "omar")]
    # ...and the newest one is the alert's current verdict.
    alerts = client.get(f"/sites/{site.id}/alerts").json()
    assert alerts[0]["latest_verdict"] == "false_alarm"
    precision = client.get("/metrics/precision", params={"site_id": site.id}).json()
    smoking = next(row for row in precision["alert_types"] if row["alert_type"] == "smoking")
    assert (smoking["real"], smoking["false_alarm"]) == (0, 1)


def test_labels_cannot_be_updated_or_deleted(db, make_alert):
    label = Label(alert_id=make_alert().id, verdict="real", labeled_by="priya")
    db.add(label)
    db.commit()

    label.verdict = "false_alarm"
    with pytest.raises(ValueError, match="append-only"):
        db.commit()
    db.rollback()

    db.delete(label)
    with pytest.raises(ValueError, match="append-only"):
        db.commit()
