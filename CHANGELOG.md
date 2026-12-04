# Changelog

All notable changes to Afterimage (formerly Score of You). Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions are internal milestones, not releases.

- Work that's decided but not done lives in [docs/roadmap.md](docs/roadmap.md). Items move here when finished.
- The reasoning behind each change is in [docs/adr/](docs/adr/). Measurements are in [docs/experiment-log.md](docs/experiment-log.md).

## [Unreleased]

### December 3 — P7 final evaluation recorded

- Published aggregate-only final results for product `0f9a544`: 9/9 complete ten-track playlists and valid judge outputs; film/scene fit 3.86/3.21 of 5, generation mean/median/P90 37.91/33.80/114.18 seconds.
- Documented two per-item recency failures, synthetic scene assignment, skipped integrated dev baseline and uncalibrated same-family judge limitations. No matched quality lift or all-guardrails pass is claimed.
- Updated evaluation/status/cards and closed P7 in the roadmap. Detailed playlists, scores and collected data remain local; product code and README are unchanged.

### December 3 — own-key link in the header, lyric checks in the live steps

- The live steps (and "How the agent built this") now show each lyric check that found lyrics, as "Reading the lyrics of <song>". Before, these checks ran without a line on screen.
- The "use your own Gemini key" link moved from the bottom of the questions page to the top right of every page, next to a note that the demo runs on a free shared Gemini key. Saving a key there no longer starts a run; the key is used from the next run on. When a run stops for lack of quota, the key box still opens by itself and restarts the run.

### December 3 — plan/execute (P14) on by default

- The agent requests its catalog searches together in one turn, then writes, unless `EXP_PLAN_EXECUTE=0`. The website, the evaluator and fresh clones now run the same loop; before this, only launches that set the variable used it.
- With guided lyrics on, plan/execute now has five rounds (search, lyric checks, write, one repair search, write), so a short playlist can still search again. `EXP_MAX_ROUNDS` applies only to the free loop.

### December 3 — evaluation harness follows the product length

- The live evaluator and judge now use the current playlist length (10) instead of a hard-coded 15; results record their target length.
- The run fingerprint now covers every local file the harness imports, plus the lockfile, Node version and key-slot count.

### December 3 — owner adopts explicit scene guidance

- Enabled the six P19-C soft selection preferences in agent and baseline prompts, with server-side expansion and a label-only opt-out.
- Versioned replay cache by scene policy; preserved all existing experimental snapshots and results.
- Recorded this as an owner-selected product tradeoff, not a proven quality win. P19 completed 34/36 playlists and 32/34 valid judge outcomes; the same-family judge is uncalibrated for scene fit (ADR-0025).


### December 2 — multi-scene P18 completed

- All84arms finished with valid scores: six contexts each180/180numeric ratings, with a complete no-context control.
- Recorded scene score differences and0.28-point mean absolute film-fit drift; proposed supplementary diagnostic use only, without primary-judge qualification or product change.
- Preserved all earlier outcomes and90actual HTTP attempts (84successes,6minute-limit responses).


### December 2 — P18 light scorer review

- Recorded all24first scoring outcomes: no-context12/12complete, commuting3/12complete,6incomplete and3invalid.
- Kept whole-study means unavailable and P18 unadopted; preserved null/invalid outcomes without selective resampling. Transport succeeded24times plus one429.


### December 2 — owner adopts guided lyrics

- Enabled P17-B guided lyric prompting by default in the ten-track agent, with exact full-title/full-artist retrieval r2 and evidence-only handling of excerpts.
- Preserved explicit lyric opt-out, isolated cached policies and allowed a lyric tool turn in plan/execute within its four-round budget.
- Recorded owner acceptance of latency/cost despite remaining modern-share failures and incomplete independent quality validation (ADR-0024). Frozen experiments are unchanged.


### December 2 — P17-B explicit lyric guidance reviewed

