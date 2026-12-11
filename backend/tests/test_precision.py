import pytest

from app.models import AlertType, Verdict
from app.precision import precision_by_type, precision_for


@pytest.mark.parametrize(
    ("real", "false_alarm", "expected"),
    [(3, 1, 0.75), (0, 4, 0.0), (5, 0, 1.0)],
)
def test_precision_is_real_over_all_labels(real, false_alarm, expected):
    result = precision_for(AlertType.smoking, real=real, false_alarm=false_alarm)

    assert result.precision == pytest.approx(expected)
    assert result.total == real + false_alarm


def test_no_labels_means_no_precision_and_not_noisy():
    result = precision_for(AlertType.smoking, real=0, false_alarm=0)

    assert result.precision is None
    assert result.noisy is False
    assert result.suggested_threshold_increase is None


@pytest.mark.parametrize(
    ("real", "false_alarm", "noisy"),
    [
        (6, 4, True),  # 0.60 with exactly 10 labels
        (13, 7, True),  # 0.65 with 20 labels
        (7, 3, False),  # exactly 0.70 is not below the bar
        (0, 9, False),  # 0.00, but only 9 labels: not enough evidence yet
    ],
)
def test_noisy_flag_and_threshold_suggestion(real, false_alarm, noisy):
    result = precision_for(AlertType.smoking, real=real, false_alarm=false_alarm)

    assert result.noisy is noisy
    assert result.suggested_threshold_increase == (0.10 if noisy else None)


def test_every_alert_type_is_reported_even_without_labels():
    results = precision_by_type({(AlertType.smoking, Verdict.real): 2})

    assert [r.alert_type for r in results] == list(AlertType)
    by_type = {r.alert_type: r for r in results}
    assert by_type[AlertType.smoking].precision == 1.0
    assert by_type[AlertType.queue_buildup].precision is None


def test_precision_endpoint_flags_noisy_type(client, site, make_alert):
    # 10 smoking alerts at one site: 6 real, 4 false alarms -> precision 0.60.
    for i in range(10):
        alert = make_alert(AlertType.smoking)
        verdict = "real" if i < 6 else "false_alarm"
        client.post(f"/alerts/{alert.id}/label", data={"verdict": verdict, "labeled_by": "sam"})

    response = client.get("/metrics/precision", params={"site_id": site.id})

    assert response.status_code == 200
    by_type = {row["alert_type"]: row for row in response.json()["alert_types"]}
    assert by_type["smoking"] == {
        "alert_type": "smoking",
        "real": 6,
        "false_alarm": 4,
        "total": 10,
        "precision": 0.6,
        "noisy": True,
        "suggested_threshold_increase": 0.1,
    }
    assert by_type["queue_buildup"]["total"] == 0


def test_precision_endpoint_unknown_site_returns_404(client):
    assert client.get("/metrics/precision", params={"site_id": 999}).status_code == 404
