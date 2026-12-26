# BaatCheet

**Distance shouldn't mean disconnection.**

BaatCheet is an AI-powered, multilingual family connection and memory companion. It helps people stay close to their families across distances by turning voice messages into useful updates, thoughtful conversation starters, translated replies, and memories worth keeping.

## Current MVP

- Consent-confirmed family voice-note upload.
- Saaras v4 speech-to-text transcription.
- Language auto-detection or explicit language selection.
- Original-language transcript display.
- Sarvam 105B Catch-Up Card extraction with transcript evidence and confidence labels.
- Local Family Memory Vault with create, search, edit, delete, and save-reviewed-update workflows.

## Product experience

### Catch Up
Upload or record a family voice note. BaatCheet transcribes it and will turn the conversation into an editable Catch-Up Card with people, events, everyday updates, stories, and contextual questions.

### Talk Back
Write or record a reply in a language you are comfortable with. Translate it into the recipient's preferred language and generate a natural spoken response.

### Remember
Save selected recipes, stories, advice, family moments, and useful excerpts in a searchable local SQLite family archive. Memories can be edited or permanently deleted. This is a single-user development prototype, not production multi-family storage.

## Sarvam AI integrations

| Service | Responsibility | Status |
| --- | --- | --- |
| Saaras v4 | Speech-to-text | Integrated: REST clips up to 30 seconds |
| Sarvam 105B | Extract structured updates and conversation starters | Integrated: transcript-grounded Catch-Up Card |
| Mayura | Translate replies | Integrated: editable conversational translation preview |
| Bulbul | Generate spoken audio | Integrated: MP3 spoken preview with Bulbul v4 Flash |

See the official Sarvam API documentation for current model identifiers, supported languages, request formats, limits, and pricing. All provider calls belong on the backend.

## Local development

See [Local development guide](docs/LOCAL_DEVELOPMENT.md).

## Privacy

Family voice recordings and conversations are sensitive. The current scaffold stores uploads locally for development only. Obtain permission before processing recordings, keep audio private, provide deletion controls, and never commit API credentials.

## Product principle

The goal is not to replace family conversations with AI. It is to help people have more of them.
