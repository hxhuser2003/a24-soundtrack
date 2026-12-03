// Offline evaluation: runs the agent on every frozen persona and scores it.
//
//   npx tsx --env-file=.env.local scripts/eval.mts --label m1-themes [--persona s03-rnb-night] [--limit 3]
//   npx tsx --env-file=.env.local scripts/eval.mts --label m1-themes --set reddit-dev   # or reddit-test
//
// Writes evals/results/<date>-<label>.json and prints a summary table.
// Metric definitions live in docs/evaluation.md, section 4.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runAgent, type AgentEvent, type Signal } from "../lib/agent";
import { FILM_BY_ID, type Film } from "../lib/films";
import { describeProvider, LLMError } from "../lib/llm";
import { PLAYLIST_TRACKS } from "../lib/playlist";
import { sourceIdentity } from "./source-identity";

// The product's playlist length. Completion and every @K metric use it, so the
// harness follows the product instead of a hard-coded 15. Frozen experiment
// snapshots keep their own harness and targets.
const K = PLAYLIST_TRACKS;

type Persona = {
  id: string;
  source: "real" | "synthetic";
  films: string[];
  moment: string;
  onRepeat: string;
  liked_artists: string[];
  request?: string; // the poster's own words (Reddit set)
  extraFilms?: Film[]; // titles outside the A24 catalog (vibe set)
};

type Pick = Extract<AgentEvent, { type: "track" }>["track"];

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ""), process.argv[i + 1]);
const label = args.get("label") ?? "run";
const only = args.get("persona")?.split(","); // one id or a comma-separated list
const limit = Number(args.get("limit") ?? Infinity);

// ---------- artist matching ----------

function norm(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\+/g, " and ")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/^the /, "")
    .trim();
}

// "Queen & David Bowie" or "X feat. Y" credit several artists.
function creditedArtists(artist: string): string[] {
  return [artist, ...artist.split(/\s*(?:,|&|\bfeat\.?|\bft\.?|\bx\b|\band\b)\s*/i)].map(norm).filter(Boolean);
}

function matchesAny(artist: string, names: Set<string>): boolean {
  return creditedArtists(artist).some((a) => names.has(a));
}

// ---------- catalog facts for guardrails ----------

const ALT_VERSION = /\b(live|remix|mix|cover|karaoke|instrumental|acoustic|demo|sped up|slowed|tribute)\b/i;

async function deezerTrack(id: string): Promise<{ year: number | null; rank: number | null }> {
  if (!id.startsWith("dz:")) return { year: null, rank: null };
  try {
    const res = await fetch(`https://api.deezer.com/track/${id.slice(3)}`, { signal: AbortSignal.timeout(10_000) });
    const t = (await res.json()) as { release_date?: string; album?: { release_date?: string }; rank?: number };
    const date = t.release_date && t.release_date !== "0000-00-00" ? t.release_date : t.album?.release_date;
    return { year: date ? Number(date.slice(0, 4)) || null : null, rank: t.rank ?? null };
  } catch {
    return { year: null, rank: null };
  }
}

// NDCG@K with binary relevance; the ideal list puts min(|liked|, K) hits first.
function ndcg(relevant: boolean[], likedCount: number): number {
  const dcg = relevant.slice(0, K).reduce((sum, r, i) => sum + (r ? 1 / Math.log2(i + 2) : 0), 0);
  const ideal = Array.from({ length: Math.min(likedCount, K) }, (_, i) => 1 / Math.log2(i + 2)).reduce((a, b) => a + b, 0);
  return ideal ? dcg / ideal : 0;
}

// ---------- one persona ----------