- Both fresh ten-track arms completed 12/12. Explicit guidance increased observed lyric use from 0/12 to 11/12 playlists (30 selected tracks with excerpts).
- Artist match rose from 5.00% to 8.33%, while median latency rose from 6.470 to 7.732 seconds and model HTTP requests from 42 to 52.
- Kept as a candidate: four per-item modern-share failures remain; no independent judge comparison, default change or held-out run.


### December 2 — P17 review completed

- Both optional-lyrics arms finished 12/12 exact ten-track playlists; retained all quota history.
- Only one on-arm playlist actually retrieved lyrics (four selected tracks); no demonstrated lyric benefit, six modern-share failures and one call-cap failure. P17 not adopted.


### December 2 — ten-track product default

- Adopted10 tracks by explicit owner decision following P16 completeness12/12 versus10/12; no paired quality or guardrail-pass claim.
- Shared the exact10 target across agent and baseline output; length-versioned cached replays.
- Stopped optional P16 judge follow-up; preserved the one valid score,503 history and frozen experiments.


### December 1 — isolated fixed-lite P16 measurements

- Recorded all 24 first outcomes: 10/12 exact 15-track playlists versus 12/12 exact 10-track playlists; retained both short failures.
- Reported successful-only latency, per-item guard failures and cumulative request costs with unmatched-subset caveats; judge scores pending, no product/default change.
- Fixed-lite P17 prepared; agent startup remains blocked before API access by process-inventory permissions. Daily automation canceled.


### November 27 — development experiment runners

- Added isolated offline P17 ten-track lyric-tool off/on and separate P18 context-judge batch preparation; no requests, calibration, adoption or product change.
- P17 records lyric availability and costs; new common retrieval revision requires full normalized artist/title equality. P18 binds human-review evidence and preserves incomplete scores.
- Recorded P16 owner-run quota interruption: four full outputs and one retained short outcome; resume the original checkpoint after its saved deadline.

