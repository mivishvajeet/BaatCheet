# BaatCheet

**Distance shouldn't mean disconnection.**

BaatCheet is an AI-powered, multilingual family connection and memory companion. It helps people stay close to their families across distances by turning voice messages into useful updates, thoughtful conversation starters, translated replies, and memories worth keeping.

## The problem

When people live away from home, staying connected can become difficult. They may postpone calls, struggle to find a conversation starter, or miss details from earlier conversations. Family members may also prefer speaking in a regional language rather than typing or using another language.

BaatCheet uses voice-first interactions and Indian-language AI to make those conversations easier and more meaningful.

## Product experience

### 1. Catch Up
Upload or record a family voice note. BaatCheet transcribes it and turns the conversation into an editable Catch-Up Card with:
- People and events mentioned
- Everyday family updates
- Upcoming occasions
- Memorable stories or advice
- Contextual questions to ask next time

### 2. Talk Back
Write or record a reply in a language you are comfortable with. Translate it into the recipient's preferred language, preview the result, and generate a natural spoken response.

### 3. Remember
Save selected recipes, stories, advice, family moments, and useful excerpts in a private, searchable family archive.

## Sarvam AI integrations

| Service | Intended responsibility |
| --- | --- |
| Saaras | Speech-to-text for incoming voice notes |
| Sarvam 105B | Extract structured updates and generate contextual conversation starters |
| Mayura | Translate replies into the recipient's language |
| Bulbul | Generate spoken audio from translated replies |

Use the official Sarvam documentation to verify current model identifiers, supported languages, API request formats, limits, and pricing before implementation. Keep all API calls on the backend.

## MVP workflow

1. Select a family member and their preferred language.
2. Upload or record a voice note, with the speaker's consent.
3. Transcribe the recording and display the original transcript.
4. Extract a Catch-Up Card and contextual conversation starters.
5. Let the user review, edit, and save the extracted details.
6. Write or record a reply.
7. Translate the reply and generate audio.
8. Play the generated response and optionally save the conversation.

The priority is one reliable end-to-end workflow, not a large collection of disconnected features.

## Suggested architecture

- **Frontend:** React, TypeScript, responsive mobile-first UI
- **Backend:** Python and FastAPI
- **Database:** PostgreSQL
- **AI services:** Sarvam Saaras, Sarvam 105B, Mayura, and Bulbul
- **Audio storage:** Private object storage or a secure local development store
- **Configuration:** Environment variables; never expose API keys to the browser

A suggested backend structure:

```text
backend/
  app/
    main.py
    config.py
    api/
      voice.py
      memories.py
      replies.py
    services/
      saaras.py
      memory_extractor.py
      mayura.py
      bulbul.py
    models/
    database/
  tests/
  requirements.txt

frontend/
  src/
    components/
    pages/
    services/
    types/
  package.json

.env.example
.gitignore
README.md
```

This is a proposed structure, not a claim that these modules have already been implemented.

## Product and design principles

- Voice-first, simple, and comfortable for everyday use.
- Warm editorial visual direction rather than a generic AI dashboard.
- Mobile-first layout with accessible controls and clear playback states.
- Make transcripts and extracted memories editable.
- Preserve the original transcript alongside AI-generated summaries.
- Clearly distinguish what a speaker said from model interpretation.
- Never invent facts, relationships, events, or medical conclusions.
- Use natural, conversational translations instead of unnecessarily formal language.

## Privacy and safety

Family voice recordings and conversations are sensitive. The implementation should:
- Ask for permission before processing recordings.
- Never record calls without the consent of everyone involved.
- Keep audio, transcripts, and memories private by default.
- Provide clear deletion controls.
- Validate upload formats and file sizes.
- Avoid public or long-lived audio URLs.
- Store API credentials only in backend environment variables.
- Minimise retention of raw recordings.
- Avoid treating extracted health mentions as diagnoses or medical advice.

## Development roadmap

### Phase 1 — Core MVP
- Project scaffolding and configuration
- Family member profile and language preference
- Voice upload and recording
- Saaras transcription
- Catch-Up Card generation
- Conversation starters

### Phase 2 — Voice replies
- Mayura translation
- Bulbul speech generation
- Audio preview and playback
- End-to-end error handling

### Phase 3 — Family memories
- Save and edit selected memories
- Search and browse the archive
- Conversation history
- Important family occasions

### Phase 4 — Quality and release
- Responsive and accessible UI
- Automated tests for core workflows
- Security and privacy review
- Deployment configuration
- Demo flow and documentation

## Success criteria

A user can upload a family voice note, see its transcript, receive an accurate and editable Catch-Up Card, get relevant conversation starters, translate a reply, and listen to the generated audio.

**The goal is not to replace family conversations with AI. It is to help people have more of them.**
