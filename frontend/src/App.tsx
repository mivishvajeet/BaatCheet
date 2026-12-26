import { useRef, useState } from "react";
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
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [language, setLanguage] = useState("");
  const [uploadId, setUploadId] = useState("");
  const [transcript, setTranscript] = useState<TranscriptResult | null>(null);\n  const [catchUpCard, setCatchUpCard] = useState<CatchUpCard | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyAction, setBusyAction] = useState<"upload" | "transcribe" | null>(null);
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
      const response = await fetch(`${API_URL}/api/catch-up-card`, {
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

  return (
    <main className="page-shell">
      <nav className="topbar">
        <a className="brand" href="/" aria-label="BaatCheet home">
          <span className="brand-mark"><Waves size={19} /></span>
          <span>BaatCheet</span>
        </a>
        <span className="top-note"><span className="status-dot" /> A little closer to home</span>
      </nav>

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
        {notice && <p className="notice" role="status">{notice}</p>}
        <p className="privacy-note">Recordings are stored in local development storage. Saaras REST transcription supports clips up to 30 seconds.</p>
      </section>

      <footer>
        <span>Made for the conversations that matter.</span>
        <span>BAATCHEET <span className="footer-dot">✳</span></span>
      </footer>
    </main>
  );
}