### Added
- December 1: reason check (`lib/reasons.ts`). A "why" line that names a title the visitor didn't pick, or claims answers or a repeat song they didn't give, gets one repair round, then the bad clause is removed. A prompt line asks reasons to describe sound and mood instead of song facts. In a Claude-labeled audit, clearly wrong reasons fell from 7.4% to 2.2% (directional; see the experiment log).
- December 1: optional extra server keys (`GEMINI_API_KEY_2` to `_5`, each from a different Google project). The server uses the key whose best available model ranks highest.
- December 1: simulated user walkthrough. 7 AI personas used the live site (6 real runs): all runs returned 15 songs in ~22-47 s; it found a mobile layout bug, wrong answer labels, raw progress-log text, search and Start over issues, and repeated artists across playlists. Logged in the experiment log; the quality items are on the roadmap. Not real user feedback.
- December 1: visitors can use their own free Gemini API key when the shared demo quota runs out; the key stays in their browser. Added a from-zero [getting started](docs/getting-started.md) guide.
- November 26: completed full Amazon 2023 movie/music processing and froze all 1,352 qualifying users, with no cap. The source-separated catalogue now contains 1,382 profiles. Recorded 32 passing tests, source audits, the TV-compilation repair and concert-related shortcut flags. No model, product or original-benchmark change.
- November26: verified all1,458,248source observations against retained normalized data, checked277input/7output hashes, then deleted the processed146MBsource ZIP at owner request.
- November26: froze a local30-user source-linked cross-domain auxiliary pilot (5films/>=5artists per user), with source-bound audits, separate hidden references and27offline tests. Popular-chart/English-credit coverage and absence of human validation are explicit. Amazon incomplete prefixes were not pooled; no model/default/benchmark change.
- November26: registered owner-approved P16 ten-versus-fifteen-track experiment; clarified artist-match metrics and the Gemma judge rubric/calibration. Annotated P15’s `Live Room` title-keyword flag as unverified, rather than a confirmed wrong recording. No generation code, old result or adoption decision changed.
- November 26: documented the intended young audience (especially teens and young adults), cross-domain recommendation motivation and contemporary-discovery preference; the exact modern-share cutoff remains an unvalidated design assumption. Removed P8 local-model/fine-tuning from the active plan; historical evidence and unrelated jobs remain intact. Recorded current P5/P14/P15 aggregates and the separate ten-track candidate; no recommendation behavior or metric threshold changed.
- November18: P5 finished12 outcomes (11 exact-15, one retained14-track failure), conditional Hit3.64%; no adoption. P4 judge completed12/12 at3.92/5, preserving original scores. P11 startup violated cross-process cooldown handling and is explicitly invalid diagnostic evidence; all outcomes retained.
- Verified existing-key Hydrogen model discovery and real tool/multi-turn/streaming compatibility; added a separate development-baseline candidate without changing source, defaults or old checkpoints. Project1500RPD entitlement remains unverified.
- P5 resumed after minute/busy cooldowns and retained9/12 full outputs before explicit DAILY quota exhaustion. Three outcomes remain; conditional Hit4.44%,theme-signal hit2/50=4.00%; guardrails still fail. Checkpoint and prior rate history preserved.
- P4 themes run finished12/12 exact-15, Hit6.11%, coverage71.11%, p50/p90 20.20/50.02s. Five items fail the modern-share floor and two exceed six calls; no adoption. Conditional paired diagnostics are logged separately.
- P3 judge scoring completed11/11 eligible, mean4.02/5, without resetting earlier scores.
- P5 lyrics run started; transient per-minute quota interruptions are checkpointed distinctly from daily exhaustion and await all known cooldowns before continuation.
- Completed all r4 first outcomes: 9/12 exact-15, two preserved short failures and one connection termination; conditional Hit@15 7.41%, max call events9 and four successful items below the modern-share floor. No adoption.
- P3 zero-score run checkpointed at four full outputs, one short failure and a daily quota interruption; seven outcomes remain. Conditional Hit@15 6.67%, modern share53.33%, max call events8. Incomplete and unmatched, not a winning comparison.
- Preserved prior judge scores while scoring only missing/new outputs with identical input signatures. No recommender/metric source change.
- r4 stopped on free quota with 7/12 exact-15 outputs, two preserved short failures and three pending outcomes. Conditional Hit@15 5.71%; per-item guardrails fail, so no adoption.
- Recorded Node certificate-trust failure in the r3 continuation (3/12 complete; nine preserved infrastructure failures) and a whole-cohort r4 restart using the existing verified CA bundle (ADR-0022); no recommendation source changed.
- Diagnostic r2 Gemma scoring finished 12/12, mean 4.02/5. Daily continuation moved to 12:00 America/Los_Angeles at the owner's request.
- Final-protocol r3 baseline checkpointed after 3/12 complete outputs and a daily quota interruption; automatic continuation resumes the same fingerprint and preserves first outcomes.
- First exact15 diagnostic judge scoring completed at 4.02/5 across 11 eligible playlists; this does not establish a passing baseline.
- Live development diagnostics: exact-15 completion 11/12, then 12/12 on an intermediate repeat; neither passes the model-call guardrail. A final-protocol r3 baseline is required.
- Exploratory consistency across 11 paired complete outputs: artist Jaccard 38.79%; paired Hit@15 is 3.64% in both runs. All 12 offline regressions and production build passed after the repairs.
- Qualified judge scoring completed for 9/9 full pre-fix dev baseline playlists: 4.13/5; incomplete and quota-interrupted runs remain diagnostic.
- Qualified Gemma judge on all 12 vibe-dev items: pooled AUC 0.773 on 86 real / 86 dev-only decoy scores, above the unchanged 0.7 bar.
- Fixed `vibe-dev` / `vibe-test` split (12 / 9), and Gemma judge calibration with a fixed AUC >= 0.7 threshold.
- `EXP_LYRICS=1` exposes the implemented lyrics-check tool; `EXP_THEMES_ALL=1` enables existing themes for catalog titles. Both remain experiments, not adopted defaults.
- Evaluation checkpoints after each item, explicit `--resume`, configuration/input checks, quota-stop behavior and full-playlist completion status.
- Offline CLI regression tests for calibration isolation, incomplete scores, checkpoint persistence, quota stop, retrying failed items and resume configuration mismatch.
- [ADR-0018](docs/adr/0018-vibe-benchmark-and-test-isolation.md): use the film-vibe headline benchmark; keep all calibration inputs within dev.
- **Vibe answer key** (roadmap P16):
  - 5 fan-made "film vibe" Spotify playlists (137 tracks) from r/A24 links, read from public Spotify pages: `evals/vibe/a24_vibe_playlists.json` + datasheet.
  - `scripts/eval.mts --set vibe`.
  - YouTube: `evals/vibe/youtube_vibe.py` reads fan "<film> playlist" compilation videos and parses their timestamped tracklists (8 videos, 7 titles).
  - Reddit: `evals/vibe/reddit_vibe.py` extracts answers from 7 r/ifyoulikeblank "music that feels like <film>" threads.
  - `evals/vibe/build_vibe_set.py` merges all three into `vibe_set.json` (19 items, 241 artists), with soundtrack artists and word-like false matches removed.
  - Web: 2 hand-checked fan posts (Uncut Gems, The Lighthouse) in `web_vibe_posts.json`, with rejected candidates and reasons; the set is now 21 items, 253 artists.
  - `--set vibe` reads `vibe_set.json` and accepts films outside the A24 catalog.
