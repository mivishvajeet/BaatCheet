# Local development

The repository now contains an initial React/Vite frontend and FastAPI backend scaffold.

## Requirements

- Python 3.11 or newer
- Node.js 20 or newer and npm

## Backend

From the repository root:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
cp .env.example .env
uvicorn app.main:app --app-dir backend --reload --port 8000
```

Health check: http://127.0.0.1:8000/health

Uploaded development audio is written under `backend/storage/uploads/`, which is git-ignored. This is local development storage, not production-grade private object storage. Do not upload recordings unless you have permission from the speaker.

## Frontend

Open a second terminal from the repository root:

```bash
cd frontend
npm install
npm run dev
```

Open http://127.0.0.1:5173

The current UI supports consent-confirmed audio upload to the local API. Saaras transcription, Sarvam 105B extraction, Mayura translation, Bulbul speech generation, authentication, and persistent database storage are not implemented yet. The UI explicitly indicates this rather than displaying simulated AI results.

## Configuration

Copy `.env.example` to `.env` and add credentials only to your local environment. Never commit `.env` or put provider keys in frontend variables. The backend currently does not call Sarvam APIs.
