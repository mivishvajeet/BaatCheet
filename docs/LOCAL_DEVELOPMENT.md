# Local development

The repository contains a React/Vite frontend and FastAPI backend.

## Requirements

- Python 3.11 or newer
- Node.js 20 or newer and npm

## Backend

From the repository root:

\`\`\`bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
cp .env.example .env
\`\`\`

Add your Sarvam API key to the local .env file:

\`\`\`dotenv
SARVAM_API_KEY=your_key_here
\`\`\`

Never commit .env or expose the key through frontend environment variables.

Start the API:

\`\`\`bash
uvicorn app.main:app --app-dir backend --reload --port 8000
\`\`\`

Health check: http://127.0.0.1:8000/health

## Frontend

Open a second terminal from the repository root:

\`\`\`bash
cd frontend
npm install
npm run dev
\`\`\`

Open http://localhost:5173

## Family Memory Vault

The memory vault stores records in `backend/storage/baatcheet.db` using SQLite. It supports manual memory creation, saving reviewed Catch-Up Card updates, searching, editing, and deletion. The database and uploaded audio folder are git-ignored and remain local to this development environment. This is not a secure multi-user deployment: do not expose it to the public internet or store sensitive family data until authentication, per-family access control, encryption, and production storage are implemented.

## Family Space access\n\nSet `BAATCHEET_ACCESS_PASSWORD` in `backend/.env` (or the root `.env` loaded by the backend) to a long, random passphrase. The UI asks for this passphrase before showing the family workspace. API routes require the matching Basic Auth credential; the browser keeps it in component memory and clears it when you lock the space or refresh the page. Keep the passphrase private. This is a shared-family access gate, not individual member accounts or role-based access control. Use HTTPS for any non-localhost deployment, and do not expose this prototype publicly.\n\n## Saaras v4 transcription

1. Upload a consent-confirmed audio file in the app.
2. Select the spoken language or leave auto-detect selected.
3. Select Transcribe voice note.
4. The backend sends the stored audio to Sarvam Saaras v4 and displays the original-language transcript.

The REST transcription endpoint supports clips up to 30 seconds. Longer recordings need the Sarvam Batch API, which is not integrated yet. Supported audio formats and languages are governed by the current Sarvam documentation.

## Current implementation status

Implemented:
- Consent-confirmed local audio upload.
- Saaras v4 REST transcription for uploaded recordings.
- Language auto-detection or selection.
- Transcript display with provider request ID.
- Family Memory Vault CRUD and search using local SQLite.

Still not implemented:
- Authentication and family-level access control.
- Production database and private object storage.
- Production-grade retention, encryption, and audit controls.

Uploaded development audio is written under backend/storage/uploads/, which is git-ignored. This is local development storage, not production-grade private object storage. Do not upload recordings unless you have permission from the speaker.
