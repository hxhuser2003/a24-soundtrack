"use client";

import { useEffect, useRef, useState } from "react";
import { toPng } from "html-to-image";
import { FILMS, FILM_BY_ID, searchFilms, type Film } from "../lib/films";

// The visitor's own Gemini key lives only in their browser's localStorage.
const KEY_STORAGE = "afterimage.geminiKey";
const KEY_SHAPE = /^[\w.-]{20,200}$/;
// The progress screen shows only the latest lines; the full log is in the trace.
const LIVE_LOG_LINES = 6;
// The saved card is always 9:16, 1080 x 1920, whatever the screen width.
const SAVE_W = 405;
const SAVE_H = 720;
const SAVE_PX = 1080 / SAVE_W;
// The saved card lists as many songs as fit, up to this many.
const SAVE_MAX_SONGS = 15;

// A key the visitor brought was rejected: the message is shown in the key box.
class KeyRejected extends Error {}

type Step = "pick" | "ask" | "loading" | "result";

type Track = {
  title: string;
  artist: string;
  album: string;
  artwork: string;
  previewUrl: string | null;
  url: string;
  why: string;
  fromFilm?: string; // only the baseline route sets this
  signal?: "theme" | "visual" | "you" | "score" | "bridge"; // only the agent sets this
};

type LogLine = { key: number; text: string };
type Stats = { rounds: number; toolCalls: number; poolSize: number; rejected: number };

// One line per agent event, as streamed by /api/agent.
type AgentEvent =
  | { type: "thinking"; round: number }
  | { type: "note"; text: string }
  | { type: "tool"; name: string; args: Record<string, string>; summary: string }
  | ({ type: "profile" } & Omit<Result, "tracks">)
  | { type: "track"; track: Track }
  | ({ type: "done" } & Stats)
  | { type: "error"; message: string; needKey?: boolean };

type Result = {
  archetype: string;
  tagline: string;
  portrait: string;
  axes: {
    acoustic_to_electronic: number;
    warm_to_cold: number;
    still_to_restless: number;
    intimate_to_epic?: number;
  };
  films: string[];
  tracks: Track[];
};

const T = {
  title: "Afterimage",
  intro: "Pick the five A24 titles you love most. We'll read what they're about and how they look, and play back the music they leave behind.",
  picked: (n: number) => `${n} / 5 picked`,
  next: "Next",
  yourPicks: "Your five",
  change: "Change",
  optional: "Both optional.",
  momentQ: "When do you usually listen?",
  moments: ["Commuting", "3 a.m.", "Running", "Working", "Driving at night", "Cooking"],
  repeatQ: "A song you've had on repeat lately?",
  repeatPh: "Song — Artist (optional)",
  back: "Back",
  go: "Develop",
  loading: "Listening to your films…",
  loadingSub: "The agent is digging through real catalogs. Every song it picks exists.",
  log: {
    thinking: (n: number) => (n === 1 ? "Reading your five picks" : `Thinking it over (turn ${n})`),
    get_soundtrack: (a: Record<string, string>) => {
      const title = FILM_BY_ID.get(a.film_id)?.title ?? a.film_id;
      return `Pulling ${/^the /i.test(title) ? title : `the ${title}`} soundtrack`;
    },
    noSoundtrack: (a: Record<string, string>) => `No full soundtrack found for ${FILM_BY_ID.get(a.film_id)?.title ?? a.film_id}`,
    busy: "The model is busy, trying again",
    search_tracks: (a: Record<string, string>) => `Looking up “${a.query}”`,
    related_artists: (a: Record<string, string>) => `Who else ${a.artist} fans play`,
    artist_top_tracks: (a: Record<string, string>) => `${a.artist}'s most-played`,
    check_lyrics: (song: string) => `Reading the lyrics of ${song}`,
  },
  stats: (s: Stats) =>
    `Built by an agent in ${s.rounds} turns and ${s.toolCalls} catalog calls, choosing from ${s.poolSize} real tracks.`,
  howBuilt: "How the agent built this",
  signals: {
    theme: "From the themes",
    visual: "From the look",
    you: "From your answers",
    score: "From the score",
    bridge: "Bridge",
  },
  searchPh: (n: number) => `Search ${n} A24 titles`,
  noMatch: "No title matches that.",
  again: "Start over",
  regenerate: "New playlist, same picks",
  save: "Save card",
  saved: "Saved",
  saveFailed: "Couldn't save the card.",
  open: "Deezer ↗",
  openLabel: (tr: Track) => `Open ${tr.title} on Deezer`,
  preview: (tr: Track) => `Preview ${tr.title} by ${tr.artist}`,
  yourScore: "Your afterimage",
  axes: [
    ["Acoustic", "Electronic"],
    ["Warm", "Cold"],
    ["Still", "Restless"],
    ["Intimate", "Epic"],
  ],
  key: {
    title: "Use your own Gemini API key",
    needed: "It takes about a minute to get one, and it's free. Paste it here and the run starts again.",
    retry: "Paste a working Gemini API key to try again.",
    optional: "The demo runs on a shared free key. If it's busy, you can use your own free Gemini API key instead.",
    get: "Get a free key at Google AI Studio",
    placeholder: "Paste your Gemini API key",
    save: "Save and develop",
    saveOnly: "Save key",
    forget: "Forget my key",
    privacy: "Kept only in this browser. Sent to the server only to call Gemini for your run; never stored or logged there.",
    shared: "Running on a free shared Gemini key",
    open: "Use your own Gemini key",
    using: "Using your Gemini key",
    change: "Change",
    bad: "That doesn't look like a Gemini API key.",
    close: "Close",
  },
  disclaimer: "Unofficial fan project. Not affiliated with A24. Song data and previews via Apple Music and Deezer.",
} as const;