async function runPersona(p: Persona) {
  const films = p.films
    .map((id) => FILM_BY_ID.get(id) ?? p.extraFilms?.find((f) => f.id === id))
    .filter((f): f is Film => !!f);
  if (films.length !== p.films.length || films.length === 0) {
    throw new Error(`${p.id}: unknown film id in ${p.films.join(", ")}`);
  }

  const picks: Pick[] = [];
  let done: Extract<AgentEvent, { type: "done" }> | null = null;
  let error: string | null = null;
  let modelCalls = 0;
  const started = Date.now();
  await runAgent({ films, moment: p.moment, onRepeat: p.onRepeat, request: p.request }, (e) => {
    if (e.type === "thinking" || e.type === "note") modelCalls++; // every turn, plus each failed attempt
    if (e.type === "profile") picks.length = 0; // A new attempt replaces the previous playlist.
    if (e.type === "track") picks.push(e.track);
    if (e.type === "done") done = e;
    if (e.type === "error") error = e.message;
  });
  const seconds = (Date.now() - started) / 1000;

  // Artists the persona named themselves (on repeat, or in a Reddit request) are free hits: not scored.
  const seed = new Set(p.onRepeat ? creditedArtists(p.onRepeat.split(/\s+[—-]\s+/)[0]) : []);
  if (p.request) {
    const asked = norm(p.request);
    for (const a of p.liked_artists) if (asked.includes(norm(a))) seed.add(norm(a));
  }
  const liked = new Set(p.liked_artists.map(norm).filter((a) => !seed.has(a)));
  const nonSeed = picks.filter((t) => !matchesAny(t.artist, seed));
  const hits = nonSeed.filter((t) => matchesAny(t.artist, liked));
  const coveredLiked = new Set(hits.flatMap((t) => creditedArtists(t.artist).filter((a) => liked.has(a))));

  const perSignal: Record<string, { picks: number; hits: number }> = {};
  for (const t of picks) {
    const s = (t.signal as Signal) ?? "bridge";
    perSignal[s] ??= { picks: 0, hits: 0 };
    perSignal[s].picks++;
    if (!matchesAny(t.artist, seed) && matchesAny(t.artist, liked)) perSignal[s].hits++;
  }

  const facts = await Promise.all(picks.map((t) => deezerTrack(t.id)));
  const years = facts.map((f) => f.year).filter((y): y is number => y !== null);
  const ranks = facts.map((f) => f.rank).filter((r): r is number => r !== null);
  const perArtist = new Map<string, number>();
  for (const t of picks) perArtist.set(norm(t.artist), (perArtist.get(norm(t.artist)) ?? 0) + 1);

  return {
    id: p.id,
    source: p.source,
    error,
    picks: picks.map((t) => ({ title: t.title, artist: t.artist, signal: t.signal, why: t.why })),
    metrics: {
      // Primary
      hitAtK: picks.length ? hits.length / picks.length : 0,
      recallAtK: liked.size ? coveredLiked.size / liked.size : 0,
      // Rank-aware: hits near the top of the list count more (binary relevance).
      ndcgAtK: ndcg(nonSeed.map((t) => matchesAny(t.artist, liked)), liked.size),
      // Diagnostics
      perSignal,
      seedEchoRate: picks.length ? (picks.length - nonSeed.length) / picks.length : 0,
      meanDeezerRank: ranks.length ? Math.round(ranks.reduce((a, b) => a + b, 0) / ranks.length) : null,
      // Guardrails
      hallucinated: (done as { rejected: number } | null)?.rejected ?? null,
      wrongVersionRate: picks.length ? picks.filter((t) => ALT_VERSION.test(t.title)).length / picks.length : 0,
      post2015Share: years.length ? years.filter((y) => y >= 2015).length / years.length : null,
      maxPerArtist: Math.max(0, ...perArtist.values()),
      scorePicks: picks.filter((t) => t.signal === "score").length,
      seconds,
      modelCalls,
      picks: picks.length,
      // Where the time went (latency experiments, docs/roadmap.md P11-P13).
      prefetchSeconds: (done as { prefetchSeconds?: number } | null)?.prefetchSeconds ?? null,
      turnSeconds: (done as { turnSeconds?: number[] } | null)?.turnSeconds ?? [],
    },
  };
}

// ---------- main ----------

function pct(x: number | null): string {
  return x === null ? "  –  " : `${(x * 100).toFixed(0).padStart(3)}%`;
}

// --set personas (default) | reddit-dev | reddit-test | vibe | vibe-dev | vibe-test (docs/evaluation.md §3.3)
const set = args.get("set") ?? "personas";