- r/A24 survey (`evals/reddit/survey_a24.py`, 38,040 posts) and a hand-curated 14-thread A24 slice of r/ifyoulikeblank (`evals/reddit/a24_slice.json`).
- **Streamed playlist:**
  - The profile and each of the 15 picks appear on the page as the model writes them.
  - Every pick is checked against the candidate pool and variety rules as its line arrives.
  - [ADR-0017](docs/adr/0017-stream-playlist-as-text-lines.md)
- Switches for two more latency experiments: `EXP_PLAN_EXECUTE` (plan once, then write) and `EXP_COMPACT_TOOLS` (compact tool results), roadmap P14–P15.
- **Speed:**
  - Soundtracks are fetched by the server before the first model turn, saving a turn.
  - Finished results are cached by input (memory + `.cache/agent-results.json`, 24 h); a repeat returns instantly instead of after ~60–90 s.
  - "New playlist, same picks" button bypasses the cache (`fresh: true`).
  - [ADR-0016](docs/adr/0016-latency-quality-neutral-first.md)
- Per-turn timing in the `done` event; the eval prints turns, prefetch, first-turn and later-turn seconds, and p90.
- Switches for latency experiments: `EXP_REASONING_EFFORT`, `EXP_SHORT_OUTPUT`, `EXP_MAX_ROUNDS` (roadmap P11–P13).
- Reddit ground-truth pipeline (roadmap P1, in progress):
  - `evals/reddit/fetch_posts.py` reads all r/ifyoulikeblank posts since 2013 from the Arctic Shift archive (resumable; polite rate; descriptive User-Agent).
  - `evals/reddit/build_testset.py` matches A24 titles locally, extracts recommended artists by exact Deezer match (no LLM), writes A24 coverage, and splits dev/test. [ADR-0010](docs/adr/0010-real-data-from-ifyoulikeblank.md), [ADR-0011](docs/adr/0011-develop-on-all-films-test-on-a24.md)
  - Datasheet: [evals/reddit/DATASHEET.md](evals/reddit/DATASHEET.md).
