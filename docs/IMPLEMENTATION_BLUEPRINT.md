# BaatCheet — Implementation Blueprint

This document turns the product vision into a buildable MVP. It is a planning artifact; it does not imply that the listed features are already implemented.

## MVP acceptance checklist

### A. Project foundation
- [ ] Frontend and backend start independently in local development.
- [ ] Configuration is loaded from environment variables.
- [ ] `.env` and secret files are excluded from version control.
- [ ] `.env.example` documents required variable names without real credentials.
- [ ] Health endpoint reports application readiness without leaking secrets.

### B. Voice note intake
- [ ] User can upload an allowed audio format.
- [ ] User can record audio in a supported browser.
- [ ] UI displays upload and processing states.
- [ ] Backend validates MIME type, extension, and file size.
- [ ] User confirms they have permission to share the recording.

### C. Transcription
- [ ] Backend calls Saaras using the current official API contract.
- [ ] Original transcript and detected/selected language are retained.
- [ ] Errors, unsupported formats, empty transcripts, and timeouts are handled.
- [ ] User can correct the transcript before memory extraction.

### D. Catch-Up Card
- [ ] Sarvam 105B receives the transcript and a constrained extraction instruction.
- [ ] Output follows a validated JSON schema.
- [ ] Each detail has a transcript-grounded explanation or excerpt where feasible.
- [ ] Uncertain details are marked uncertain, not stated as facts.
- [ ] User can edit, dismiss, or save each item.
- [ ] Conversation starters are contextual and non-intrusive.

Suggested data shape:

```json
{
  "updates": [
    {
      "category": "family | event | everyday | story | health_mention | other",
      "text": "A concise statement grounded in the transcript",
      "evidence": "A short supporting transcript excerpt",
      "confidence": "high | medium | low"
    }
  ],
  "people_mentioned": [],
  "upcoming_events": [],
  "conversation_starters": []
}
```

Do not infer diagnoses, urgency, or treatment from a health mention. Preserve what the speaker actually reported.

### E. Reply translation and audio
- [ ] User can type a reply.
- [ ] Mayura translates into the selected recipient language.
- [ ] User sees and can edit the translation before audio generation.
- [ ] Bulbul generates audio using a currently supported language and voice.
- [ ] User can play, replay, and download the generated audio.
- [ ] The UI clearly distinguishes generated speech from the original recording.

### F. Memories
- [ ] User can explicitly save a transcript excerpt or reviewed Catch-Up Card item.
- [ ] Saved item records speaker, date, source recording reference, and language where available.
- [ ] User can search, edit, and delete saved memories.
- [ ] Saving is a deliberate user action, not automatic extraction.

## Suggested API surface

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/health` | Readiness check |
| POST | `/api/voice-notes` | Upload a voice note |
| POST | `/api/voice-notes/{id}/transcribe` | Transcribe an uploaded note |
| POST | `/api/voice-notes/{id}/extract` | Generate a Catch-Up Card |
| GET | `/api/voice-notes/{id}` | Retrieve note and processing status |
| POST | `/api/replies/translate` | Translate a reply |
| POST | `/api/replies/speech` | Generate spoken audio |
| GET | `/api/memories` | List/search saved memories |
| POST | `/api/memories` | Save a reviewed memory |
| PATCH | `/api/memories/{id}` | Edit a memory |
| DELETE | `/api/memories/{id}` | Delete a memory |

Adapt routes as the implementation evolves. Validate inputs and enforce access control on every resource.

## Suggested data entities

- **FamilyMember:** display name, preferred language, relationship label (optional).
- **VoiceNote:** owner, family member, private storage reference, original language, transcript, processing status, timestamps.
- **MemoryItem:** owner, source voice note, category, text, evidence excerpt, confidence, reviewed status.
- **Reply:** owner, recipient, original text, target language, translated text, generated audio reference.
- **FamilyStory:** owner, title, content, source reference, tags, created timestamp.

Use ownership checks so one user's family data cannot be accessed by another user.

## Suggested implementation order

1. Inspect the repository and agree on the framework and directory layout.
2. Add configuration, health endpoint, and minimal frontend shell.
3. Implement secure voice upload and audio playback.
4. Integrate transcription and test it with a real sample recording.
5. Add structured extraction and editable Catch-Up Cards.
6. Integrate translation and speech generation.
7. Add explicit memory saving and deletion.
8. Add tests, responsive polish, and deployment documentation.

## Definition of done

The MVP is done when a real recording can move through transcription, structured extraction, reviewed memory, translation, and generated speech without mock responses. Include tests for successful requests, invalid uploads, provider failures, and deletion.

## Demo narrative

1. Upload a short, consented family voice note.
2. Show the original transcript.
3. Reveal the Catch-Up Card with grounded updates.
4. Choose a contextual conversation starter.
5. Write a reply in English.
6. Translate it into the family member's language.
7. Play the Bulbul-generated audio.
8. End with the message: “Technology should not replace family conversations. It should help us have more of them.”
