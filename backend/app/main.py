from pathlib import Path
from uuid import UUID, uuid4

import httpx
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings

settings = get_settings()
app = FastAPI(
    title="BaatCheet API",
    description="Voice-first family connection and memory companion.",
    version="0.2.0",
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
    "video/webm",
    "application/octet-stream",
}
LANGUAGE_CODES = {
    "mr-IN", "hi-IN", "ta-IN", "te-IN", "kn-IN", "bn-IN",
    "gu-IN", "pa-IN", "ml-IN", "od-IN", "en-IN",
}
TRANSCRIPTION_MODES = {"transcribe", "verbatim", "translit", "codemix"}


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "baatcheet-api"}


def find_voice_note(upload_id: str) -> Path:
    try:
        safe_id = str(UUID(upload_id))
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Voice note not found.") from exc

    for suffix in ALLOWED_EXTENSIONS:
        candidate = settings.upload_dir / f"{safe_id}{suffix}"
        if candidate.is_file():
            return candidate
    raise HTTPException(status_code=404, detail="Voice note not found.")


@app.post("/api/voice-notes", status_code=201)
async def upload_voice_note(
    file: UploadFile = File(...),
    consent_confirmed: bool = Form(...),
) -> dict[str, str]:
    """Store a consent-confirmed audio upload locally for development."""
    if not consent_confirmed:
        raise HTTPException(status_code=400, detail="Consent is required before uploading audio.")

    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Unsupported audio file type.")

    if file.content_type and file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(status_code=415, detail="Unsupported content type.")

    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    upload_id = str(uuid4())
    destination = settings.upload_dir / f"{upload_id}{suffix}"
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
        "message": "Audio uploaded. It is ready for transcription.",
    }


@app.post("/api/voice-notes/{upload_id}/transcribe")
async def transcribe_voice_note(
    upload_id: str,
    mode: str = Form("transcribe"),
    language_code: str | None = Form(None),
) -> dict:
    """Transcribe a stored audio note with Sarvam Saaras v4 (REST, <=30 seconds)."""
    if not settings.sarvam_api_key:
        raise HTTPException(
            status_code=503,
            detail="Sarvam API key is not configured. Add SARVAM_API_KEY to your backend .env file.",
        )
    if mode not in TRANSCRIPTION_MODES:
        raise HTTPException(status_code=400, detail="Unsupported transcription mode.")
    if language_code and language_code not in LANGUAGE_CODES:
        raise HTTPException(status_code=400, detail="Unsupported language code.")

    audio_path = find_voice_note(upload_id)
    mime_type = {
        ".wav": "audio/wav",
        ".mp3": "audio/mpeg",
        ".m4a": "audio/mp4",
        ".ogg": "audio/ogg",
        ".webm": "audio/webm",
        ".mp4": "video/mp4",
    }[audio_path.suffix]

    form_data = {"model": "saaras:v4", "mode": mode}
    if language_code:
        form_data["language_code"] = language_code

    try:
        with audio_path.open("rb") as audio_file:
            async with httpx.AsyncClient(timeout=httpx.Timeout(90.0, connect=15.0)) as client:
                response = await client.post(
                    "https://api.sarvam.ai/speech-to-text",
                    headers={"api-subscription-key": settings.sarvam_api_key},
                    data=form_data,
                    files={"file": (audio_path.name, audio_file, mime_type)},
                )
    except httpx.TimeoutException as exc:
        raise HTTPException(status_code=504, detail="Sarvam transcription timed out. Please try again.") from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Could not connect to the Sarvam transcription service.") from exc

    if response.status_code >= 400:
        if response.status_code == 413:
            detail = "This recording may exceed Saaras REST's 30-second limit. Longer recordings require the Batch API."
            raise HTTPException(status_code=422, detail=detail)
        if response.status_code in {401, 403}:
            raise HTTPException(status_code=502, detail="Sarvam rejected the API credentials. Check SARVAM_API_KEY.")
        if response.status_code == 429:
            raise HTTPException(status_code=503, detail="Sarvam rate limit reached. Please try again shortly.")
        raise HTTPException(
            status_code=502,
            detail=f"Sarvam transcription failed (provider status {response.status_code}). Check the audio format and duration.",
        )

    try:
        result = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=502, detail="Sarvam returned an unreadable response.") from exc

    transcript = result.get("transcript")
    if not isinstance(transcript, str) or not transcript.strip():
        raise HTTPException(status_code=502, detail="Sarvam returned an empty transcript.")

    return {
        "upload_id": upload_id,
        "model": "saaras:v4",
        "transcript": transcript,
        "language_code": result.get("language_code"),
        "language_probability": result.get("language_probability"),
        "request_id": result.get("request_id"),
        "mode": mode,
    }