function redditPersonas(split: "dev" | "test"): Persona[] {
  type Thread = { post_id: string; title: string; text: string; a24_films: string[]; split: string; answers: { artist: string }[] };
  const { threads } = JSON.parse(readFileSync("evals/reddit/a24_threads.json", "utf8")) as { threads: Thread[] };
  return threads
    .filter((t) => t.split === split)
    .map((t) => ({
      id: `r-${t.post_id}`,
      source: "real" as const,
      films: t.a24_films.slice(0, 5),
      moment: "",
      onRepeat: "",
      request: `${t.title}\n${t.text}`.trim().slice(0, 800),
      liked_artists: t.answers.map((a) => a.artist),
    }));
}

// Film-vibe answer key (evals/vibe/vibe_set.json, docs/experiment-log.md §13):
// input = the item's film(s), plus the poster's words for Reddit threads;
// answer = artists fans associate with the film's mood, soundtrack removed.
function vibePersonas(split?: "dev" | "test"): Persona[] {
  type Item = { id: string; film_ids: string[]; request?: string; artists: string[]; split: string };
  type External = { id: string; title: string; year: number; kind: "film" | "series" };
  const set = JSON.parse(readFileSync("evals/vibe/vibe_set.json", "utf8")) as { items: Item[]; external_films: External[] };
  const extraFilms: Film[] = set.external_films.map((f) => ({ ...f, color: "#222222", ink: "#f2f2f2" }));
  return set.items.filter((it) => !split || it.split === split).map((it) => ({
    id: it.id,
    source: "real" as const,
    films: it.film_ids.slice(0, 5),
    moment: "",
    onRepeat: "",
    request: it.request,
    liked_artists: it.artists,
    extraFilms,
  }));
}

const all =
  set === "vibe"
    ? vibePersonas()
    : set === "vibe-dev" || set === "vibe-test"
    ? vibePersonas(set === "vibe-dev" ? "dev" : "test")
    : set === "reddit-dev"
    ? redditPersonas("dev")
    : set === "reddit-test"
      ? redditPersonas("test")
      : (JSON.parse(readFileSync("evals/personas.json", "utf8")) as { personas: Persona[] }).personas;
const personas = all
  .filter((p) => (only ? only.includes(p.id) : true))
  .filter((p) => p.liked_artists.length > 0)
  .slice(0, limit);
const skipped = all.filter((p) => p.liked_artists.length === 0).map((p) => p.id);
if (skipped.length) console.log(`Skipping personas with no liked_artists yet: ${skipped.join(", ")}`);
console.log(`Running ${personas.length} personas on ${describeProvider()}…\n`);

