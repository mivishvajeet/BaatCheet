import { useEffect, useState, type FormEvent } from "react";
import { BookHeart, BookmarkPlus, Pencil, Search, Trash2, X } from "lucide-react";

const API_URL = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000";
const CATEGORIES = [
  { value: "story", label: "Story" },
  { value: "recipe", label: "Recipe" },
  { value: "advice", label: "Advice" },
  { value: "family_update", label: "Family update" },
  { value: "milestone", label: "Milestone" },
  { value: "tradition", label: "Tradition" },
  { value: "other", label: "Other" },
];

type MemoryDraft = {
  title: string;
  content: string;
  category: string;
  people: string;
  source_excerpt: string;
};
type Memory = {
  id: string;
  title: string;
  content: string;
  category: string;
  people: string[];
  source_excerpt?: string | null;
  language_code?: string | null;
  source_upload_id?: string | null;
  created_at: string;
  updated_at: string;
};
type SuggestedMemory = {
  category: string;
  title: string;
  detail: string;
  people: string[];
  evidence: string;
};
type Props = {
  suggestions: SuggestedMemory[];
  languageCode?: string | null;
  sourceUploadId?: string;
  authorization: string;
};

const emptyDraft: MemoryDraft = {
  title: "",
  content: "",
  category: "family_update",
  people: "",
  source_excerpt: "",
};

