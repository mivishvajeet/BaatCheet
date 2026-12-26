import { useRef, useState } from "react";
import { AudioLines, Heart, Mic, UploadCloud, Waves } from "lucide-react";

const API_URL = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000";

type UploadResult = {
  id: string;
  status: string;
  message: string;
};

export default function App() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function uploadVoiceNote() {
    if (!file || !consent) return;
    setBusy(true);
    setNotice("");
    const body = new FormData();
    body.append("file", file);
    body.append("consent_confirmed", "true");

    try {
      const response = await fetch(`${API_URL}/api/voice-notes`, {
        method: "POST",
        body,
      });
      const payload = (await response.json()) as UploadResult | { detail?: string };
      if (!response.ok) {
        throw new Error("detail" in payload ? payload.detail : "Upload failed.");
      }
      setNotice(`Voice note uploaded. Reference: ${(payload as UploadResult).id}. Transcription will be added in the next development step.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not upload the voice note.");
    } finally {
      setBusy(false);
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

        <label className="consent">
          <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
          <span>I have permission from the person who shared this recording to upload and process it.</span>
        </label>

        <button className="primary-button" disabled={!file || !consent || busy} onClick={uploadVoiceNote} type="button">
          <Mic size={17} /> {busy ? "Uploading..." : "Upload voice note"}
        </button>

        {notice && <p className="notice" role="status">{notice}</p>}
        <p className="privacy-note">Your recording is stored locally by the development server. AI transcription is not connected yet.</p>
      </section>

      <footer>
        <span>Made for the conversations that matter.</span>
        <span>BAATCHEET <span className="footer-dot">✳</span></span>
      </footer>
    </main>
  );
}
