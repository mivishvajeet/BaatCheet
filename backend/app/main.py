import base64
import hmac
import json
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal
from uuid import UUID, uuid4

import httpx
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, ValidationError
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
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["*"],
)


class SessionRequest(BaseModel):
    password: str = Field(min_length=1, max_length=256)


@app.post("/api/session")
async def create_session(payload: SessionRequest) -> dict[str, bool]:
    """Verify the shared family access passphrase. The client keeps credentials in memory."""
    configured = settings.family_access_password
    if not configured:
        raise HTTPException(
            status_code=503,
            detail="Family access is not configured. Set BAATCHEET_ACCESS_PASSWORD in backend .env.",
        )
    if not hmac.compare_digest(payload.password, configured):
        raise HTTPException(status_code=401, detail="That family passphrase is not correct.")
    return {"authenticated": True}


@app.middleware("http")
async def protect_family_api(request: Request, call_next):
    """Require the shared family passphrase for every API route except session verification."""
    if request.method != "OPTIONS" and request.url.path.startswith("/api/") and request.url.path != "/api/session":
        configured = settings.family_access_password
        if not configured:
            return JSONResponse(
                status_code=503,
                content={"detail": "Family access is not configured. Set BAATCHEET_ACCESS_PASSWORD in backend .env."},
            )
        expected = "Basic " + base64.b64encode(
            f"family:{configured}".encode("utf-8")
        ).decode("ascii")
        supplied = request.headers.get("authorization", "")
        if not hmac.compare_digest(supplied, expected):
            return JSONResponse(
                status_code=401,
                content={"detail": "Enter your family passphrase to continue."},
                headers={
                    "WWW-Authenticate": "Basic",
                    "Access-Control-Allow-Origin": settings.frontend_origin,
                    "Access-Control-Allow-Credentials": "true",
                    "Vary": "Origin",
                },
            )
    return await call_next(request)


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


class CatchUpRequest(BaseModel):
    transcript: str = Field(min_length=10, max_length=12000)
    language_code: str | None = None


class CatchUpUpdate(BaseModel):
    category: Literal["family_update", "person", "event", "health_mention", "work_or_study", "story", "other"]
    title: str = Field(min_length=1, max_length=120)
    detail: str = Field(min_length=1, max_length=500)
    people: list[str] = Field(default_factory=list, max_length=8)
    evidence: str = Field(min_length=1, max_length=240)
    confidence: Literal["high", "medium", "low"]
    uncertainty: str | None = Field(default=None, max_length=240)


class CatchUpCard(BaseModel):
    summary: str = Field(min_length=1, max_length=500)
    updates: list[CatchUpUpdate] = Field(default_factory=list, max_length=12)
    stories: list[str] = Field(default_factory=list, max_length=6)
    conversation_starters: list[str] = Field(default_factory=list, max_length=6)
    language_code: str | None = None