- Eval: `--set reddit-dev | reddit-test`; NDCG@15 and artist coverage metrics. Artists named in a Reddit post aren't scored.
- Agent accepts 1–5 films and the visitor's own words (`request`).
- `EXP_MAX_SCORE_PICKS` environment switch for the soundtrack-pick experiment (roadmap P3).
- `lib/lyrics.ts`: LRCLIB client; the agent tool is available behind `EXP_LYRICS=1` (roadmap P5 evaluation pending).
- Themes for catalog titles in `lib/themes.ts`, enabled with `EXP_THEMES_ALL=1` (roadmap P4 evaluation pending).
- Engineering docs: [design doc](docs/design.md), [ADRs](docs/adr/), [system card](docs/system-card.md), [roadmap](docs/roadmap.md), [references](docs/references.md), this changelog.

### Changed
- December 1: P14 (`EXP_PLAN_EXECUTE=1`) is on for local dev. A short playlist now gets one repair search turn and one final write turn instead of failing.
- December 1: UI fixes from the clean-UI review, the simulated walkthrough and a code review:
  - mobile layout: no sticky card, two-column grid;
  - focus rings, play buttons named per song, and Enter to submit;
  - the progress log hides internal text;
  - Start over resets search and scroll;
  - search ignores punctuation and ranks exact titles first;
  - the saved card is always 9:16;
  - a rejected own key is cleared;
  - a new run cancels the previous one.
- Renamed the project from Score of You to **Afterimage**: the music a film leaves behind, which matches the vibe-over-soundtrack idea. The homepage copy now says so; the button reads "Develop"; the share image downloads as `afterimage.png`.
- All model turns stream; the `finish` tool is replaced by a line-per-pick text format.
- The model that answered last is tried first for 10 minutes, so visitors stop paying an overloaded model's 30 s timeout on every turn; one model per run also keeps Gemini's thought signatures valid.
- `get_soundtrack` is no longer a model tool; soundtracks arrive in the first message with their track ids.
- Docs reorganized into standard engineering documents: `plan.md` split into `evaluation.md` + `roadmap.md`; `engineering-notes.md` renamed `experiment-log.md`; `done.md` replaced by this changelog and the ADRs.
- Synthetic personas demoted to smoke tests; the headline metric moves to Reddit threads. [ADR-0012](docs/adr/0012-evaluation-order.md)

### Fixed
- Preserve observed short/non-quota outcomes on resume; retry only structured rate/quota interruptions with audit history, and keep final-item quota interruptions unfinished (ADR-0020).
- Enforce model cooldowns instead of re-probing blocked models as a last resort; concurrent responses cannot erase or shorten a newer block (ADR-0021).
- Judge run scoring excludes short/failed playlists, requires every artist score, reports coverage, and saves per item.
- Require all 15 grounded picks before reporting a completed playlist; short attempts use the existing repair loop ([ADR-0019](docs/adr/0019-require-fifteen-tracks-for-completion.md)). Live verification awaits the free quota reset.
- Remove the remaining named-artist example from the search-tool prompt.
- Include custom endpoint identity and source revisions in resume checks; enforce model-call guardrails per item using the maximum.
- Reject nonnumeric judge scores instead of coercing strings or booleans.
- Calibration decoys previously included held-out answer artists; they now come from dev only.
- Incomplete judge responses cannot qualify the judge.
- Evaluation clears picks when an agent retries its streamed playlist, instead of counting both attempts.
- Collected Reddit JSON and detailed evaluation results are ignored for future uploads; existing tracked historical results require separate review before publishing.
- Streamed parallel tool calls from Gemini (no `index` field) were merged into one invalid call; now matched by `id`.
- Replayed assistant messages no longer include `refusal: null`, which Gemini rejects.
- Dropped connections (`APIConnectionError`) now fall through to the next model instead of failing the run.

## [0.3.0] - 2026-10-27