const runDate = new Date().toISOString();
// Behavior switches, plus key-slot counts (never values): one key vs two keys
// and the generic override key are different serving configurations.
const config = {
  ...Object.fromEntries(Object.entries(process.env).filter(([key]) => key.startsWith("EXP_") || ["LLM_PROVIDER", "LLM_MODEL"].includes(key)).sort(([a], [b]) => a.localeCompare(b))),
  serverKeySlots: ["", "_2", "_3", "_4", "_5"].filter((n) => !!process.env[`GEMINI_API_KEY${n}`]).length,
  overrideKey: !!process.env.LLM_API_KEY,
};
// Refuse to combine outputs from different recommendation or metric code:
// every local file reachable from the harness and the agent, plus the lockfile.
const source = sourceIdentity([fileURLToPath(import.meta.url)], resolve(dirname(fileURLToPath(import.meta.url)), ".."));
const codeHash = source.hash;
const identity = createHash("sha256").update(JSON.stringify({ harness: 2, targetTracks: K, set, config, personas, codeHash, runtime: process.version, ...(process.env.LLM_BASE_URL ? { endpointHash: createHash("sha256").update(process.env.LLM_BASE_URL).digest("hex") } : {}) })).digest("hex");
mkdirSync("evals/results", { recursive: true });
const checkpoint = args.get("resume") ?? `evals/results/${runDate.slice(0, 10)}-${label}.partial.json`;
type Result = (Awaited<ReturnType<typeof runPersona>> | { id: string; source: Persona["source"]; error: string; picks: []; metrics: null }) & { errorKind?: LLMError["kind"] };
const results: Result[] = [];
const priorQuotaAttempts: Result[] = [];
const quotaBlocked = (result: Result) => result.errorKind === "rate";
if (args.has("resume")) {
  const saved = JSON.parse(readFileSync(checkpoint, "utf8"));
  if (saved.identity !== identity || saved.label !== label) throw new Error("Checkpoint inputs/configuration do not match; use the original set, label, and switches.");
  priorQuotaAttempts.push(...(saved.priorQuotaAttempts ?? []));
  for (const r of saved.results as Result[]) {
    // Infrastructure quota interruptions may be retried, with their history retained.
    // Short/non-quota failures remain observed outcomes, preventing success-only sampling.
    if (quotaBlocked(r)) priorQuotaAttempts.push(r);
    else results.push(r);
  }
}
function saveCheckpoint() {
  writeFileSync(`${checkpoint}.tmp`, JSON.stringify({ identity, label, set, config, codeHash, sourceFiles: source.files, targetTracks: K, date: runDate, results, priorQuotaAttempts }, null, 2));
  renameSync(`${checkpoint}.tmp`, checkpoint);
}
let stoppedReason: string | null = null;
for (const p of personas.filter((p) => !results.some((r) => r.id === p.id))) {
  process.stdout.write(`${p.id.padEnd(24)}`);
  try {
    const r = await runPersona(p);
    results.push(r);
    const m = r.metrics;
    console.log(
      `hit ${pct(m.hitAtK)}  recall ${pct(m.recallAtK)}  post-2015 ${pct(m.post2015Share)}  ` +
        `score ${m.scorePicks}  ${m.seconds.toFixed(0)}s  ${m.modelCalls} calls${r.error ? `  ERROR ${r.error}` : ""}`,
    );
    if (r.error) stoppedReason = r.error;
  } catch (e) {
    console.log(`FAILED ${e instanceof Error ? e.message : e}`);
    results.push({ id: p.id, source: p.source, error: String(e), errorKind: e instanceof LLMError ? e.kind : undefined, picks: [], metrics: null });
    stoppedReason = e instanceof Error ? e.message : String(e);
  }
  saveCheckpoint();
  if (quotaBlocked(results[results.length - 1])) {
    console.log("Stopping after quota exhaustion; progress is saved locally.");
    break;
  }
}

const ok = results.filter((r) => !r.error && r.metrics && r.metrics.picks === K).map((r) => r.metrics!);
const mean = (f: (m: (typeof ok)[number]) => number | null) => {
  const xs = ok.map(f).filter((x): x is number => x !== null);
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
};
const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : null);

const signals: Record<string, { picks: number; hits: number }> = {};
for (const m of ok)
  for (const [s, v] of Object.entries(m.perSignal)) {
    signals[s] ??= { picks: 0, hits: 0 };
    signals[s].picks += v.picks;
    signals[s].hits += v.hits;
  }

const summary = {
  label,
  set,
  date: new Date().toISOString(),
  provider: describeProvider(),
  config,
  codeHash,
  sourceFiles: source.files,
  targetTracks: K,
  runFinished: results.length === personas.length && !results.some(quotaBlocked),
  complete: results.length === personas.length && ok.length === personas.length,
  priorQuotaFailures: priorQuotaAttempts.length,
  stoppedReason,
  personasPlanned: personas.length,
  personasRun: results.length,
  personasCompleted: ok.length,
  primary: {
    hitAtK: mean((m) => m.hitAtK),
    recallAtK: mean((m) => m.recallAtK),
    ndcgAtK: mean((m) => m.ndcgAtK),
  },
  diagnostics: {
    perSignalHitRate: Object.fromEntries(
      Object.entries(signals).map(([s, v]) => [s, { picks: v.picks, hitRate: v.picks ? v.hits / v.picks : 0 }]),
    ),
    seedEchoRate: mean((m) => m.seedEchoRate),
    // Across the whole run: distinct artists / total picks. Low means the same
    // popular artists get recommended to everyone (popularity bias).
    artistCoverage: (() => {
      const all = results.flatMap((r) => r.picks.map((p) => norm(p.artist)));
      return all.length ? new Set(all).size / all.length : null;
    })(),
    meanDeezerRank: mean((m) => m.meanDeezerRank),
  },
  latency: {
    turnsMean: mean((m) => m.turnSeconds.length || null),
    prefetchSecondsMean: mean((m) => m.prefetchSeconds),
    firstTurnSecondsMean: mean((m) => m.turnSeconds[0] ?? null),
    laterTurnSecondsMean: mean((m) =>
      m.turnSeconds.length > 1 ? m.turnSeconds.slice(1).reduce((a, b) => a + b, 0) / (m.turnSeconds.length - 1) : null,
    ),
  },
  guardrails: {
    hallucinatedTotal: ok.reduce((a, m) => a + (m.hallucinated ?? 0), 0),
    wrongVersionRate: mean((m) => m.wrongVersionRate),
    post2015Share: mean((m) => m.post2015Share),
    maxPerArtist: Math.max(0, ...ok.map((m) => m.maxPerArtist)),
    maxScorePicks: Math.max(0, ...ok.map((m) => m.scorePicks)),
    secondsP50: median(ok.map((m) => m.seconds)),
    secondsP90: (() => {
      const xs = ok.map((m) => m.seconds).sort((a, b) => a - b);
      return xs.length ? xs[Math.min(xs.length - 1, Math.floor(xs.length * 0.9))] : null;
    })(),
    modelCallsMean: mean((m) => m.modelCalls),
    modelCallsMax: Math.max(0, ...results.flatMap((r) => r.metrics ? [r.metrics.modelCalls] : [])),
  },
};