@app.post("/api/catch-up-card", response_model=CatchUpCard)
async def create_catch_up_card(payload: CatchUpRequest) -> CatchUpCard:
    """Extract transcript-grounded family updates using Sarvam 105B."""
    if not settings.sarvam_api_key:
        raise HTTPException(
            status_code=503,
            detail="Sarvam API key is not configured. Add SARVAM_API_KEY to your backend .env file.",
        )

    system_prompt = (
        "You create a careful family catch-up card from a voice-note transcript. "
        "Return only a JSON object with keys: summary, updates, stories, "
        "conversation_starters, language_code. Each update must contain category, "
        "title, detail, people, evidence, confidence, and uncertainty. "
        "Use only facts explicitly present in the transcript. Never guess names, "
        "relationships, dates, locations, causes, or outcomes. The evidence field "
        "must be a short exact quote copied from the transcript that supports the item. "
        "If an item is unclear, lower confidence and explain uncertainty. Omit it if "
        "there is no supporting evidence. Do not turn health mentions into diagnoses, "
        "medical advice, or clinical conclusions; label them health_mention and report "
        "only what the speaker said. Do not invent a story or conversation starter "
        "that assumes an unmentioned fact. Conversation starters should be gentle, "
        "open-ended questions based only on topics in the transcript. Preserve the "
        "transcript's language for names and culturally specific terms. "
        "If nothing useful can be extracted, return empty arrays and a brief summary."
    )
    user_prompt = (
        f"Transcript language: {payload.language_code or 'not specified'}\n"
        "Extract a concise, faithful catch-up card from this transcript:\n\n"
        f"{payload.transcript}"
    )
    request_body = {
        "model": "sarvam-105b",
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": 0.2,
        "max_tokens": 1800,
        "response_format": {"type": "json_object"},
    }

    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(90.0, connect=15.0)) as client:
            response = await client.post(
                "https://api.sarvam.ai/v2/chat/completions",
                headers={
                    "api-subscription-key": settings.sarvam_api_key,
                    "Content-Type": "application/json",
                },
                json=request_body,
            )
    except httpx.TimeoutException as exc:
        raise HTTPException(status_code=504, detail="Catch-up extraction timed out. Please try again.") from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Could not connect to Sarvam 105B.") from exc

    if response.status_code >= 400:
        if response.status_code in {401, 403}:
            detail = "Sarvam rejected the API credentials. Check SARVAM_API_KEY."
        elif response.status_code == 429:
            detail = "Sarvam rate limit reached. Please try again shortly."
        else:
            detail = f"Sarvam 105B extraction failed (provider status {response.status_code})."
        raise HTTPException(status_code=502, detail=detail)

    try:
        provider_result = response.json()
        raw_content = provider_result["choices"][0]["message"]["content"]
        parsed = json.loads(raw_content)
        parsed.setdefault("language_code", payload.language_code)
        card = CatchUpCard.model_validate(parsed)
    except (ValueError, KeyError, IndexError, TypeError, ValidationError) as exc:
        raise HTTPException(
            status_code=502,
            detail="Sarvam returned a catch-up card that did not pass validation. Please retry.",
        ) from exc

    unsupported_items = [
        item.title for item in card.updates
        if item.evidence not in payload.transcript
    ]
    if unsupported_items:
        raise HTTPException(
            status_code=502,
            detail="Sarvam returned an update whose evidence could not be verified against the transcript. Please retry.",
        )

    return card


SUPPORTED_TALK_LANGUAGES = {
    "bn-IN", "en-IN", "gu-IN", "hi-IN", "kn-IN", "ml-IN",
    "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN",
}


class TranslateReplyRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1000)
    source_language_code: str = Field(default="auto", max_length=10)
    target_language_code: str = Field(min_length=5, max_length=10)
    mode: Literal["formal", "modern-colloquial", "classic-colloquial", "code-mixed"] = "modern-colloquial"
    output_script: Literal["fully-native", "roman", "spoken-form-in-native"] = "fully-native"
    numerals_format: Literal["international", "native"] = "international"
    speaker_gender: Literal["Male", "Female"] | None = None


class SpeakReplyRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2500)
    language_code: str = Field(min_length=5, max_length=10)
    speaker: str = Field(default="shubh_enhi_ads", min_length=3, max_length=80)


