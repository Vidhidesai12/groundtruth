"""Live alerts: per-site WebSocket subscribers, and the fake alert generator."""

import asyncio
import logging
from collections import defaultdict

from fastapi import WebSocket

from app import crud
from app.db import SessionLocal
from app.schemas import AlertOut

logger = logging.getLogger(__name__)


class AlertHub:
    """Tracks open WebSockets per site and pushes new alerts to them.

    Kept in memory, so it only works with a single backend process. Several
    processes would need a shared channel such as Redis pub/sub or Postgres
    LISTEN/NOTIFY.
    """

    def __init__(self) -> None:
        self._sockets: dict[int, set[WebSocket]] = defaultdict(set)

    async def connect(self, site_id: int, websocket: WebSocket) -> None:
        await websocket.accept()
        self._sockets[site_id].add(websocket)

    def disconnect(self, site_id: int, websocket: WebSocket) -> None:
        self._sockets[site_id].discard(websocket)

    async def broadcast(self, site_id: int, alert: AlertOut) -> None:
        message = alert.model_dump(mode="json")
        for websocket in list(self._sockets[site_id]):
            try:
                await websocket.send_json(message)
            except Exception:  # the client went away without closing cleanly
                self.disconnect(site_id, websocket)


hub = AlertHub()


def _insert_random_alert() -> AlertOut:
    with SessionLocal() as db:
        return AlertOut.model_validate(crud.create_random_alert(db))


async def generate_fake_alerts(interval_seconds: float) -> None:
    """Forever: wait, insert a random alert, then push it to its site's subscribers."""
    while True:
        await asyncio.sleep(interval_seconds)
        try:
            # The DB driver is synchronous, so run it in a thread to keep the event loop free.
            alert = await asyncio.to_thread(_insert_random_alert)
            # Broadcast only after the commit, so clients never see an alert that isn't saved.
            await hub.broadcast(alert.site_id, alert)
        except Exception:
            logger.exception("Could not create a fake alert")