console.log("\n=== Summary ===");
console.log(`Completion ${summary.personasCompleted}/${summary.personasPlanned} exact-${K} playlists [${summary.complete ? "COMPLETE" : "INCOMPLETE: diagnostic only"}]`);
console.log(
  `Hit@${K}     ${pct(summary.primary.hitAtK)}   Recall@${K} ${pct(summary.primary.recallAtK)}   NDCG@${K} ${pct(summary.primary.ndcgAtK)}`,
);
console.log(`Coverage   ${pct(summary.diagnostics.artistCoverage)} distinct artists across the run`);
console.log(
  `Signals    ${Object.entries(summary.diagnostics.perSignalHitRate)
    .map(([s, v]) => `${s} ${pct(v.hitRate)} (${v.picks})`)
    .join("  ")}`,
);
console.log(`Seed echo  ${pct(summary.diagnostics.seedEchoRate)}   mean Deezer rank ${summary.diagnostics.meanDeezerRank?.toFixed(0) ?? "–"}`);
const l = summary.latency;
const sec = (x: number | null) => (x === null ? "–" : `${x.toFixed(1)}s`);
console.log(
  `Latency    turns ${l.turnsMean?.toFixed(1) ?? "–"}  prefetch ${sec(l.prefetchSecondsMean)}  first turn ${sec(l.firstTurnSecondsMean)}  later turns ${sec(l.laterTurnSecondsMean)} each`,
);
const g = summary.guardrails;
const flag = (passed: boolean) => (!ok.length ? "N/A" : passed ? "PASS" : "FAIL");
console.log(`Guardrails hallucinated ${g.hallucinatedTotal} [${flag(g.hallucinatedTotal === 0)}]`);
console.log(`           wrong version ${pct(g.wrongVersionRate)} [${flag((g.wrongVersionRate ?? 0) <= 0.05)}]`);
console.log(`           post-2015 ${pct(g.post2015Share)} [${flag((g.post2015Share ?? 0) >= 0.6)}]`);
console.log(`           max per artist ${g.maxPerArtist} [${flag(g.maxPerArtist <= 2)}]  max score picks ${g.maxScorePicks} [${flag(g.maxScorePicks <= 2)}]`);
console.log(`           p50 ${g.secondsP50?.toFixed(0) ?? "–"}s [${flag((g.secondsP50 ?? 999) <= 90)}]  p90 ${g.secondsP90?.toFixed(0) ?? "–"}s [${flag((g.secondsP90 ?? 999) <= 150)}]  model calls mean ${g.modelCallsMean?.toFixed(1) ?? "–"}, max ${g.modelCallsMax} [${flag(g.modelCallsMax <= 6)}]`);

mkdirSync("evals/results", { recursive: true });
const file = `evals/results/${summary.date.slice(0, 10)}-${label}.json`;
writeFileSync(file, JSON.stringify({ summary, results, priorQuotaAttempts }, null, 2));
console.log(`\nSaved ${file}`);
