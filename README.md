# Groundtruth

A mobile app where store managers label camera AI alerts as **real** or **false alarms**. Those labels become ground truth for measuring which alert types can be trusted, and for evaluating the detection models behind them.

## The problem

Store cameras run detection models that raise alerts: a queue building up, a safety violation, someone smoking, an unattended counter. Some alert types are reliable. Others fire so often for no reason that staff start ignoring all of them. Without human feedback, nobody knows which is which.

Groundtruth gives managers a fast way to give that feedback. Alerts stream in live, and the manager swipes right if an alert is real or left if it is a false alarm. From those labels the app computes **precision per alert type**, flags **noisy** types, and suggests raising that type's confidence threshold.

## Architecture

```mermaid
flowchart LR
    subgraph Phone["Mobile app (Expo / React Native)"]
        Sites[Site list] --> Feed[Live alert feed<br/>swipe to label]
        Feed --> Precision[Precision screen]
    end

    subgraph Server["Backend (FastAPI)"]
        Gen[Fake alert generator<br/>every 5 s] --> Hub[WebSocket hub<br/>per site]
        REST[REST API]
    end

    DB[(PostgreSQL<br/>sites · alerts · labels)]
    Files[(Voice notes<br/>uploads/)]

    Gen -- insert alert --> DB
    Hub -- "new alerts (WebSocket)" --> Feed
    Feed -- "GET alerts on (re)connect" --> REST
    Feed -- "POST label + voice note (multipart)" --> REST
    Precision -- "GET /metrics/precision" --> REST
    REST --> DB
    REST --> Files
```

| Path | What it is |
|---|---|
| `backend/` | FastAPI, SQLAlchemy 2.1, PostgreSQL. Python 3.12 in Docker. |
| `mobile/` | Expo SDK 58, React Native 0.88, TypeScript, Expo Router. Runs on Android, iOS and the web. |
| `docker-compose.yml` | Postgres and the backend. |

### API

| Method | Path | Purpose |
|---|---|---|
| GET | `/sites` | The three seeded sites |
| GET | `/sites/{id}/alerts?limit=50` | Newest alerts first, each with its `latest_verdict` |
| POST | `/alerts/{id}/label` | Append a label: multipart form with `verdict`, `labeled_by` and an optional `voice_note` file |
| GET | `/metrics/precision?site_id=` | Precision, counts and the noisy flag for each alert type |
| WS | `/ws/sites/{id}/alerts` | New alerts for one site, pushed live |

Interactive docs: http://localhost:8000/docs

## How precision is calculated

```
precision = real / (real + false_alarm)
```

The calculation is done per **site** and per **alert type**.

- **Noisy:** precision **below 0.70** with **at least 10 labels**. The minimum stops a couple of early false alarms from flagging a type. Exactly 0.70 is not noisy.
- **Suggestion:** for a noisy type, raise that type's model confidence threshold by **+0.10**, so only its more confident detections alert.
- **One verdict per alert:** labels are append-only. If an alert is re-labelled, the **newest label** is its current verdict, so a corrected alert isn't counted twice. Every earlier label stays in the table as the audit trail.
- **No labels yet:** precision is `null` (shown as "No labels"), not 0%.

The logic is a pure function in [`backend/app/precision.py`](backend/app/precision.py), so it can be unit-tested without a database.

## Running it

### 1. Backend

**With Docker (Postgres):**
```bash
docker compose up --build
```

**Without Docker (SQLite file, for a quick look):**
```powershell
cd backend
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
$env:DATABASE_URL = "sqlite:///./dev.db"
.venv\Scripts\python -m uvicorn app.main:app --port 8000
```

The API runs at http://localhost:8000. A new fake alert appears every 5 seconds, for a random site.

### 2. App

```bash
cd mobile
npm install
npx expo start
```

