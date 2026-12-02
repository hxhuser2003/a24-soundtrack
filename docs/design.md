# Design Doc: Afterimage

- **Status:** Implemented (v0.3, evaluation on real data in progress)
- **Owner:** project owner (USC)
- **Last updated:** 2026-10-29
- **Related:** [evaluation.md](evaluation.md) · [roadmap.md](roadmap.md) · [ADRs](adr/) · [system-card.md](system-card.md) · [experiment-log.md](experiment-log.md)

## 1. Context and scope

Afterimage is a web demo: a visitor picks A24 titles (usually five), answers two optional questions ("When do you usually listen?", "A song on repeat lately?"), and gets a 15-track playlist, a short taste portrait, 30-second previews, and a shareable card. It's an unofficial fan project, built as a portfolio piece for A24.

The core problem is **cross-domain recommendation with no user history**: infer music taste from film taste, for a young audience, without recommending songs that don't exist.

The intended audience is young film/music fans, especially teens and young adults. The idea was inspired by apps that recommend across interests and media: use what someone loves in cinema to open a route into music discovery. Contemporary songs receive deliberate emphasis for that audience, with room for older matches. The precise release-year quota is an unvalidated policy choice, not a demographic fact.

## 2. Goals and non-goals

**Goals**
- Recommend songs a fan of the chosen films would plausibly love, judged against real human recommendations (Hit@15 on Reddit threads; [evaluation.md §4](evaluation.md)).
- **Never** recommend a song that doesn't exist (hallucination rate 0%).
- Make the reasoning visible: each track says why it was picked and which signal it came from; the agent's steps stream live.
- Run at zero cost on free-tier APIs; finish a run in about 90 s or less (p50).
- Measure every change with the same automatic metrics.

**Non-goals**
- User accounts, listening history, or saving playlists to Spotify/Apple Music.
- Training or hosting our own model; the former fine-tuning experiment has been removed from the active plan.
- A public, high-traffic launch (free-tier quotas and an in-memory rate limiter assume a demo audience).
- Languages other than English ([ADR-0015](adr/0015-english-only.md)).

## 3. Design overview

```
Browser (React 19 / Next.js 15)                         Server (Next.js route handlers)
┌──────────────────────────────┐   POST /api/agent    ┌─────────────────────────────────────────┐
│ pick films → 2 questions     │ ───────────────────▶ │ validate input, rate limit              │
│ live progress list           │ ◀─── NDJSON stream ─ │ runAgent()                              │
│ result: portrait, 15 tracks, │                      │   ├─ LLM turn (lib/llm.ts, fallback)    │
│ previews, card, trace        │                      │   ├─ tool calls (lib/tools.ts → Deezer) │
└──────────────────────────────┘                      │   ├─ candidate pool (IDs)               │
                                                      │   └─ streamed lines → whitelist + rules │
                                                      └─────────────────────────────────────────┘
```

### 3.1 Components

| Component | File | Responsibility |
|---|---|---|
| Picker, questions, result UI | `app/page.tsx`, `app/globals.css` | All 210 titles with search; streams events; renders tracks, signal labels, previews, PNG card |
| Agent API | `app/api/agent/route.ts` | Validates input, rate-limits per IP, streams `AgentEvent`s as NDJSON; survives the client leaving |
| Agent loop | `lib/agent.ts` | System prompt (signals, audience calibration), tool definitions, up to 6 streamed turns, line-by-line pick validation (`PickCollector`) |
| Catalog tools | `lib/tools.ts` | Soundtrack lookup (run by the server before turn 1), and the model's tools `search_tracks`, `related_artists`, `artist_top_tracks`, all over Deezer; every result enters the candidate pool; responses cached |
| Result cache | `lib/result-cache.ts` | Replays a finished run for identical input (24 h, memory + `.cache/`); `fresh: true` bypasses it |
| Lyrics check | `lib/lyrics.ts` | LRCLIB excerpts for theme verification (written, not yet wired in; roadmap P5) |
| Provider layer | `lib/llm.ts` | Gemini/GLM/Groq via the OpenAI-compatible API, Claude via the Anthropic SDK; fallback chain; error mapping |
| Film data | `lib/a24-catalog.ts`, `lib/films.ts`, `lib/themes.ts` | 209 films from Wikipedia + Euphoria; curated `music`, `look`, `themes` notes for 24 titles |
| Baseline route | `app/api/generate/route.ts`, `lib/itunes.ts` | v0: one call naming songs, then iTunes verification; at `/?mode=baseline` for comparison |
| Evaluation | `scripts/eval.mts`, `evals/` | Personas and Reddit sets, metrics, results JSON ([evaluation.md](evaluation.md)) |

### 3.2 Request flow

1. The visitor submits film IDs (1–5) and optional answers. The server rejects unknown IDs and over-limit IPs.
2. If the same input finished in the last 24 h, the saved events are replayed (< 0.1 s). Otherwise `runAgent` **fetches every title's soundtrack in parallel** (≈ 0.6 s) and sends the system prompt plus a user message listing:
   - each film's **themes, look, music** (or "use what you know" for uncurated titles);
   - the two answers and, in evals, the visitor's own words;
   - the soundtrack tracks with their ids.
3. **Turn loop (≤ 6 turns).** The model calls tools, usually several in parallel. Each call:
   - runs against Deezer (cached);
   - adds returned tracks to the **candidate pool** under IDs like `dz:12345`;
   - returns a compact result to the model;
   - emits a `tool` event to the page.
