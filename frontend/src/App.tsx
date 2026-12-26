import { useRef, useState, type FormEvent } from "react";
import FamilyMemoryVault from "./FamilyMemoryVault";
import { AudioLines, Heart, Languages, Mic, UploadCloud, Waves } from "lucide-react";

const API_URL = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000";

type UploadResult = { id: string; status: string; message: string };
type CatchUpUpdate = {
  category: string;
  title: string;
  detail: string;
  people: string[];
  evidence: string;
  confidence: "high" | "medium" | "low";
  uncertainty?: string | null;
};
type CatchUpCard = {
  summary: string;
  updates: CatchUpUpdate[];
  stories: string[];
  conversation_starters: string[];
  language_code?: string | null;
};
type TranslationResult = {
  translated_text: string;
  source_language_code?: string;
  target_language_code: string;
  request_id?: string;
};
type SpeechResult = {
  audio_base64: string;
  audio_mime_type: string;
  request_id?: string;
};
type TranscriptResult = {
  upload_id: string;
  model: string;
  transcript: string;
  language_code?: string;
  language_probability?: number;
  request_id?: string;
  mode: string;
};

const LANGUAGES = [
  { label: "Auto-detect language", value: "" },
  { label: "Marathi", value: "mr-IN" },
  { label: "Hindi", value: "hi-IN" },
  { label: "Tamil", value: "ta-IN" },
  { label: "Telugu", value: "te-IN" },
  { label: "Kannada", value: "kn-IN" },
  { label: "Bengali", value: "bn-IN" },
  { label: "Gujarati", value: "gu-IN" },
  { label: "Punjabi", value: "pa-IN" },
  { label: "Malayalam", value: "ml-IN" },
  { label: "Odia", value: "od-IN" },
  { label: "English", value: "en-IN" },
];

