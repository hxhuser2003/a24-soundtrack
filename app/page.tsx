"use client";

import { useRef, useState } from "react";
import { toPng } from "html-to-image";
import { FILMS, FILM_BY_ID } from "../lib/films";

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
  | { type: "error"; message: string };

type Result = {
  archetype: string;
  tagline: string;
  portrait: string;
  axes: {
    acoustic_to_electronic: number;
    warm_to_cold: number;
    still_to_restless: number;
    nostalgic_to_now: number;
  };
  films: string[];
  tracks: Track[];
};

const T = {
  title: "Score of You",
  intro: "Pick the five A24 titles you love most. We'll read your taste through their sound and their look, and score a playlist that's only yours.",
  picked: (n: number) => `${n} / 5 picked`,
  next: "Next",
  momentQ: "When do you usually listen?",
  moments: ["Commuting", "3 a.m.", "Running", "Working", "Driving at night", "Cooking"],
  repeatQ: "A song you've had on repeat lately?",
  repeatPh: "Song — Artist (optional)",
  back: "Back",
  go: "Score me",
  loading: "Listening to your films…",
  loadingSub: "The agent is digging through real catalogs. Every song it picks exists.",
  log: {
    thinking: (n: number) => (n === 1 ? "Reading your five picks" : `Thinking it over (turn ${n})`),
    get_soundtrack: (a: Record<string, string>) => `Pulling the ${FILM_BY_ID.get(a.film_id)?.title ?? a.film_id} soundtrack`,
    search_tracks: (a: Record<string, string>) => `Looking up “${a.query}”`,
    related_artists: (a: Record<string, string>) => `Who else ${a.artist} fans play`,
    artist_top_tracks: (a: Record<string, string>) => `${a.artist}'s most-played`,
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
  open: "Open",
  preview: "Preview",
  yourScore: "Your score",
  axes: [
    ["Acoustic", "Electronic"],
    ["Warm", "Cold"],
    ["Still", "Restless"],
    ["Nostalgic", "Now"],
  ],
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
  const audio = useRef<HTMLAudioElement | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const t = T;

  // Picked titles stay visible while searching, so they can be unpicked.
  const q = query.trim().toLowerCase();
  const shown = q
    ? FILMS.filter((f) => picked.includes(f.id) || f.title.toLowerCase().includes(q) || String(f.year) === q)
    : FILMS;

  function toggle(id: string) {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < 5 ? [...p, id] : p));
  }

  // fresh: ask the server to skip its saved result for these picks.
  async function generate(fresh = false) {
    setStep("loading");
    setError("");
    setLog([]);
    setStats(null);
    const body = JSON.stringify({ films: picked, moment, onRepeat, fresh });
    const baseline = new URLSearchParams(window.location.search).get("mode") === "baseline";
    try {
      if (baseline) {
        const res = await fetch("/api/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
        setResult(data);
        setStep("result");
        return;
      }
      await streamAgent(body);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setStep("ask");
    }
  }

  async function streamAgent(body: string) {
    const res = await fetch("/api/agent", { method: "POST", headers: { "Content-Type": "application/json" }, body });
    if (!res.ok || !res.body) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error ?? "Something went wrong.");
    }
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    let n = 0;
    let gotProfile = false;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const e = JSON.parse(line) as AgentEvent;
        if (e.type === "thinking") {
          setLog((l) => [...l, { key: n++, text: T.log.thinking(e.round) }]);
        } else if (e.type === "note") {
          setLog((l) => [...l, { key: n++, text: e.text }]);
        } else if (e.type === "tool") {
          const label = T.log[e.name as "search_tracks"]?.(e.args) ?? e.name;
          setLog((l) => [...l, { key: n++, text: `${label} → ${e.summary}` }]);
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
          if (!gotProfile) throw new Error(e.message);
          setError(e.message);
        }
      }
    }
    if (!gotProfile) throw new Error("The agent stopped before finishing. Try again.");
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
    a.play();
    audio.current = a;
    setPlaying(track.url);
  }

  async function saveCard() {
    if (!card.current) return;
    const png = await toPng(card.current, { pixelRatio: 3 });
    const link = document.createElement("a");
    link.download = "score-of-you.png";
    link.href = png;
    link.click();
  }

  function reset() {
    audio.current?.pause();
    setPlaying(null);
    setResult(null);
    setLog([]);
    setStats(null);
    setError("");
    setPicked([]);
    setMoment("");
    setOnRepeat("");
    setStep("pick");
  }

  const lead = result ? FILM_BY_ID.get(result.films[0]) : undefined;

  return (
    <main className="wrap">
      <header className="top">
        <span className="brand">{t.title}</span>
      </header>

      {step === "pick" && (
        <>
          <section className="hero">
            <h1>{t.title}</h1>
            <p>{t.intro}</p>
          </section>
          <input
            className="text search"
            type="search"
            placeholder={t.searchPh(FILMS.length)}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {shown.length === 0 && <p className="empty">{t.noMatch}</p>}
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
              <span className="count">{t.picked(picked.length)}</span>
              <button className="btn" disabled={picked.length !== 5} onClick={() => setStep("ask")}>
                {t.next} →
              </button>
            </div>
          </div>
        </>
      )}

      {step === "ask" && (
        <section className="questions">
          <div className="q">
            <label>{t.momentQ}</label>
            <div className="chips">
              {t.moments.map((m) => (
                <button key={m} className="chip" aria-pressed={moment === m} onClick={() => setMoment(moment === m ? "" : m)}>
                  {m}
                </button>
              ))}
            </div>
          </div>
          <div className="q">
            <label htmlFor="repeat">{t.repeatQ}</label>
            <input
              id="repeat"
              className="text"
              placeholder={t.repeatPh}
              value={onRepeat}
              maxLength={120}
              onChange={(e) => setOnRepeat(e.target.value)}
            />
          </div>
          <div className="row">
            <button className="btn dark" onClick={() => generate()}>{t.go} →</button>
            <button className="link" onClick={() => setStep("pick")}>{t.back}</button>
          </div>
          {error && <p className="error">{error}</p>}
        </section>
      )}

      {step === "loading" && (
        <section className="loading">
          <h2 className="pulse">{t.loading}</h2>
          <p>{t.loadingSub}</p>
          <ol className="log">
            {log.map((line, i) => (
              <li key={line.key} className={i === log.length - 1 ? "live" : ""}>{line.text}</li>
            ))}
          </ol>
        </section>
      )}

      {step === "result" && result && lead && (
        <section className="result">
          <div ref={card} className="card" style={{ background: lead.color, color: lead.ink }}>
            <span className="kicker">{t.yourScore}</span>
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
                  result.axes.nostalgic_to_now,
                ] as number[]
              ).map((v, i) => (
                <div className="axis" key={i}>
                  <div className="lbl">
                    <span>{t.axes[i][0]}</span>
                    <span>{t.axes[i][1]}</span>
                  </div>
                  <div className="track" style={{ background: `${lead.ink}55` }}>
                    <span className="dot" style={{ left: `${Math.max(0, Math.min(100, v))}%`, background: lead.ink }} />
                  </div>
                </div>
              ))}
            </div>
            <ol>
              {result.tracks.slice(0, 5).map((tr, i) => (
                <li key={tr.url}>
                  {String(i + 1).padStart(2, "0")} {tr.title} <span>— {tr.artist}</span>
                </li>
              ))}
            </ol>
            <span className="foot">Score of You · A24 fan project</span>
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
                      {tr.signal && <span className={`sig sig-${tr.signal}`}>{t.signals[tr.signal]}</span>}
                    </div>
                    <div className="artist">
                      {tr.artist}
                      {tr.fromFilm && FILM_BY_ID.get(tr.fromFilm) && ` · ${FILM_BY_ID.get(tr.fromFilm)!.title}`}
                    </div>
                    <div className="why">{tr.why}</div>
                  </div>
                  <div className="acts">
                    {tr.previewUrl && (
                      <button
                        className="play"
                        aria-label={t.preview}
                        aria-pressed={playing === tr.url}
                        onClick={() => togglePreview(tr)}
                      >
                        {playing === tr.url ? "❚❚" : "▶"}
                      </button>
                    )}
                    <a className="open" href={tr.url} target="_blank" rel="noreferrer">
                      {t.open}
                    </a>
                  </div>
                </li>
              ))}
            </ol>
            {error && <p className="error">{error}</p>}
            <div className="actions">
              <button className="btn dark" onClick={saveCard}>{t.save}</button>
              <button className="link" onClick={() => generate(true)}>{t.regenerate}</button>
              <button className="link" onClick={reset}>{t.again}</button>
            </div>
            {stats && <p className="stats">{t.stats(stats)}</p>}
            {log.length > 0 && (
              <details className="trace">
                <summary>{t.howBuilt}</summary>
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

      <p className="disclaimer">{t.disclaimer}</p>
    </main>
  );
}
