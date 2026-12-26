# BaatCheet — Implementation Blueprint

This document describes the intended MVP. Items marked as planned are not implemented until verified in the running application.

## Implemented foundation

- React + TypeScript + Vite frontend.
- FastAPI backend.
- Consent-confirmed local audio upload.
- Saaras v4 REST transcription for short recordings.
- Language auto-detection or supported language selection.
- Original-language transcript display.
- Local SQLite Family Memory Vault with manual entry and reviewed Catch-Up Card saving, search, edit, and delete.
- Sarvam 105B Catch-Up Card extraction with transcript evidence, confidence labels, and uncertainty notes.

## Remaining MVP acceptance checklist

### Catch-Up Card — Sarvam 105B
- [x] Extract family updates, people, events, stories, and conversation starters from a reviewed transcript.
- [x] Validate model output against Pydantic models after JSON-mode generation.
- [x] Require a short transcript evidence quote for each extracted update.
- [x] Mark confidence and uncertainty; instruct the model not to invent details.
- [ ] Let users edit, dismiss, and save extracted items.
- [x] Do not infer diagnoses or medical advice from health mentions.

### Reply translation — Mayura
- [x] User can type a reply.
- [x] Translate into a selected recipient language with conversational style.
- [x] Show editable translated text before audio generation.

### Speech generation — Bulbul
- [x] Generate audio from the user-approved edited translation.
- [x] Provide MP3 playback and download.
- [x] Label the output as a generated spoken preview, distinct from original recordings.

### Family memories
- [x] Save reviewed Catch-Up Card items and manually written family memories.
- [x] Search, edit, and delete saved memories.
- [x] Track people, date, source excerpt, source recording reference, and language.
- [ ] Add authentication and family-level ownership before multi-user or remote deployment.

## Saaras integration notes

- Endpoint: POST https://api.sarvam.ai/speech-to-text
- Model: saaras:v4
- Authentication header: api-subscription-key
- Content type: multipart/form-data
- REST audio duration limit: 30 seconds
- Mode: transcribe by default; verbatim, translit, and codemix are also supported.
- Language can be auto-detected or specified using a supported BCP-47 language code.

Longer recordings require Sarvam Batch API and a separate asynchronous job workflow.

## Planned architecture

- Frontend: React, TypeScript, responsive mobile-first UI.
- Backend: Python and FastAPI.
- Database: PostgreSQL.
- AI services: Saaras, Sarvam 105B, Mayura, Bulbul.
- Audio storage: private object storage in production.
- Secrets: backend environment variables only.

## Privacy and security requirements

- Ask for permission before processing recordings.
- Never record calls without the consent of everyone involved.
- Keep audio, transcripts, and memories private by default.
- Provide deletion controls and retention limits.
- Validate uploads and enforce ownership checks.
- Avoid public or long-lived audio URLs.
- Minimise retention of raw recordings.