export default function FamilyMemoryVault({ suggestions, languageCode, sourceUploadId, authorization }: Props) {\n  const authHeaders = { Authorization: authorization };
  const [items, setItems] = useState<Memory[]>([]);
  const [draft, setDraft] = useState<MemoryDraft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function loadMemories(search = "") {
    const params = new URLSearchParams();
    if (search.trim()) params.set("q", search.trim());
    const response = await fetch(`${API_URL}/api/memories?${params.toString()}`, { headers: authHeaders });
    const payload = await response.json() as { items?: Memory[]; detail?: string };
    if (!response.ok) throw new Error(payload.detail ?? "Could not load saved memories.");
    setItems(payload.items ?? []);
  }

  useEffect(() => {
    loadMemories().catch((error: unknown) => {
      setMessage(error instanceof Error ? error.message : "Could not load the memory vault.");
    });
  }, []);

  function updateDraft<K extends keyof MemoryDraft>(key: K, value: MemoryDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function saveMemory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.title.trim() || !draft.content.trim()) return;
    setBusy(true);
    setMessage("");
    const body = {
      title: draft.title.trim(),
      content: draft.content.trim(),
      category: draft.category,
      people: draft.people.split(",").map((person) => person.trim()).filter(Boolean),
      source_excerpt: draft.source_excerpt.trim() || null,
      language_code: languageCode ?? null,
      source_upload_id: sourceUploadId ?? null,
    };
    try {
      const url = editingId ? `${API_URL}/api/memories/${editingId}` : `${API_URL}/api/memories`;
      const response = await fetch(url, {
        method: editingId ? "PATCH" : "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json() as Memory | { detail?: string };
      if (!response.ok) throw new Error("detail" in payload ? payload.detail : "Could not save this memory.");
      setDraft(emptyDraft);
      setEditingId(null);
      await loadMemories(query);
      setMessage(editingId ? "Memory updated." : "Saved to your family memory vault.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save this memory.");
    } finally {
      setBusy(false);
    }
  }

  async function saveSuggestion(item: SuggestedMemory) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/api/memories`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          title: item.title,
          content: item.detail,
          category: item.category === "story" ? "story" : item.category === "event" ? "milestone" : "family_update",
          people: item.people,
          source_excerpt: item.evidence,
          language_code: languageCode ?? null,
          source_upload_id: sourceUploadId ?? null,
        }),
      });
      const payload = await response.json() as Memory | { detail?: string };
      if (!response.ok) throw new Error("detail" in payload ? payload.detail : "Could not save this update.");
      await loadMemories(query);
      setMessage("Reviewed update saved to your memory vault.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save this update.");
    } finally {
      setBusy(false);
    }
  }

  function beginEdit(item: Memory) {
    setEditingId(item.id);
    setDraft({
      title: item.title,
      content: item.content,
      category: item.category,
      people: item.people.join(", "),
      source_excerpt: item.source_excerpt ?? "",
    });
    setMessage("");
  }

  async function removeMemory(id: string) {
    if (!window.confirm("Delete this memory permanently?")) return;
    setBusy(true);
    try {
      const response = await fetch(`${API_URL}/api/memories/${id}`, { method: "DELETE", headers: authHeaders });
      if (!response.ok) {
        const payload = await response.json() as { detail?: string };
        throw new Error(payload.detail ?? "Could not delete this memory.");
      }
      setItems((current) => current.filter((item) => item.id !== id));
      if (editingId === id) {
        setEditingId(null);
        setDraft(emptyDraft);
      }
      setMessage("Memory deleted.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not delete this memory.");
    } finally {
      setBusy(false);
    }
  }

  async function searchMemories(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      await loadMemories(query);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Search failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="memory-vault" aria-labelledby="memory-vault-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">THE THINGS WORTH KEEPING</p>
          <h2 id="memory-vault-title">Family Memory Vault</h2>
        </div>
        <span className="round-icon"><BookHeart size={19} /></span>
      </div>
      <p className="memory-intro">Recipes, little stories, advice, milestones — keep the details that make a family feel close.</p>

      {suggestions.length > 0 && (
        <div className="memory-suggestions">
          <p className="eyebrow">FROM THIS CATCH-UP</p>
          <p className="memory-hint">Save only the updates you have reviewed and want to keep.</p>
          {suggestions.map((item, index) => (
            <article className="memory-suggestion" key={`${item.title}-${index}`}>
              <div><span className="catchup-category">{item.category.replaceAll("_", " ")}</span><h4>{item.title}</h4><p>{item.detail}</p></div>
              <button className="icon-button" type="button" disabled={busy} onClick={() => saveSuggestion(item)} aria-label={`Save ${item.title}`}><BookmarkPlus size={17} /></button>
            </article>
          ))}
        </div>
      )}

      <form className="memory-form" onSubmit={saveMemory}>
        <div className="memory-form-heading">
          <h3>{editingId ? "Edit a memory" : "Add a memory"}</h3>
          {editingId && <button className="text-button" type="button" onClick={() => { setEditingId(null); setDraft(emptyDraft); }}><X size={14} /> Cancel</button>}
        </div>
        <label className="talkback-label" htmlFor="memory-title">A name for this memory</label>
        <input id="memory-title" className="memory-input" maxLength={120} required value={draft.title} onChange={(event) => updateDraft("title", event.target.value)} placeholder="Grandma's Sunday poha" />
        <label className="talkback-label" htmlFor="memory-content">The memory</label>
        <textarea id="memory-content" className="talkback-textarea" maxLength={4000} required value={draft.content} onChange={(event) => updateDraft("content", event.target.value)} placeholder="Write it down in your own words..." />
        <div className="memory-form-grid">
          <label className="language-field"><span>Type</span><select value={draft.category} onChange={(event) => updateDraft("category", event.target.value)}>{CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
          <label className="language-field"><span>People</span><input className="memory-input compact" value={draft.people} onChange={(event) => updateDraft("people", event.target.value)} placeholder="Aai, Ajoba" /></label>
        </div>
        <label className="talkback-label" htmlFor="memory-source">Original words (optional)</label>
        <textarea id="memory-source" className="talkback-textarea memory-source" maxLength={1000} value={draft.source_excerpt} onChange={(event) => updateDraft("source_excerpt", event.target.value)} placeholder="Keep a short quote or source excerpt for context..." />
        <button className="primary-button" type="submit" disabled={busy || !draft.title.trim() || !draft.content.trim()}>{busy ? "Saving..." : editingId ? "Update memory" : "Save this memory"}</button>
      </form>

      <div className="memory-library-heading"><div><p className="eyebrow">YOUR PRIVATE COLLECTION</p><h3>Saved memories <span>{items.length}</span></h3></div></div>
      <form className="memory-search" onSubmit={searchMemories}>
        <Search size={17} />
        <input aria-label="Search memories" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search stories, people, recipes..." />
        <button type="submit" disabled={busy}>Search</button>
      </form>

      <div className="memory-list" aria-live="polite">
        {items.length === 0 ? <p className="memory-empty">Nothing saved yet. The little things can start here.</p> : items.map((item) => (
          <article className="memory-card" key={item.id}>
            <div className="memory-card-top"><span className="catchup-category">{item.category.replaceAll("_", " ")}</span><span className="memory-date">{new Date(item.created_at).toLocaleDateString()}</span></div>
            <h4>{item.title}</h4>
            <p>{item.content}</p>
            {item.people.length > 0 && <span className="memory-people">{item.people.join(" · ")}</span>}
            {item.source_excerpt && <blockquote>“{item.source_excerpt}”</blockquote>}
            <div className="memory-actions"><button className="text-button" type="button" onClick={() => beginEdit(item)}><Pencil size={13} /> Edit</button><button className="text-button danger" type="button" disabled={busy} onClick={() => removeMemory(item.id)}><Trash2 size={13} /> Delete</button></div>
          </article>
        ))}
      </div>
      <p className="memory-privacy">Local SQLite development storage only. The API has no authentication yet; do not expose it to a network or public deployment.</p>
      {message && <p className="notice" role="status">{message}</p>}
    </section>
  );
}
