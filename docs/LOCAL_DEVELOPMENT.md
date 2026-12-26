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

## Saaras v4 transcription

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

Not implemented yet:
- Sarvam 105B Catch-Up Card extraction.
- Mayura translation.
- Bulbul speech generation.
- Authentication and persistent database storage.
- Production-grade private object storage.

Uploaded development audio is written under backend/storage/uploads/, which is git-ignored. This is local development storage, not production-grade private object storage. Do not upload recordings unless you have permission from the speaker.