export default function Home() {
  const [step, setStep] = useState<Step>("pick");
  const [picked, setPicked] = useState<string[]>([]);
  const [moment, setMoment] = useState("");
  const [onRepeat, setOnRepeat] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [log, setLog] = useState<LogLine[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [keyDraft, setKeyDraft] = useState("");
  const [keyOpen, setKeyOpen] = useState(false);
  const [keyNeeded, setKeyNeeded] = useState(false);
  // True when the key that failed was the visitor's own, not the shared one.
  const [ownKeyFailed, setOwnKeyFailed] = useState(false);
  // Shown under the key input: a malformed key, or the visitor's key was rejected.
  const [keyError, setKeyError] = useState("");
  const [saveNote, setSaveNote] = useState("");
  const audio = useRef<HTMLAudioElement | null>(null);
  // A fixed-size copy of the card, off screen, that Save card captures.
  const saveCardRef = useRef<HTMLDivElement>(null);
  // The current run. Starting a new run or resetting aborts the old one, and
  // events from a run that is no longer current are ignored.
  const runRef = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      setApiKey(localStorage.getItem(KEY_STORAGE) ?? "");
    } catch {
      // Storage blocked (private mode): the key just isn't remembered.
    }
  }, []);

  // ownKey: the rejected key was the visitor's own, so it is forgotten at once
  // and the rejection is shown in the key box.
  function askForKey(ownKey: boolean, message: string) {
    setOwnKeyFailed(ownKey);
    setKeyNeeded(true);
    setKeyOpen(true);
    if (ownKey) {
      clearStoredKey();
      setKeyError(message);
    }
  }

  function clearStoredKey() {
    try {
      localStorage.removeItem(KEY_STORAGE);
    } catch {}
    setApiKey("");
  }

  function saveKey() {
    const k = keyDraft.trim();
    if (!KEY_SHAPE.test(k)) {
      setKeyError(T.key.bad);
      return;
    }
    setKeyError("");
    try {
      localStorage.setItem(KEY_STORAGE, k);
    } catch {
      // Not remembered, but still used for this visit.
    }
    setApiKey(k);
    setKeyDraft("");
    setKeyOpen(false);
    setKeyNeeded(false);
    // Only a run that stopped for want of a key restarts; a key saved from
    // the header is simply used for the next run.
    if (keyNeeded) generate(true, k);
  }

  function forgetKey() {
    clearStoredKey();
    setKeyError("");
    setError("");
  }

  // Matches come first, best first; picked titles stay visible after them,
  // so they can still be unpicked.
  const searching = query.trim().length > 0;
  const matches = searching ? searchFilms(query) : FILMS;
  const shown = searching
    ? [...matches, ...picked.map((id) => FILM_BY_ID.get(id)!).filter((f) => !matches.includes(f))]
    : FILMS;

  function toggle(id: string) {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < 5 ? [...p, id] : p));
  }

  // fresh: ask the server to skip its saved result for these picks.
  // key: passed right after saving, before the apiKey state has updated.
  async function generate(fresh = false, key = apiKey) {
    runRef.current?.abort();
    const run = new AbortController();
    runRef.current = run;
    setStep("loading");
    setError("");
    setLog([]);
    setStats(null);
    setSaveNote("");
    const body = JSON.stringify({ films: picked, moment, onRepeat, fresh });
    const baseline = new URLSearchParams(window.location.search).get("mode") === "baseline";
    try {
      if (baseline) {
        const res = await fetch("/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          signal: run.signal,
        });
        const data = await res.json();
        if (run.signal.aborted) return;
        if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
        setResult(data);
        setStep("result");
        return;
      }
      await streamAgent(body, key, run.signal);
    } catch (e) {
      // A run that was replaced or reset ends quietly.
      if (run.signal.aborted) return;
      setError(e instanceof KeyRejected ? "" : e instanceof Error ? e.message : "Something went wrong.");
      setStep("ask");
    }
  }

  async function streamAgent(body: string, key: string, signal: AbortSignal) {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (key) headers["x-gemini-key"] = key;
    const res = await fetch("/api/agent", { method: "POST", headers, body, signal });
    if (!res.ok || !res.body) {
      const data = await res.json().catch(() => ({}));
      if (signal.aborted) return;
      const message = data.error ?? "Something went wrong.";
      if (data.needKey) {
        askForKey(!!key, message);
        if (key) throw new KeyRejected(message);
      }
      throw new Error(message);
    }
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    let n = 0;
    let gotProfile = false;
    // Adds a line unless it repeats the last one.
    const addLine = (text: string) =>
      setLog((l) => (l.length && l[l.length - 1].text === text ? l : [...l, { key: n++, text }]));
    for (;;) {
      const { value, done } = await reader.read();
      if (signal.aborted) return;
      if (done) break;
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const e = JSON.parse(line) as AgentEvent;
        if (e.type === "thinking") {
          addLine(T.log.thinking(e.round));
        } else if (e.type === "note") {
          // Model fallback notes name internal models; visitors see one plain line.
          addLine(/busy|switching|rate limited|quota/i.test(e.text) ? T.log.busy : e.text);
        } else if (e.type === "tool") {
          const text = toolLine(e);
          if (text) addLine(text);
        } else if (e.type === "profile") {
          const { type: _type, ...profile } = e;
          gotProfile = true;
          setResult({ ...profile, tracks: [] });
          setStep("result");
        } else if (e.type === "track") {
          setResult((r) => (r ? { ...r, tracks: [...r.tracks, e.track] } : r));
        } else if (e.type === "done") {
          const { type: _type, ...s } = e;
          setStats(s);
        } else if (e.type === "error") {
          if (e.needKey) askForKey(!!key, e.message);
          if (!gotProfile) throw e.needKey && key ? new KeyRejected(e.message) : new Error(e.message);
          if (!(e.needKey && key)) setError(e.message);
        }
      }
    }
    if (!gotProfile) throw new Error("The agent stopped before finishing. Try again.");
  }

  // One readable log line per tool call, or null for lookups that found
  // nothing useful (near-misses and misses never reach the playlist).
  function toolLine(e: Extract<AgentEvent, { type: "tool" }>): string | null {
    if (e.name === "get_soundtrack") {
      return /^\d+ tracks$/.test(e.summary) ? `${T.log.get_soundtrack(e.args)} → ${e.summary}` : T.log.noSoundtrack(e.args);
    }
    // Lyric checks name the song only when lyrics were found; misses stay quiet.
    if (e.name === "check_lyrics") {
      return /^(unknown id|no lyrics found|instrumental)$/.test(e.summary) ? null : T.log.check_lyrics(e.summary);
    }
    if (/closest match\)$|^no match$|^not found$/.test(e.summary)) return null;
    const label = T.log[e.name as "search_tracks" | "related_artists" | "artist_top_tracks"]?.(e.args);
    return label ? `${label} → ${e.summary}` : null;
  }

  function togglePreview(track: Track) {
    if (!track.previewUrl) return;
    if (playing === track.url) {
      audio.current?.pause();
      setPlaying(null);
      return;
    }
    audio.current?.pause();
    const a = new Audio(track.previewUrl);
    a.onended = () => setPlaying(null);
    audio.current = a;
    setPlaying(track.url);
    a.play().catch(() => {
      if (audio.current === a) setPlaying(null);
    });
  }

  async function saveCard() {
    const source = saveCardRef.current;
    if (!source?.parentElement) return;
    setSaveNote("");
    // Work on a copy, so songs can be dropped until the list fits without
    // touching the DOM React manages.
    const copy = source.cloneNode(true) as HTMLDivElement;
    source.parentElement.appendChild(copy);
    try {
      const list = copy.querySelector("ol");
      while (list && list.children.length > 5 && copy.scrollHeight > copy.clientHeight + 1) list.lastElementChild?.remove();
      const png = await toPng(copy, { width: SAVE_W, height: SAVE_H, pixelRatio: SAVE_PX });
      const link = document.createElement("a");
      link.download = "afterimage.png";
      link.href = png;
      link.click();
      setSaveNote(T.saved);
    } catch {
      setSaveNote(T.saveFailed);
    } finally {
      copy.remove();
    }
  }

  function reset() {
    runRef.current?.abort();
    runRef.current = null;
    audio.current?.pause();
    setPlaying(null);
    setResult(null);
    setLog([]);
    setStats(null);
    setError("");
    setPicked([]);
    setMoment("");
    setOnRepeat("");
    setQuery("");
    setSaveNote("");
    // The key box closes; a saved key stays.
    setKeyOpen(false);
    setKeyNeeded(false);
    setOwnKeyFailed(false);
    setKeyError("");
    setKeyDraft("");
    setStep("pick");
    window.scrollTo(0, 0);
  }

  const lead = result ? FILM_BY_ID.get(result.films[0]) : undefined;

  // The card's contents: on screen with five songs, and in the saved copy
  // with as many as fit.
  const cardBody = (result: Result, lead: Film, songs: number) => (
    <>
      <span className="kicker">{T.yourScore}</span>
      <h2>{result.archetype}</h2>
      <p className="tag">{result.tagline}</p>
      <div className="swatches">
        {result.films.map((id) => {
          const f = FILM_BY_ID.get(id)!;
          return (
            <span key={id} style={{ background: f.color, color: f.ink, outline: `1px solid ${lead.ink}33` }}>
              {f.title}
            </span>
          );
        })}
      </div>
      <div className="axes">
        {(
          [
            result.axes.acoustic_to_electronic,
            result.axes.warm_to_cold,
            result.axes.still_to_restless,
            result.axes.intimate_to_epic,
          ] as (number | undefined)[]
        )
          // Results cached before the fourth axis changed only have three.
          .flatMap((v, i) => (typeof v === "number" ? [{ v, label: T.axes[i] }] : []))
          .map(({ v, label }) => (
          <div className="axis" key={label[0]}>
            <div className="lbl">
              <span>{label[0]}</span>
              <span>{label[1]}</span>
            </div>
            <div className="track" style={{ background: `${lead.ink}55` }}>
              <span className="dot" style={{ left: `${Math.max(0, Math.min(100, v))}%`, background: lead.ink }} />
            </div>
          </div>
        ))}
      </div>
      <ol>
        {result.tracks.slice(0, songs).map((tr, i) => (
          <li key={tr.url}>
            {String(i + 1).padStart(2, "0")} {tr.title} <span>— {tr.artist}</span>
          </li>
        ))}
      </ol>
      <span className="foot">Afterimage · An unofficial A24 fan project</span>
    </>
  );

  const keyPanel = keyOpen ? (
    <div className={`keybox${keyNeeded ? " needed" : ""}`}>
      {!keyNeeded && (
        <button
          className="close"
          aria-label={T.key.close}
          onClick={() => {
            setKeyOpen(false);
            setKeyError("");
          }}
        >
          ×
        </button>
      )}
      <h3>{T.key.title}</h3>
      <p>{!keyNeeded ? T.key.optional : ownKeyFailed ? T.key.retry : T.key.needed}</p>
      <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
        {T.key.get} ↗
      </a>
      <div className="row">
        <input
          className="text"
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder={T.key.placeholder}
          value={keyDraft}
          aria-label={T.key.placeholder}
          aria-invalid={!!keyError}
          onChange={(e) => {
            setKeyDraft(e.target.value);
            setKeyError("");
          }}
          onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && keyDraft.trim() && saveKey()}
        />
        <button className="btn dark" disabled={!keyDraft.trim()} onClick={saveKey}>
          {keyNeeded ? `${T.key.save} →` : T.key.saveOnly}
        </button>
      </div>
      {keyError && (
        <p className="keyerror" role="alert">
          {keyError}
        </p>
      )}
      <p className="fine">{T.key.privacy}</p>
      {apiKey && (
        <button className="link" onClick={forgetKey}>
          {T.key.forget}
        </button>
      )}
    </div>
  ) : null;

  return (
    <main className="wrap">
      <header className="top">
        <button className="brand" onClick={reset}>
          {T.title}
        </button>
        <p className="keyline">
          {apiKey ? T.key.using : T.key.shared} ·{" "}
          <button className="link" aria-expanded={keyOpen} onClick={() => setKeyOpen(!keyOpen || keyNeeded)}>
            {apiKey ? T.key.change : T.key.open}
          </button>
        </p>
      </header>
      {!keyNeeded && keyPanel}

      {step === "pick" && (
        <>
          <section className="hero">
            <h1>{T.title}</h1>
            <p>{T.intro}</p>
          </section>
          <input
            className="text search"
            type="search"
            placeholder={T.searchPh(FILMS.length)}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {searching && matches.length === 0 && <p className="empty">{T.noMatch}</p>}
          <div className="grid">
            {shown.map((f) => {
              const i = picked.indexOf(f.id);
              const full = picked.length === 5 && i < 0;
              return (
                <button
                  key={f.id}
                  className={`film${full ? " dim" : ""}`}
                  style={{ background: f.color, color: f.ink }}
                  aria-pressed={i >= 0}
                  onClick={() => toggle(f.id)}
                >
                  {i >= 0 && <span className="n">{i + 1}</span>}
                  <span className="y">{f.kind === "series" ? `${f.year} · TV` : f.year}</span>
                  <span className="t">{f.title}</span>
                </button>
              );
            })}
          </div>
          <div className="bar">
            <div className="bar-inner">
              <span className="count">{T.picked(picked.length)}</span>
              <button className="btn" disabled={picked.length !== 5} onClick={() => setStep("ask")}>
                {T.next} →
              </button>
            </div>
          </div>
        </>
      )}

      {step === "ask" && (
        <section className="questions">
          <div className="picks">
            <span className="picks-lbl">{T.yourPicks}</span>
            <div className="swatches">
              {picked.map((id) => {
                const f = FILM_BY_ID.get(id)!;
                return (
                  <span key={id} style={{ background: f.color, color: f.ink }}>
                    {f.title}
                  </span>
                );
              })}
            </div>
            <button className="link" onClick={() => setStep("pick")}>
              {T.change}
            </button>
          </div>
          <p className="hint">{T.optional}</p>
          <div className="q">
            <label id="moment-q">{T.momentQ}</label>
            <div className="chips" role="group" aria-labelledby="moment-q">
              {T.moments.map((m) => (
                <button key={m} className="chip" aria-pressed={moment === m} onClick={() => setMoment(moment === m ? "" : m)}>
                  {m}
                </button>
              ))}
            </div>
          </div>
          <div className="q">
            <label htmlFor="repeat">{T.repeatQ}</label>
            <input
              id="repeat"
              className="text"
              placeholder={T.repeatPh}
              value={onRepeat}
              maxLength={120}
              onChange={(e) => setOnRepeat(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && generate()}
            />
          </div>
          <div className="row">
            <button className="btn dark" onClick={() => generate()}>{T.go} →</button>
            <button className="link" onClick={() => setStep("pick")}>{T.back}</button>
          </div>
          {error && <p className="error">{error}</p>}
          {keyNeeded && keyPanel}
        </section>
      )}

      {step === "loading" && (
        <section className="loading">
          <h2 className="pulse">{T.loading}</h2>
          <p>{T.loadingSub}</p>
          <ol className="log" aria-live="polite">
            {log.slice(-LIVE_LOG_LINES).map((line) => (
              <li key={line.key} className={line.key === log[log.length - 1].key ? "live" : ""}>
                {line.text}
              </li>
            ))}
          </ol>
        </section>
      )}

      {step === "result" && result && lead && (
        <section className="result">
          <div className="side">
            <div className="card" style={{ background: lead.color, color: lead.ink }}>
              {cardBody(result, lead, 5)}
            </div>
            <div className="save-host" aria-hidden="true">
              <div ref={saveCardRef} className="card saved" style={{ background: lead.color, color: lead.ink }}>
                {cardBody(result, lead, SAVE_MAX_SONGS)}
              </div>
            </div>
            <div className="actions">
              <button className="btn dark" disabled={!stats} onClick={saveCard}>
                {T.save}
              </button>
              <button className="link" onClick={() => generate(true)}>{T.regenerate}</button>
              <button className="link" onClick={reset}>{T.again}</button>
            </div>
            {saveNote && (
              <p className="note" role="status">
                {saveNote}
              </p>
            )}
          </div>

          <div>
            <p className="portrait">{result.portrait}</p>
            <ol className="tracks">
              {result.tracks.map((tr) => (
                <li className="tr" key={tr.url}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={tr.artwork} alt="" />
                  <div>
                    <div className="name">
                      {tr.title}
                      {tr.signal && <span className={`sig sig-${tr.signal}`}>{T.signals[tr.signal]}</span>}
                    </div>
                    <div className="artist">
                      {tr.artist}
                      {tr.fromFilm && FILM_BY_ID.get(tr.fromFilm) && ` · ${FILM_BY_ID.get(tr.fromFilm)!.title}`}
                    </div>
                    {tr.why && <div className="why">{tr.why}</div>}
                  </div>
                  <div className="acts">
                    {tr.previewUrl && (
                      <button
                        className="play"
                        aria-label={T.preview(tr)}
                        aria-pressed={playing === tr.url}
                        onClick={() => togglePreview(tr)}
                      >
                        {playing === tr.url ? "❚❚" : "▶\uFE0E"}
                      </button>
                    )}
                    <a className="open" href={tr.url} target="_blank" rel="noreferrer" aria-label={T.openLabel(tr)}>
                      {T.open}
                    </a>
                  </div>
                </li>
              ))}
            </ol>
            {error && <p className="error">{error}</p>}
            {keyNeeded && keyPanel}
            {stats && <p className="stats">{T.stats(stats)}</p>}
            {log.length > 0 && (
              <details className="trace">
                <summary>{T.howBuilt}</summary>
                <ol className="log">
                  {log.map((line) => (
                    <li key={line.key}>{line.text}</li>
                  ))}
                </ol>
              </details>
            )}
          </div>
        </section>
      )}

      <p className="disclaimer">{T.disclaimer}</p>
    </main>
  );
}