Then press:
- **`w`** for the web browser on your laptop (http://localhost:8081).
- **`a`** for the Android emulator. See below.

The backend address and the labeller's name are set in [`mobile/.env`](mobile/.env). Restart Expo after changing it.

**Android emulator (Windows).** The Android SDK lives in `%LOCALAPPDATA%\Android\Sdk`, and the emulator is named `Groundtruth_Pixel`.
```powershell
& "$env:LOCALAPPDATA\Android\Sdk\emulator\emulator.exe" -avd Groundtruth_Pixel -gpu swiftshader_indirect
# Run this after every emulator start: makes localhost:8000 inside the emulator reach the backend.
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" reverse tcp:8000 tcp:8000
```
Use `-gpu swiftshader_indirect`; with the default GPU mode the emulator showed a blank white screen on this machine.

**A real phone on the same Wi-Fi.** Set `EXPO_PUBLIC_API_URL=http://<your-laptop-ip>:8000` in `mobile/.env`, then scan the QR code with Expo Go.

### 3. Tests

```bash
# Backend: 18 tests covering the precision maths, the noisy flag and its edge cases,
# the label endpoint, voice-note upload, and the append-only rule
cd backend && .venv/Scripts/python -m pytest      # or: docker compose run --rm backend pytest

# App: 6 Jest + React Native Testing Library tests
cd mobile && npm test
```

The app tests cover:
- The feed shows unlabelled alerts, newest first.
- An alert pushed over the WebSocket appears at the top.
- A right swipe submits `real`, and only after the undo window.
- A left swipe submits `false_alarm`.
- Undo brings the card back and nothing is sent.
- The precision screen shows the **Noisy** badge and the threshold suggestion only for the noisy type.

## Screenshots

Captured on the Android emulator. To replace them, drop new images into [`docs/screenshots/`](docs/screenshots/).

| Sites | Live feed | Labelled, with undo | Precision |
|---|---|---|---|
| ![Site list](docs/screenshots/sites.png) | ![Live alert feed](docs/screenshots/feed.png) | ![Undo toast](docs/screenshots/undo-toast.png) | ![Precision screen](docs/screenshots/precision.png) |

## Design decisions

- **Append-only labels.** Labels are the audit trail, with who labelled each alert and when, set by the server. The API has no update or delete endpoint, and the database layer refuses to save changes to a label. In production, the app's database user would also lose UPDATE and DELETE permission on `labels`.
- **Undo without deleting.** Because labels can't be deleted, the app hides the card immediately and holds the label for 3 seconds before sending it. Labelling another alert sends the held label straight away. Leaving the screen also sends it, and a failed send brings the card back.
- **Live feed that doesn't lose alerts.** On every connect or reconnect, the app opens the WebSocket first, then fetches the list over REST and removes duplicates by id. That way nothing is missed while disconnected. Reconnect attempts wait 1, 2, 4 and 8 seconds, then every 10 seconds.
- **Smooth swiping.** The swipe animation runs on the UI thread (Gesture Handler 3 with Reanimated 4), and React code is only called once the card has left the screen. The buttons do exactly what the swipes do, for accessibility.
- **Voice note in the same request.** Labels are sent as multipart form data, so the optional voice note uploads together with the label. Files get random names on the server, and the API returns relative URLs so they keep working if the server's address changes.
- **Precision logic has no database dependency.** It's easy to test, and the API is the single place the 70% and 10-label rule lives.
- **Timestamps are always sent as UTC**, marked with `Z`. Without it, browsers would read the time as their own local time.

## Known limitations

- **Fake alerts.** A background task invents an alert every 5 seconds. There is no real camera or model, and snapshots are a placeholder.
- **No authentication.** `labeled_by` comes from `EXPO_PUBLIC_LABELED_BY` in `mobile/.env`, so anyone can label as anyone. The audit trail records a name, not a verified identity.
- **The newest label wins.** If two managers disagree, the most recent label counts, rather than a vote or a review step.
- **The threshold change is only a suggestion.** Nothing applies it to a model, and current thresholds aren't stored.
- **Single backend process.** WebSocket subscribers are kept in memory. Running several workers would need Redis pub/sub or Postgres LISTEN/NOTIFY.
- **No migrations.** Tables are created at startup with `create_all`. A real deployment would use Alembic.
- **Backend tests run on SQLite,** for speed, while production uses Postgres. The queries stick to standard SQL, but the two databases aren't identical.
- **No upload limits.** Voice notes have no size limit and aren't scanned.
- **`expo-audio` instead of `expo-av`.** The spec asked for `expo-av`, but it isn't available in Expo SDK 58, so voice notes use its replacement, `expo-audio`.
- **Expo Go only.** The app has been run in Expo Go and in the browser, not as a standalone build. Voice recording was tested in the browser, not on a phone or the emulator.
- **Test workarounds.** The app tests use the official Reanimated and Worklets Jest mocks, plus a one-line workaround for a Reanimated 4.7 / jest-expo incompatibility (see [`mobile/jest.setup.ts`](mobile/jest.setup.ts)).