### Added
- **Full A24 catalog:** all 209 released films from Wikipedia's "List of A24 films" (`lib/a24-catalog.ts`) plus Euphoria, with search on the picker.
- **M1, theme signal:** `lib/themes.ts` (each curated title's core); new `theme` signal ranked first. [ADR-0006](docs/adr/0006-theme-and-look-over-soundtrack.md)
- **M4, eval harness:** `evals/personas.json` (12 Claude-written synthetic personas + owner slot) and `scripts/eval.mts` (Hit@15, Recall@15, per-signal hit rate, seed echo, novelty, guardrails). [ADR-0009](docs/adr/0009-recommender-not-claude-for-evals.md)
- Model-switch notes in the live progress list.

### Changed
- **M2, search accuracy:** `search_tracks` reranks Deezer results by title/artist match, filters live/remix/cover versions unless asked, and flags `exact`.
- **M3, fallback:** a model out of daily quota is skipped until the reset time Google reports (kept across hot reloads); 30 s timeout before switching, 90 s for the last model.
- Code caps soundtrack picks at 2 and picks by the visitor's named artist at 1.
- Gemini chain extended to five models (free tier: 20 requests per model per day).
- Site and docs are English-only. [ADR-0015](docs/adr/0015-english-only.md)

### Fixed
- "Controller is already closed" error when a visitor leaves mid-run.
- Films without a composer no longer search for "Title undefined".

### Removed
- Chinese UI and the language toggle.
- Artist names from prompt examples (one leaked the owner's real hit). [ADR-0007](docs/adr/0007-no-artist-names-in-prompts.md)

## [0.2.0] - 2026-10-26

### Added
- **Tool-calling agent** (`lib/agent.ts`, `app/api/agent`): plans, calls catalog tools, and finishes with picks that must come from the candidate pool. [ADR-0002](docs/adr/0002-ground-picks-in-tool-results.md)
- Live progress streaming (NDJSON) and a "How the agent built this" trace on the result page.
- `look` (visual world) notes per curated film; young-audience calibration; per-track signal labels.
- Provider layer (`lib/llm.ts`): Gemini (default), GLM, Groq, Claude; Gemini model fallback chain. [ADR-0004](docs/adr/0004-gemini-free-tier-with-fallback.md)

### Changed
- Catalog tools moved from iTunes to Deezer. [ADR-0003](docs/adr/0003-deezer-for-catalog-tools.md)
- Candidate list cut from 24 to 18 in the baseline route; shorter reasons.

## [0.1.0] - 2026-10-26

### Added
- First prototype (Next.js 15 + React 19): pick five films, answer two questions, get a playlist with 30-second previews and a 9:16 shareable card.
- Single model call that names songs from memory, then iTunes verification drops made-up ones. Kept as the baseline at `/?mode=baseline`.

[Unreleased]: docs/roadmap.md
[0.3.0]: docs/experiment-log.md#9-full-catalog-m1m4-and-the-first-measured-baseline
[0.2.0]: docs/experiment-log.md#4-v1-agent-tool-calls-plus-a-whitelisted-candidate-pool
[0.1.0]: docs/experiment-log.md#2-v0-baseline-one-call-then-verify

Final eligible-output judge coverage on November 15: r4 9/9, mean 4.08/5; P3 partial cohort 4/4 eligible, mean 3.90/5. These exclude generation failures and do not make either cohort a valid complete paired comparison. No further API work is running.

November 16 update: P3 finished all 12 first outcomes with 11 exact-15 outputs and one preserved 13-track failure. Conditional Hit@15 4.85%, modern share52.12%, maximum call events8; no adoption. P4 catalog-theme experiment is now in progress on matching source/runtime. New P3 judge scores are checkpointed separately, preserving four original scores.

November16 local end state (UTC filenames November17): P4 stopped on daily free quota after four exact-15 outputs and a rate interruption; eight non-quota outcomes remain. Conditional metrics are diagnostic, model-call maximum7 fails, and no switch is adopted. Resume only the matching P4 checkpoint after reset; P3 generation is finished.

November17 reconciliation: all eleven eligible P3 outputs are fully Gemma-scored at4.02/5, retaining original scores and matching item/pick signatures. P3 generation is finished and its guardrail failures remain. P4 resumes the existing source/runtime-matched checkpoint; no winner or held-out result is available. The separately prepared CARC A/B/C study has no owner-reported array execution result yet.