4. **Streamed playlist** ([ADR-0017](adr/0017-stream-playlist-as-text-lines.md)). When done searching, the model writes plain text, one JSON object per line: a profile line (archetype, tagline, portrait, four taste axes), then picks as `{id, signal, why}`. As each line arrives, code enforces:
   - ID in the pool ([ADR-0002](adr/0002-ground-picks-in-tool-results.md));
   - no duplicate songs;
   - ≤ 2 per artist;
   - ≤ 2 `score` picks;
   - ≤ 1 pick by the artist the visitor named.

   Valid picks go to the page immediately. With fewer than 10, the model is told why, searches more and rewrites the list. The last turn forbids tools.
5. The server streams `profile`, then each `track`, then `done` with stats (turns, tool calls, pool size, rejected IDs).

### 3.3 The signals

| Signal | Source | Rank |
|---|---|---|
| `theme` | What the films are about (`themes`); songs whose lyrics and mood say the same thing | 1 |
| `visual` | The films' look and online fan culture (`look`) | 2 |
| `you` | The visitor's answers, especially the song on repeat | 3 |
| `score` | Soundtracks and needle drops; context, capped at 2 picks | 4 |
| `bridge` | Connects several of the above | — |

Rationale and evidence: [ADR-0006](adr/0006-theme-and-look-over-soundtrack.md). Synthetic evals: theme picks hit 53%, score picks 8%.

### 3.4 Model access and fallback

`lib/llm.ts` runs the Gemini chain `3.8-flash → 3.6-flash → 3.5-flash → 3-flash-preview → 3.5-flash-lite`. The model that answered last is tried first for 10 minutes, which avoids repeating an overloaded model's timeout ([ADR-0016](adr/0016-latency-quality-neutral-first.md)).

| Failure | What happens |
|---|---|
| 503 / timeout / dropped connection | Skip the model for 10 min, try the next |
| 429 daily quota | Skip until the reset time Google reports |

Timeouts are 30 s for early models and 90 s for the last. Skip state lives on `globalThis` so dev hot reloads keep it. Every switch is streamed to the page. [ADR-0004](adr/0004-gemini-free-tier-with-fallback.md)

## 4. Alternatives considered

| Alternative | Why not |
|---|---|
| One call naming songs, then verify (v0) | Model can only use memory; verification filters after the fact; kept as the baseline |
| Hand-curated song database | Owner's constraint: no hand-picking; doesn't scale to 210 titles |
| Spotify Web API for catalog / recommendations | Recommendations and audio features closed to new apps; requires user OAuth for useful data |
| iTunes for tools | ~20 requests/min starved parallel searches ([ADR-0003](adr/0003-deezer-for-catalog-tools.md)) |
| Mining fan playlists for aesthetic co-occurrence (Deezer) | Name collisions ("Pearl" → Pearl Jam) and an older, European user base; Ethel Cain absent ([experiment-log §5.3](experiment-log.md)) |
| Fine-tuning our own model for the demo | Less world knowledge than API models; needs GPU hosting ([ADR-0014](adr/0014-api-models-fine-tuning-as-experiment.md)) |
| Lowering model thinking for speed | Possible quality loss; streaming solves perceived latency ([ADR-0005](adr/0005-default-thinking-plus-streaming.md)) |

## 5. Cross-cutting concerns

**Security**
- API keys live in `.env.local` (git-ignored) and are used only server-side; the browser never sees them.
- Input is validated: known film IDs only; free text is truncated.

**Privacy**
- No accounts, cookies or stored user data. Requests are not persisted.
- The Reddit eval data is public and stays local.
- On Gemini's free tier, Google may use prompts to improve its products; prompts contain only film names and short answers.

**Cost and quotas**
- $0 on the Gemini free tier (20 requests per model per day, 5 models), about 15 agent runs a day.
- Rate limit: 30 runs per IP per day, in memory. It resets on restart and isn't shared across serverless instances; fine for a demo.

**Latency**
- p50 is about 40–90 s, dominated by model turns and queueing. Mitigations: soundtrack prefetch, parallel tool calls, a turn cap, streaming, fast fallback with a sticky model, and a result cache for repeats.
- Further cuts (lower thinking, shorter output, fewer turns) are experiments, roadmap P11–P13.

**Reliability**
- Tool failures return empty results rather than errors.
- Model failures fall through the chain, then surface as a friendly "busy" message.
- If the client disconnects, the stream stops cleanly.

**Third-party etiquette and licensing**
- Deezer and iTunes previews are linked and streamed from their CDNs, never re-hosted.
- Lyrics: only short excerpts go to the model; nothing is shown or stored.
- Reddit data comes from a research archive at a polite rate with a descriptive User-Agent ([datasheet](../evals/reddit/DATASHEET.md)).

**Accessibility**
- Buttons carry `aria-pressed` and labels.
- Color contrast relies on curated palettes; uncurated titles use a fixed set of high-contrast pairs.

**Observability**
- Server logs record model switches, failures and run duration.
- Every eval run writes a JSON result to `evals/results/`.

## 6. Testing and evaluation

- **Type safety:** `tsc --noEmit` on every change.
- **Offline evaluation:** `scripts/eval.mts`, with metrics, guardrails and thresholds defined in [evaluation.md](evaluation.md):
  - Reddit dev/test sets are the headline ([ADR-0010](adr/0010-real-data-from-ifyoulikeblank.md), [ADR-0011](adr/0011-develop-on-all-films-test-on-a24.md));
  - synthetic personas are smoke tests.
- **Manual checks:** the browser flow after UI changes, and spot checks of extracted Reddit answers (roadmap P1).

## 7. Open questions

Tracked in [roadmap.md](roadmap.md): whether score picks should be 0 (P3), whether themes help uncurated titles (P4), the lyrics check (P5), judge reliability (P6).