@app.post("/api/talk-back/translate")
async def translate_reply(payload: TranslateReplyRequest):
    """Translate a user-approved reply with Mayura v1."""
    if not settings.sarvam_api_key:
        raise HTTPException(status_code=503, detail="Sarvam API key is not configured.")

    if payload.target_language_code not in SUPPORTED_TALK_LANGUAGES:
        raise HTTPException(status_code=422, detail="Mayura does not support the selected target language.")
    if payload.source_language_code != "auto" and payload.source_language_code not in SUPPORTED_TALK_LANGUAGES:
        raise HTTPException(status_code=422, detail="Mayura does not support the selected source language.")
    if payload.source_language_code == payload.target_language_code:
        raise HTTPException(status_code=422, detail="Choose a different target language from the source language.")

    body = {
        "input": payload.text,
        "source_language_code": payload.source_language_code,
        "target_language_code": payload.target_language_code,
        "model": "mayura:v1",
        "mode": payload.mode,
        "output_script": payload.output_script,
        "numerals_format": payload.numerals_format,
    }
    if payload.speaker_gender:
        body["speaker_gender"] = payload.speaker_gender

    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(45.0, connect=15.0)) as client:
            response = await client.post(
                "https://api.sarvam.ai/translate",
                headers={
                    "api-subscription-key": settings.sarvam_api_key,
                    "Content-Type": "application/json",
                },
                json=body,
            )
    except httpx.TimeoutException as exc:
        raise HTTPException(status_code=504, detail="Translation timed out. Please try again.") from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Could not connect to Mayura.") from exc

    if response.status_code >= 400:
        if response.status_code in {401, 403}:
            detail = "Sarvam rejected the API credentials. Check SARVAM_API_KEY."
        elif response.status_code == 429:
            detail = "Sarvam rate limit reached. Please try again shortly."
        else:
            detail = f"Mayura translation failed (provider status {response.status_code})."
        raise HTTPException(status_code=502, detail=detail)

    try:
        result = response.json()
        translated_text = result.get("translated_text")
        if not isinstance(translated_text, str) or not translated_text.strip():
            raise ValueError("Missing translated_text")
    except (ValueError, TypeError) as exc:
        raise HTTPException(status_code=502, detail="Mayura returned an invalid translation response.") from exc

    return {
        "model": "mayura:v1",
        "translated_text": translated_text,
        "source_language_code": result.get("source_language_code", payload.source_language_code),
        "target_language_code": payload.target_language_code,
        "request_id": result.get("request_id"),
    }


@app.post("/api/talk-back/speak")
async def speak_reply(payload: SpeakReplyRequest):
    """Generate a preview audio file with Bulbul v4 Flash."""
    if not settings.sarvam_api_key:
        raise HTTPException(status_code=503, detail="Sarvam API key is not configured.")
    if payload.language_code not in SUPPORTED_TALK_LANGUAGES:
        raise HTTPException(status_code=422, detail="Bulbul does not support the selected language.")

    body = {
        "text": payload.text,
        "language_code": payload.language_code,
        "model": "bulbul:v4-flash",
        "speaker": payload.speaker,
        "output_audio_codec": "mp3",
        "speech_sample_rate": 22050,
    }

    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(90.0, connect=15.0)) as client:
            response = await client.post(
                "https://api.sarvam.ai/text-to-speech",
                headers={
                    "api-subscription-key": settings.sarvam_api_key,
                    "Content-Type": "application/json",
                },
                json=body,
            )
    except httpx.TimeoutException as exc:
        raise HTTPException(status_code=504, detail="Speech generation timed out. Please try again.") from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Could not connect to Bulbul.") from exc

    if response.status_code >= 400:
        if response.status_code in {401, 403}:
            detail = "Sarvam rejected the API credentials. Check SARVAM_API_KEY."
        elif response.status_code == 429:
            detail = "Sarvam rate limit reached. Please try again shortly."
        else:
            detail = f"Bulbul speech generation failed (provider status {response.status_code})."
        raise HTTPException(status_code=502, detail=detail)

    try:
        result = response.json()
        audio_chunks = result.get("audios")
        if not isinstance(audio_chunks, list) or not audio_chunks or not isinstance(audio_chunks[0], str):
            raise ValueError("Missing audio payload")
    except (ValueError, TypeError) as exc:
        raise HTTPException(status_code=502, detail="Bulbul returned an invalid audio response.") from exc

    return {
        "model": "bulbul:v4-flash",
        "audio_base64": audio_chunks[0],
        "audio_mime_type": "audio/mpeg",
        "request_id": result.get("request_id"),
    }


# Family Memory Vault (local development storage; not multi-user storage).

MEMORY_DB_PATH = Path("backend/storage/baatcheet.db")
MEMORY_CATEGORIES = {
    "story", "recipe", "advice", "family_update", "milestone", "tradition", "other"
}