export default function App() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [familyPassword, setFamilyPassword] = useState("");
  const [authorization, setAuthorization] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");

  async function unlockFamilySpace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!familyPassword) return;
    setAuthBusy(true);
    setAuthError("");
    try {
      const response = await fetch(`${API_URL}/api/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: familyPassword }),
      });
      const payload = await response.json() as { authenticated?: boolean; detail?: string };
      if (!response.ok || !payload.authenticated) throw new Error(payload.detail ?? "Could not unlock Family Space.");
      setAuthorization(`Basic ${btoa(`family:${familyPassword}`)}`);
      setFamilyPassword("");
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Could not unlock Family Space.");
    } finally {
      setAuthBusy(false);
    }
  }

  function lockFamilySpace() {
    setAuthorization("");
    setFile(null);
    setUploadId("");
    setTranscript(null);
    setCatchUpCard(null);
    setReplyText("");
    setTranslatedText("");
    setAudioDataUrl("");
  }

  function apiFetch(input: RequestInfo | URL, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("Authorization", authorization);
    return fetch(input, { ...init, headers });
  }
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [language, setLanguage] = useState("");
  const [uploadId, setUploadId] = useState("");
  const [transcript, setTranscript] = useState<TranscriptResult | null>(null);
  const [catchUpCard, setCatchUpCard] = useState<CatchUpCard | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyAction, setBusyAction] = useState<"upload" | "transcribe" | "translate" | "speak" | null>(null);
  const [replyText, setReplyText] = useState("");
  const [sourceLanguage, setSourceLanguage] = useState("en-IN");
  const [targetLanguage, setTargetLanguage] = useState("mr-IN");
  const [translatedText, setTranslatedText] = useState("");
  const [audioDataUrl, setAudioDataUrl] = useState("");
  const [translationRequestId, setTranslationRequestId] = useState("");
  const [speechRequestId, setSpeechRequestId] = useState("");
  const [notice, setNotice] = useState("");

  async function uploadVoiceNote() {
    if (!file || !consent) return;
    setBusy(true);
    setBusyAction("upload");
    setNotice("");
    setTranscript(null);
    setCatchUpCard(null);
    setUploadId("");
    const body = new FormData();
    body.append("file", file);
    body.append("consent_confirmed", "true");

    try {
      const response = await fetch(\`\${API_URL}/api/voice-notes\`, { method: "POST", body });
      const payload = await response.json() as UploadResult | { detail?: string };
      if (!response.ok) throw new Error("detail" in payload ? payload.detail : "Upload failed.");
      setUploadId((payload as UploadResult).id);
      setNotice("Voice note uploaded. It is ready to transcribe.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not upload the voice note.");
    } finally {
      setBusy(false);
      setBusyAction(null);
    }
  }

  async function transcribeVoiceNote() {
    if (!uploadId) return;
    setBusy(true);
    setBusyAction("transcribe");
    setNotice("");
    const body = new FormData();
    body.append("mode", "transcribe");
    if (language) body.append("language_code", language);

    try {
      const response = await fetch(\`\${API_URL}/api/voice-notes/\${uploadId}/transcribe\`, {
        method: "POST",
        body,
      });
      const payload = await response.json() as TranscriptResult | { detail?: string };
      if (!response.ok) throw new Error("detail" in payload ? payload.detail : "Transcription failed.");
      setTranscript(payload as TranscriptResult);
      setCatchUpCard(null);
      setNotice("Your voice note has been transcribed.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not transcribe the voice note.");
    } finally {
      setBusy(false);
      setBusyAction(null);
    }
  }

  async function createCatchUpCard() {
    if (!transcript) return;
    setBusy(true);
    setBusyAction("transcribe");
    setNotice("");
    try {
      const response = await apiFetch(`${API_URL}/api/catch-up-card`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript: transcript.transcript,
          language_code: transcript.language_code ?? language ?? null,
        }),
      });
      const payload = await response.json() as CatchUpCard | { detail?: string };
      if (!response.ok) throw new Error("detail" in payload ? payload.detail : "Could not create catch-up card.");
      setCatchUpCard(payload as CatchUpCard);
      setNotice("Your catch-up card is ready. Review it before sharing or saving.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not create the catch-up card.");
    } finally {
      setBusy(false);
      setBusyAction(null);
    }
  }

  async function translateReply() {
    if (!replyText.trim()) return;
    setBusy(true);
    setBusyAction("translate");
    setNotice("");
    setAudioDataUrl("");
    try {
      const response = await apiFetch(`${API_URL}/api/talk-back/translate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: replyText.trim(),
          source_language_code: sourceLanguage,
          target_language_code: targetLanguage,
          mode: "modern-colloquial",
          output_script: "fully-native",
          numerals_format: "international",
        }),
      });
      const payload = await response.json() as TranslationResult | { detail?: string };
      if (!response.ok) throw new Error("detail" in payload ? payload.detail : "Could not translate your reply.");
      const result = payload as TranslationResult;
      setTranslatedText(result.translated_text);
      setTranslationRequestId(result.request_id ?? "");
      setSpeechRequestId("");
      setNotice("Translation ready. Review and edit it before generating speech.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not translate your reply.");
    } finally {
      setBusy(false);
      setBusyAction(null);
    }
  }

  async function generateReplyAudio() {
    if (!translatedText.trim()) return;
    setBusy(true);
    setBusyAction("speak");
    setNotice("");
    try {
      const response = await apiFetch(`${API_URL}/api/talk-back/speak`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: translatedText.trim(),
          language_code: targetLanguage,
          speaker: "shubh_enhi_ads",
        }),
      });
      const payload = await response.json() as SpeechResult | { detail?: string };
      if (!response.ok) throw new Error("detail" in payload ? payload.detail : "Could not generate speech.");
      const result = payload as SpeechResult;
      setAudioDataUrl(`data:${result.audio_mime_type};base64,${result.audio_base64}`);
      setSpeechRequestId(result.request_id ?? "");
      setNotice("Your spoken reply is ready.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not generate speech.");
    } finally {
      setBusy(false);
      setBusyAction(null);
    }
  }

  return (
    <main className="page-shell">
      <nav className="topbar">
        <a className="brand" href="/" aria-label="BaatCheet home">
          <span className="brand-mark"><Waves size={19} /></span>
          <span>BaatCheet</span>
        </a>
        <span className="top-note"><span className="status-dot" /> A little closer to home</span>
      </nav>

      {!authorization ? (
        <section className="family-lock" aria-labelledby="family-lock-title">
          <span className="round-icon"><Heart size={20} /></span>
          <p className="eyebrow">A PRIVATE PLACE FOR YOUR PEOPLE</p>
          <h2 id="family-lock-title">Welcome to your Family Space</h2>
          <p>Your family passphrase keeps this shared space private on this device.</p>
          <form onSubmit={unlockFamilySpace}>
            <label className="talkback-label" htmlFor="family-passphrase">Family passphrase</label>
            <input id="family-passphrase" className="memory-input" type="password" autoComplete="current-password" value={familyPassword} onChange={(event) => setFamilyPassword(event.target.value)} placeholder="Enter your family passphrase" required />
            <button className="primary-button" type="submit" disabled={authBusy || !familyPassword}>{authBusy ? "Unlocking..." : "Unlock Family Space"}</button>
          </form>
          {authError && <p className="notice" role="alert">{authError}</p>}
          <p className="memory-privacy">This prototype uses one shared family passphrase, not individual member accounts. Use HTTPS outside localhost.</p>
        </section>
      ) : (
      <>
      <div className="family-session-bar"><span><span className="status-dot" /> Family Space unlocked</span><button className="text-button" type="button" onClick={lockFamilySpace}>Lock space</button></div>
      <section className="hero">
        <p className="eyebrow">FAMILY, IN EVERY VOICE</p>
        <h1>Distance shouldn't<br /><em>mean disconnection.</em></h1>
        <p className="intro">A voice note from home can hold a hundred little things. Start with one, and we'll help you catch up.</p>
      </section>

      <section className="workspace" aria-labelledby="catchup-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">YOUR FAMILY, YOUR STORIES</p>
            <h2 id="catchup-title">Start with a voice note</h2>
          </div>
          <span className="round-icon"><Heart size={18} /></span>
        </div>

        <button className="upload-zone" onClick={() => inputRef.current?.click()} type="button">
          <span className="upload-icon"><UploadCloud size={23} /></span>
          <strong>{file ? file.name : "Choose a voice note"}</strong>
          <span>{file ? "Choose a different recording" : "Upload an audio recording from someone at home"}</span>
          <span className="file-types">MP3 · WAV · M4A · OGG · WEBM · Up to 20 MB</span>
        </button>
        <input
          ref={inputRef}
          className="visually-hidden"
          type="file"
          accept=".wav,.mp3,.m4a,.ogg,.webm,.mp4,audio/*"
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            setUploadId("");
            setTranscript(null);
            setCatchUpCard(null);
            setNotice("");
          }}
        />

        {file && (
          <div className="selected-file">
            <AudioLines size={18} />
            <span>{file.name}</span>
            <span>{(file.size / (1024 * 1024)).toFixed(1)} MB</span>
          </div>
        )}

        <label className="language-field">
          <span><Languages size={15} /> Spoken language</span>
          <select value={language} onChange={(event) => setLanguage(event.target.value)}>
            {LANGUAGES.map((item) => <option key={item.value || "auto"} value={item.value}>{item.label}</option>)}
          </select>
        </label>

        <label className="consent">
          <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
          <span>I have permission from the person who shared this recording to upload and process it.</span>
        </label>

        <button className="primary-button" disabled={!file || !consent || busy} onClick={uploadVoiceNote} type="button">
          <UploadCloud size={17} /> {busy && busyAction === "upload" ? "Uploading..." : "Upload voice note"}
        </button>

        {uploadId && (
          <button className="secondary-button" disabled={busy} onClick={transcribeVoiceNote} type="button">
            <Mic size={17} /> {busy && busyAction === "transcribe" ? "Transcribing with Saaras..." : "Transcribe voice note"}
          </button>
        )}

        {transcript && (
          <section className="transcript-panel" aria-live="polite">
            <div className="transcript-heading">
              <div>
                <p className="eyebrow">SAARAS V4 · ORIGINAL LANGUAGE</p>
                <h3>Here's what was said</h3>
              </div>
              <span className="language-pill">{transcript.language_code ?? "Language detected"}</span>
            </div>
            <p className="transcript-text">{transcript.transcript}</p>
            <p className="transcript-meta">Request ID: {transcript.request_id ?? "Not provided"}</p>
            <button className="primary-button catchup-button" disabled={busy} onClick={createCatchUpCard} type="button">
              {busy ? "Finding the important bits..." : "Create my Catch-Up Card"}
            </button>
          </section>
        )}

        {catchUpCard && (
          <section className="catchup-panel" aria-live="polite">
            <p className="eyebrow">YOUR FAMILY, IN A NUTSHELL</p>
            <h3>Your Catch-Up Card</h3>
            <p className="catchup-summary">{catchUpCard.summary}</p>
            {catchUpCard.updates.length > 0 && (
              <div className="catchup-list">
                {catchUpCard.updates.map((item, index) => (
                  <article className="catchup-item" key={`${item.category}-${index}`}>
                    <div className="catchup-item-top">
                      <span className="catchup-category">{item.category.replaceAll("_", " ")}</span>
                      <span className={`confidence confidence-${item.confidence}`}>{item.confidence} confidence</span>
                    </div>
                    <h4>{item.title}</h4>
                    <p>{item.detail}</p>
                    {item.people.length > 0 && <p className="catchup-people">People: {item.people.join(", ")}</p>}
                    <blockquote>“{item.evidence}”</blockquote>
                    {item.uncertainty && <p className="catchup-uncertainty">Needs a check: {item.uncertainty}</p>}
                  </article>
                ))}
              </div>
            )}
            {catchUpCard.stories.length > 0 && (
              <div className="catchup-subsection"><h4>Stories worth remembering</h4>{catchUpCard.stories.map((story, index) => <p key={index}>{story}</p>)}</div>
            )}
            {catchUpCard.conversation_starters.length > 0 && (
              <div className="catchup-subsection"><h4>Ask them about</h4>{catchUpCard.conversation_starters.map((question, index) => <p key={index}>“{question}”</p>)}</div>
            )}
            <p className="catchup-disclaimer">AI-generated from the transcript. Check the details with your family before relying on or sharing them.</p>
          </section>
        )}
        <FamilyMemoryVault
          suggestions={catchUpCard?.updates ?? []}
          languageCode={transcript?.language_code ?? language ?? null}
          sourceUploadId={uploadId}
        />
        <section className="talkback-panel" aria-labelledby="talkback-title">
          <p className="eyebrow">TALK BACK · MAYURA + BULBUL</p>
          <h3 id="talkback-title">Send a little love back</h3>
          <p className="talkback-intro">Write your reply in the language you know best. Review the translation, then hear it spoken.</p>
          <label className="talkback-label" htmlFor="reply-text">Your reply</label>
          <textarea
            id="reply-text"
            className="talkback-textarea"
            maxLength={1000}
            placeholder="Tell them how you're doing, what you've been up to, or simply that you miss them..."
            value={replyText}
            onChange={(event) => {
              setReplyText(event.target.value);
              setTranslatedText("");
              setAudioDataUrl("");
            }}
          />
          <div className="talkback-controls">
            <label className="language-field">
              <span>From</span>
              <select value={sourceLanguage} onChange={(event) => { setSourceLanguage(event.target.value); setTranslatedText(""); setAudioDataUrl(""); }}>
                <option value="auto">Auto-detect</option>
                {LANGUAGES.filter((item) => item.value).map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
            <label className="language-field">
              <span>To</span>
              <select value={targetLanguage} onChange={(event) => { setTargetLanguage(event.target.value); setTranslatedText(""); setAudioDataUrl(""); }}>
                {LANGUAGES.filter((item) => item.value).map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
          </div>
          <p className="talkback-count">{replyText.length}/1,000 characters</p>
          <button className="primary-button" type="button" disabled={!replyText.trim() || busy} onClick={translateReply}>
            {busyAction === "translate" ? "Translating..." : "Translate my reply"}
          </button>
          {translatedText && (
            <div className="translated-review">
              <div className="translated-review-heading">
                <div>
                  <p className="eyebrow">MAYURA V1 · REVIEW BEFORE SENDING</p>
                  <h4>Your translated reply</h4>
                </div>
                <span className="language-pill">{targetLanguage}</span>
              </div>
              {translationRequestId && <p className="transcript-meta">Translation request: {translationRequestId}</p>}
              <textarea
                className="talkback-textarea translated-textarea"
                aria-label="Edit translated reply"
                maxLength={2500}
                value={translatedText}
                onChange={(event) => { setTranslatedText(event.target.value); setAudioDataUrl(""); }}
              />
              <button className="primary-button" type="button" disabled={busy || !translatedText.trim()} onClick={generateReplyAudio}>
                {busyAction === "speak" ? "Creating your voice note..." : "Hear this reply"}
              </button>
              {audioDataUrl && (
                <div className="audio-preview">
                  <p className="eyebrow">BULBUL V4 FLASH · SPOKEN PREVIEW</p>
                  <audio controls preload="none" src={audioDataUrl}>Your browser does not support audio playback.</audio>
                  <a className="audio-download" href={audioDataUrl} download="baatcheet-reply.mp3">Download audio</a>
                  {speechRequestId && <p className="transcript-meta">Speech request: {speechRequestId}</p>}
                </div>
              )}
            </div>
          )}
          <p className="talkback-privacy">The translated text is editable. Nothing is sent to a family member from this screen; this version only creates a preview.</p>
        </section>
        {notice && <p className="notice" role="status">{notice}</p>}
        <p className="privacy-note">Recordings are stored in local development storage. Saaras REST transcription supports clips up to 30 seconds.</p>
      </section>

      </>\n      )}\n\n      <footer>
        <span>Made for the conversations that matter.</span>
        <span>BAATCHEET <span className="footer-dot">✳</span></span>
      </footer>
    </main>
  );
}
