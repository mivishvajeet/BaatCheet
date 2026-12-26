from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings

settings = get_settings()
app = FastAPI(
    title="BaatCheet API",
    description="Voice-first family connection and memory companion.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["*"],
)

ALLOWED_EXTENSIONS = {".wav", ".mp3", ".m4a", ".ogg", ".webm", ".mp4"}
ALLOWED_CONTENT_TYPES = {
    "audio/wav",
    "audio/x-wav",
    "audio/mpeg",
    "audio/mp3",
    "audio/mp4",
    "audio/x-m4a",
    "audio/ogg",
    "audio/webm",
    "video/mp4",
    "application/octet-stream",
}


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "baatcheet-api"}


@app.post("/api/voice-notes", status_code=201)
async def upload_voice_note(
    file: UploadFile = File(...),
    consent_confirmed: bool = Form(...),
) -> dict[str, str]:
    """Store a consent-confirmed audio upload locally for development.

    Transcription is intentionally a separate workflow and is not simulated here.
    """
    if not consent_confirmed:
        raise HTTPException(status_code=400, detail="Consent is required before uploading audio.")

    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Unsupported audio file type.")

    if file.content_type and file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(status_code=415, detail="Unsupported content type.")

    upload_dir = settings.upload_dir
    upload_dir.mkdir(parents=True, exist_ok=True)
    upload_id = str(uuid4())
    destination = upload_dir / f"{upload_id}{suffix}"

    max_bytes = settings.max_upload_mb * 1024 * 1024
    total = 0
    try:
        with destination.open("wb") as output:
            while chunk := await file.read(1024 * 1024):
                total += len(chunk)
                if total > max_bytes:
                    output.close()
                    destination.unlink(missing_ok=True)
                    raise HTTPException(
                        status_code=413,
                        detail=f"File exceeds the {settings.max_upload_mb} MB limit.",
                    )
                output.write(chunk)
    finally:
        await file.close()

    if total == 0:
        destination.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")

    return {
        "id": upload_id,
        "status": "uploaded",
        "message": "Audio stored locally. Transcription is not connected yet.",
    }