@contextmanager
def memory_connection() -> Iterator[sqlite3.Connection]:
    MEMORY_DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(MEMORY_DB_PATH)
    connection.row_factory = sqlite3.Row
    try:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS family_memories (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                content TEXT NOT NULL,
                category TEXT NOT NULL,
                people_json TEXT NOT NULL DEFAULT '[]',
                source_excerpt TEXT,
                language_code TEXT,
                source_upload_id TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        yield connection
        connection.commit()
    finally:
        connection.close()


class MemoryCreate(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    content: str = Field(min_length=1, max_length=4000)
    category: str = Field(default="family_update", max_length=32)
    people: list[str] = Field(default_factory=list, max_length=12)
    source_excerpt: str | None = Field(default=None, max_length=1000)
    language_code: str | None = Field(default=None, max_length=10)
    source_upload_id: str | None = Field(default=None, max_length=64)


class MemoryUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=120)
    content: str | None = Field(default=None, min_length=1, max_length=4000)
    category: str | None = Field(default=None, max_length=32)
    people: list[str] | None = Field(default=None, max_length=12)
    source_excerpt: str | None = Field(default=None, max_length=1000)


def serialize_memory(row: sqlite3.Row) -> dict:
    item = dict(row)
    item["people"] = json.loads(item.pop("people_json"))
    return item


@app.post("/api/memories", status_code=201)
async def create_memory(payload: MemoryCreate) -> dict:
    """Save a reviewed family memory to the local development vault."""
    if payload.category not in MEMORY_CATEGORIES:
        raise HTTPException(status_code=422, detail="Choose a supported memory category.")
    now = datetime.now(timezone.utc).isoformat()
    memory_id = str(uuid4())
    with memory_connection() as connection:
        connection.execute(
            """
            INSERT INTO family_memories
            (id, title, content, category, people_json, source_excerpt,
             language_code, source_upload_id, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                memory_id, payload.title.strip(), payload.content.strip(),
                payload.category, json.dumps(payload.people), payload.source_excerpt,
                payload.language_code, payload.source_upload_id, now, now,
            ),
        )
        row = connection.execute(
            "SELECT * FROM family_memories WHERE id = ?", (memory_id,)
        ).fetchone()
    return serialize_memory(row)


@app.get("/api/memories")
async def list_memories(q: str | None = None, category: str | None = None) -> dict:
    """Search the local memory vault by title, content, people, or category."""
    if category and category not in MEMORY_CATEGORIES:
        raise HTTPException(status_code=422, detail="Unsupported memory category.")
    sql = "SELECT * FROM family_memories WHERE 1 = 1"
    params: list[str] = []
    if category:
        sql += " AND category = ?"
        params.append(category)
    if q and q.strip():
        term = f"%{q.strip()}%"
        sql += " AND (title LIKE ? OR content LIKE ? OR people_json LIKE ? OR source_excerpt LIKE ?)"
        params.extend([term, term, term, term])
    sql += " ORDER BY created_at DESC LIMIT 100"
    with memory_connection() as connection:
        rows = connection.execute(sql, params).fetchall()
    return {"items": [serialize_memory(row) for row in rows]}


@app.patch("/api/memories/{memory_id}")
async def update_memory(memory_id: str, payload: MemoryUpdate) -> dict:
    """Edit a saved memory."""
    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=400, detail="No changes were provided.")
    if "category" in changes and changes["category"] not in MEMORY_CATEGORIES:
        raise HTTPException(status_code=422, detail="Choose a supported memory category.")
    if "people" in changes:
        changes["people_json"] = json.dumps(changes.pop("people"))
    if "title" in changes and changes["title"] is not None:
        changes["title"] = changes["title"].strip()
    if "content" in changes and changes["content"] is not None:
        changes["content"] = changes["content"].strip()
    changes["updated_at"] = datetime.now(timezone.utc).isoformat()
    assignments = ", ".join(f"{column} = ?" for column in changes)
    values = list(changes.values()) + [memory_id]
    with memory_connection() as connection:
        cursor = connection.execute(
            f"UPDATE family_memories SET {assignments} WHERE id = ?", values
        )
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Memory not found.")
        row = connection.execute(
            "SELECT * FROM family_memories WHERE id = ?", (memory_id,)
        ).fetchone()
    return serialize_memory(row)


@app.delete("/api/memories/{memory_id}", status_code=204)
async def delete_memory(memory_id: str) -> None:
    """Permanently delete one saved memory from the local vault."""
    with memory_connection() as connection:
        cursor = connection.execute(
            "DELETE FROM family_memories WHERE id = ?", (memory_id,)
        )
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Memory not found.")
