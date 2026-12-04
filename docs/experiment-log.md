# Experiment Log: Afterimage

A lab notebook: what was tried, in order, what was measured, and what was learned, including approaches that were dropped. The resulting decisions are recorded as [ADRs](adr/), shipped changes in the [CHANGELOG](../CHANGELOG.md), open work in the [roadmap](roadmap.md).

Last updated: 2026-10-29 (renamed from engineering-notes.md)

---

## 0. Architecture in one line

> The visitor picks films → a **tool-calling agent** retrieves candidates from real music catalogs (soundtracks, related artists, search) → the model may only choose track ids those tools returned, enforced in code → every step streams to the page.

This follows the retrieve → rank → explain split of production recommender systems. The LLM interprets intent, plans retrieval, ranks and writes the reasons. It never invents song titles.

---

## 1. Starting point: why the LLM can't just name songs

**Problem:** LLMs confidently invent songs. In testing, a model suggested "Glass Ocean Lullaby" by Phoebe Bridgers, which does not exist.

**Research:** Spotify Research's [Text2Tracks (2025)](https://www.alphaxiv.org/overview/2503.24193) reached the same conclusion: language models generating track titles directly perform poorly. They instead give each track a "semantic ID" and let the model output only IDs. IDs built from collaborative-filtering data beat content-based IDs by 48%. [GLIDE (2026)](https://arxiv.org/abs/2603.17540) put the same idea into production for podcast discovery at Spotify.

**We can't train the model, but we can reproduce the constraint in engineering:** every candidate in the pool has an id, `finish` only accepts ids from the pool, and the check lives in code (`lib/agent.ts`), not just in the prompt.

**Spotify's shipped product:** [Prompted Playlist](https://techcrunch.com/2026/01/22/spotify-brings-ai-powered-prompted-playlists-to-the-u-s-and-canada/) opened as a beta in the US and Canada in January 2026. It works the same way: the LLM reads intent, then picks from the real catalog using listening history, with a one-line reason per song. This project has no listening history, so five films plus two questions stand in for it.

---

## 2. v0 baseline: one call, then verify

`app/api/generate/route.ts` (reachable at `/?mode=baseline`)

1. One model call returns the profile and candidate song names (24 at first, later 18).
2. Each song is checked against the iTunes Search API; anything not found is dropped.
3. If fewer than 15 survive, the model is asked once for more.

**Measured (Gemini free tier):** good quality, all 15 tracks verified. One request, however, queued at Google for **487 seconds**.

**Limits:** the model can only draw on memory, and verification only filters after the fact. Nothing steers the model toward where to look.

---

## 3. Model providers: lessons from the free tier

| When | Symptom | Cause | Fix |
|---|---|---|---|
| First call | 404 | `gemini-2.5-flash` no longer open to new users | Switched to `gemini-3.8-flash`, as the error suggested |
| Second call | Request hung for 8 minutes | Free model overloaded and queuing; SDK waits up to 10 minutes and retries | 45-second timeout, no automatic retry |
| Repeatedly | 503 "high demand" | Peak-time overload | **Model fallback chain**: if one model is overloaded, try the next and skip the busy one for 10 minutes |
| After a day of testing | 429 | **Free tier allows 20 requests per model per day**; one agent run uses 5–6 | Chain extended to 5 models, roughly 15 runs a day |

Also:
- A school Google Workspace account had AI Studio disabled; the key came from a personal Gmail account.
- The free tier never turns into paid usage unless a payment method is attached to the Cloud project.
- GLM, Groq and Claude are wired in too (`LLM_PROVIDER`). The first two use the OpenAI-compatible API; Claude uses the Anthropic SDK.

**Takeaway:** the free tier is fine for a demo. Record a backup video before presenting, in case of an overload at the wrong moment.

---

## 4. v1 agent: tool calls plus a whitelisted candidate pool

`lib/agent.ts`, `lib/tools.ts`, `app/api/agent/route.ts`

**Tools:**
- `get_soundtrack(film_id)`: tracks from the official soundtrack and score albums
- `search_tracks(query)`: confirm a specific song the model has in mind
- `related_artists(artist)`: collaborative filtering, "people who play X also play Y"
- `artist_top_tracks(artist)`: an artist's most-played tracks
- `finish(...)`: submit the profile and 15 tracks, using pool ids only

**Rules in code:** at most two tracks per artist and no duplicates. If fewer than 10 picks are valid, the agent is told why and keeps searching.

**Streaming:** the server emits newline-delimited JSON events; the loading screen shows each agent step live, and the result page includes the full trace.

### 4.1 Catalog source: iTunes → Deezer

| | iTunes Search | Deezer API |
|---|---|---|
| Key | None needed | None needed |
| Rate limit | ~20 requests/minute | 50 requests/5 seconds |
| Related artists | No | Yes (collaborative filtering) |
| Soundtrack hits | Loose matching misfired (Moonlight → Persona 3) | 22 of 24 titles found, no mismatches |

**Observed problem:** with iTunes, the agent's parallel searches hit the rate limit, so real songs such as Blur's "Tender" came back as "no match" and cost extra turns.

**Soundtrack matching rule:** the album name must start with the film title and contain words like original / motion picture / score / HBO. The search term is the film title plus the composer.

### 4.2 Measured runs

| Version | Picks | Time | Turns | Tool calls | Pool size | Rejected ids |
|---|---|---|---|---|---|---|
| v1 (iTunes) | Moonlight, Midsommar, TV Glow, Aftersun, Mid90s | 94s | 6 | 33 | 134 | 0 |
| v1 (Deezer) | Same | 93s | 5 | 28 | 183 | 0 |
| v1 (Deezer, in the browser) | Lady Bird, Past Lives, Aftersun, Minari, Eighth Grade | ~90s | 5 | 25 | 151 | 0 |

---

## 5. Score and collaborative filtering aren't enough: adding "visual" and "audience" signals

### 5.1 Problem

Looking only at a film's music produces the wrong answer. A real listener:

> Loves Pearl and The Witch, loves Ethel Cain, never listens to old songs.

A "score + collaborative filtering" approach would suggest 1918 parlor songs or 17th-century hymn-like pieces, because they match the films' periods. But what moves this person is the **look and mood** (Southern Gothic, religious repression, farm horror), and what they actually listen to is contemporary Southern Gothic music.

### 5.2 Research: who is A24's audience?

Reliable public data is scarce. Ordered by how much it can be trusted:

- **Letterboxd users (where A24's core audience gathers):** about half are under 35, and 18–24 is the largest group ([YPulse, 2024](https://www.ypulse.com/newsfeed/2024/03/06/letterboxd-successfully-used-virality-to-gain-a-huge-loyal-gen-z-userbase/); [The Mancunion, 2026](https://mancunion.com/2026/05/29/letterboxd-student-habits-and-opinions/)). This is a proxy, not A24's own data.
- **Gen Z awareness of A24 (Morning Consult, Dec 2022):** 8% very favorable, 65% had never heard of it ([Statista](https://statista.com/statistics/1383375/generation-z-opinion-a24-us)). Young people who know A24 are a small, loyal group.
- **"65% of A24's core audience is 18–34":** appears only in an unsourced business blog ([source](https://canvasbusinessmodel.com/blogs/target-market/a24-target-market)). **Not used.**
- **Single-film audiences:** coverage reports that Civil War's (2024) largest opening-weekend group was in the 18–34 bracket ([Boxoffice Pro](https://www.boxofficepro.com/weekend-box-office-civil-war-takes-hold-at-the-top-in-record-opening-weekend-for-a24/)).

**Conclusion:** the audience clearly skews young, but there is no exact breakdown. The design uses one soft rule, "lean toward contemporary artists by default," rather than a hard-coded age split.

### 5.3 Tried and dropped: mining user playlists

**Idea:** search Deezer for user playlists like "southern gothic", "folk horror" and "A24 horror", and count which songs co-occur. In effect, collaborative filtering over aesthetics.

**Result:** unusable.
- The most frequent artists in "southern gothic" playlists were King Dude, 16 Horsepower, Johnny Cash… **Ethel Cain never appeared**, and the mix skewed old.
- "A24 horror" matched an unrelated punk playlist.
- "folk horror aesthetic" and "coquette horror" returned nothing.

**Likely cause:** Deezer's user base skews European and older, and doesn't overlap with A24's young audience.

**Possible alternatives:** Last.fm tag data (needs an API key), or cross-checking against playlists from TikTok or Letterboxd. Listed as future work.

### 5.4 Final approach

1. **Each film in `films.ts` gets a `look` field** describing its visual world (palette, era, setting, mood, subculture) **with no artist names**, so nothing is hand-picked. The model translates the look into music.
2. **Three signals in the prompt:**
   - `score`: the score and needle drops
   - `visual`: the look, plus the film's online fan culture (mood boards, edits, playlists)
   - `you`: the visitor's answers, especially the song on repeat
3. **Audience calibration:** by default most picks come from artists active since 2015. Older songs only when they are iconic needle drops from the chosen titles, or when the visitor's answers show they like older music. **Picking an old song just because it matches a film's period is explicitly ruled out.**
4. **Each track is labelled with its signal:** "From the score / From the look / From your answers / Bridge", so the reasoning is visible on the page.

### 5.5 Measured

Picks: Pearl, The Witch, Midsommar, Hereditary, I Saw the TV Glow; both questions left blank (testing the default behavior).

- **64 seconds**, 4 turns, 21 tool calls, pool of 122, 0 rejected.
- **Visual signal:** Ethel Cain "Ptolemaea" (reason given: its Southern Gothic horror mirrors Pearl's blood-soaked farm dreams), Weyes Blood, SPELLLING, Snail Mail.
- **Bridge:** Chelsea Wolfe, King Woman, Boy Harsher.
- **Only one older song outside the score picks** (The Walker Brothers, 1978).
- **Note:** score picks took 7 of 15, above the target of roughly a third. The prompt's ratio still needs tuning.

---

## 6. Trade-off: thinking effort

Gemini 3.x Flash is a thinking model. Lowering thinking would speed it up but might hurt recommendation quality. **Decision: keep the default.** Speed is handled at the experience level with streamed progress: total time is the same, but the visitor always sees movement.

---

## 7. Product scope

The demo is English-only. A Chinese mode existed early on and was removed to keep the product and its copy focused on A24's audience.

---

## 8. First real user test, and the case for metrics

**Run:** the project owner picked Pearl, The Witch, Midsommar, Hereditary and Ex Machina, with Ethel Cain on repeat. The run took 196 s: the three top Gemini models had used their daily quota or were overloaded, so it ended on `gemini-3-flash-preview` and used all 6 turns.

**Result: 2 of 15 tracks liked.**
- Another Ethel Cain song: not a real win, since they named her.
- Paris Paloma "Labour": a real win, matched on **theme** (female rage), not on score or look.

**Owner's diagnosis:** the soundtrack matters little. What draws them is a film's aesthetic and its core: Pearl's feminism, The Witch's decay.

**Other problems seen in the trace:**
- The model fetched soundtracks across two turns instead of all at once.
- Some searches matched the wrong version of a song (Fever Ray → a NAW cover; Oneohtrix Point Never "Chrome Country" → "Along").

**Decision:** "do I like it?" can't be the yardstick for a demo; it needs automatic metrics that every change is measured against. Research on how similar projects evaluate (TalkPlay-Tools, Text2Tracks, CPCD, RecSys 2018 / 2025, an LLM-as-judge paper) and on available ground-truth data is in [evaluation.md](evaluation.md); open work in [roadmap.md](roadmap.md).

**Data sources checked and rejected for ground truth:**
- Deezer playlists named after films: name collisions ("Pearl" → Pearl Jam, "The Witch" → The Witcher).
- Douban cross-domain data: anonymized ids only.
- Amazon reviews: few users overlap across movies and music.

No public dataset links A24 film taste to music taste.

---

## 9. Full catalog, M1–M4, and the first measured baseline

**Full catalog.** All 209 released A24 films are now pickable, parsed from Wikipedia's "List of A24 films" into `lib/a24-catalog.ts`, plus Euphoria. The 24 curated titles keep their notes; the rest have only a title and year, and the agent uses its own knowledge of them. The picker gained a search box.

**M1, theme signal.** `lib/themes.ts` gives each curated title its core in a few phrases (no artist names). The prompt ranks signals theme > visual > you > score. Code caps score picks at 2 and the artist the visitor named at 1.

**M2, search accuracy.** `search_tracks` reranks Deezer results by how many title and artist words the query contains, filters live/remix/cover versions unless asked for, and flags `exact`. In a real run the agent searched Fever Ray "If I Had a Heart", got a NAW cover flagged "closest match", and **did not pick it**.

**M3, faster fallback.** Daily-quota 429s are skipped until the reset time Google reports, and that state survives hot reloads. Early models get a 30 s timeout. Each switch shows in the progress list ("gemini-3.8-flash is busy, switching to gemini-3.6-flash"). Leaving mid-run no longer throws "Controller is already closed".

**Prompt leak caught.** The M1 prompt quoted Paris Paloma's "Labour" as an example of a theme match. That was the owner's one real hit, so any later evaluation of their persona would have been inflated. Prompts now describe examples without naming artists.

**First real run after M1–M3** (owner's picks; Ethel Cain on repeat; before the leak fix): 105 s, 6 turns. Signal mix 6 theme / 4 visual / 2 bridge / 2 score / 1 you, versus 7 score picks in the earlier version.

**M4, eval harness.** `evals/personas.json` has 12 synthetic personas written by Claude (a different model family from the Gemini recommender) plus a slot for the owner. `scripts/eval.mts` computes every metric in evaluation.md §4.

First single-persona smoke test (s03 R&B night): Hit@15 47%, Recall@15 37%. Hit rate by signal: theme 80% (4/5), visual 60% (3/5), score 0% (0/2). All guardrails pass.

### 9.1 Baseline v1 (M1–M3, Gemini fallback chain, 6 synthetic personas)

Results in `evals/results/2026-10-27-m1-m3-baseline*.json`. Three personas first failed with "Connection error": dropped connections weren't treated as "try the next model". Fixed (`APIConnectionError` → busy) and rerun.

| Persona | Hit@15 | Recall@15 | Post-2015 | Time | Model calls |
|---|---|---|---|---|---|
| s01 gothic folk | 53% | 42% | 80% | 89 s | 9 |
| s02 sad indie | 27% | 21% | 60% | 41 s | 4 |
| s03 R&B night | 53% | 42% | 100% | 37 s | 4 |
| s04 hyperpop | 50% | 37% | 79% | 82 s | 10 |
| s07 slasher pop | 20% | 16% | 93% | 11 s | 6 |
| s10 ambient modern | 15% | 11% | 77% | 25 s | 6 |
| **Mean** | **36%** | **28%** | **82%** | p50 ≈ 39 s | 6.5 |

**Hit rate by signal (pooled):**

| Signal | Hit rate | Hits / picks |
|---|---|---|
| theme | **53%** | 16/30 |
| visual | 42% | 11/26 |
| bridge | 25% | 3/12 |
| you | 14% | 1/7 |
| score | **8%** | 1/12 |

**Readings:**
- **The data backs the owner's intuition:** score picks almost never land (8%), theme picks land most (53%). Next experiment: drop score picks entirely, cap 2 → 0.
- **The two weakest personas lean on films without curated notes:** s07 (X, MaXXXine, Talk to Me, Heretic) and s10 (The Brutalist, A Ghost Story). Hypothesis: titles without `themes`/`look` get vaguer reasoning. Test: write themes for those titles and rerun only s07 and s10.
- **Guardrails:** 0 hallucinated, 0 wrong versions, post-2015 82%. Model calls averaged 6.5, just over the ≤ 6 target, because busy models cost extra attempts.
- **Caveats:** these are synthetic personas, and mainstream tastes (s03, s04) are easier to hit than niche ones. Six personas is a small sample; treat differences under ~10 points as noise.

---

## 10. Latency: where the time goes, and the first fixes

**Profile** (from earlier runs): a run is 60–200 s, almost all of it model time.

| Phase | Time |
|---|---|
| Waiting out overloaded models | 0–90 s (30 s per busy model) |
| First turn | 7–48 s |
| Each later turn | 3–20 s |
| Finishing turn (portrait + 15 reasons) | 20–40 s |
| All Deezer calls | < 1 s |

**Shipped** ([ADR-0016](adr/0016-latency-quality-neutral-first.md)):
- Soundtracks prefetched by the server (saves a turn).
- Sticky last-healthy model.
- 24 h result cache.

**Measured** (Aftersun, Past Lives, Lady Bird, Minari, Eighth Grade; "Commuting"):

| Measure | Value |
|---|---|
| Total | 84 s |
| Prefetch | 0.6 s |
| Turns | 37.3 / 5.6 / 2.7 / 9.2 / 6.3 / 19.2 s |
| First turn | Included a switch from an overloaded gemini-3.5-flash |
| Rejected ids | 0 |
| Repeat request (cache) | 0.07 s |

**Second real run** (in the browser, different picks): **25.4 s, 3 turns, no model switching**. The sticky model went straight to `gemini-3-flash-preview`, which had answered the previous request.

**Smoke test** (persona s03, after the change; `evals/results/2026-10-29-smoke-latency-fixes.json`):

| Measure | Value |
|---|---|
| Hit@15 | 33% (earlier runs 47% and 53%) |
| Recall@15 | 26% |
| NDCG@15 | 45% |
| Guardrails | all pass |
| Total / turns | 72 s, 4 turns |
| Prefetch | 1.1 s |
| First turn | 35.8 s, including a 30 s timeout on busy gemini-3.8-flash: the eval runs in its own process, so it doesn't share the server's sticky model |
| Later turns | 9.6 s each |

A single persona varies a lot between runs (47% vs 53% on identical code), so this isn't evidence of a regression. The reddit-dev baseline (roadmap P2) includes these changes and is the real check.

**Observation (first run):** the agent used all 6 turns. Capping turns (roadmap P13) is the most promising experiment. Lower thinking (P11) and shorter output (P12) are the others. All three wait for reddit-dev ([ADR-0012](adr/0012-evaluation-order.md)).

### 10.1 Research: how other projects keep end-to-end latency down

| Method | Who | Evidence | Our status |
|---|---|---|---|
| **Plan once, run tools in parallel, then answer** instead of a think → act → observe loop | [LLMCompiler](https://github.com/SqueezeAILab/LLMCompiler) (ICML 2024), [ReWOO](https://github.com/billxbf/ReWOO) | LLMCompiler: up to 3.7× faster and 6.7× cheaper than ReAct; 1.35× faster than OpenAI parallel function calling | ⚠️ We already parallelize *within* a turn, but run up to 6 sequential turns. A planner-executor version would need 2–3 model calls |
| **OpenAI's 7 principles:** process tokens faster, generate fewer tokens, use fewer input tokens, make fewer requests, parallelize, make users wait less, don't default to an LLM | [OpenAI latency guide](https://developers.openai.com/api/docs/guides/latency-optimization) | Vendor guidance | Partly: parallel tools ✅, streaming ✅, cache ✅, fewer tokens (P11/P12), fewer requests (P13) |
| **Prompt-prefix caching** | [Gemini implicit caching](https://developers.googleblog.com/en/gemini-2-5-models-now-support-implicit-caching/) | Automatic on a shared prefix (≥ 1,024 tokens on Flash); cuts cost and latency | ✅ for free: our system prompt and tool list are a stable prefix. Keep it stable, with variable parts at the end |
| **Semantic cache** (similar, not just identical, requests) | [GPTCache](https://github.com/zilliztech/GPTCache) (8k★) | Skips the model entirely on a hit | Exact-match cache shipped; semantic matching (same films, reworded answers) possible |
| **Two-stage retrieve → small rerank**; the LLM only scores a short list | LLM recommender reviews ([arXiv:2507.21117](https://arxiv.org/pdf/2507.21117)), [CoRanking](https://arxiv.org/pdf/2503.23427) | Standard production pattern | Our agent does retrieval *through* the LLM; roadmap P8 (small reranker) moves toward this |
| **Distill into a small model** | LinkedIn ([arXiv:2502.14305](https://arxiv.org/html/2502.14305v2)) | 8B distilled model within 0.06% AUC of a 100B+ model; pruning gave > 28% faster prefill | Out of scope for the demo (ADR-0014); relevant to P8 |
| **Stream partial output** | LLMCompiler streaming mode; common UX practice | Lower perceived wait | Steps stream ✅; tracks appear only after `finish`; could stream as `finish` generates |
| **Start work before the user asks** (speculative prefetch) | Common web practice | Hides work behind user think time | Soundtracks could be fetched when five films are picked, while the visitor answers the questions |

**Takeaway:** our biggest remaining cost is **the number of sequential model turns (up to 6)**. The literature's main answer is a planner-executor design (LLMCompiler/ReWOO): one call plans every search, tools run in parallel, one call picks and writes. That's 2–3 calls instead of 6. It's a bigger change than P11–P13, and it trades away some adaptivity (reacting to what a search returned), so it should be an experiment on reddit-dev too.

### 10.2 Streaming the playlist

**Finding:** Gemini doesn't stream tool-call arguments. A 15-pick `finish` call arrived as one chunk after 24 s. Streamed tool calls do keep thought signatures, and text streams.

**Change:** the playlist is written as text lines, checked one by one ([ADR-0017](adr/0017-stream-playlist-as-text-lines.md)).

**Bugs hit on the way:**
- `400 Value is not a string: null` from a replayed `refusal: null`.
- `400 invalid argument` because Gemini's parallel tool-call chunks carry no `index`, so three calls were merged into one.

**Run** (Moonlight, Waves, Euphoria, Good Time, Uncut Gems; "Driving at night"):

| Measure | Value |
|---|---|
| Total | **29.4 s** |
| Turns | 3 (8.2 / 3.3 / 16.3 s) |
| Prefetch | 0.6 s |
| Profile shown at | 27.2 s |
| 15 picks shown | 27.3–29.4 s |
| Rejected ids | 0 |
| Cached replay in the browser | 0.1 s |

The final turn is mostly thinking before writing, so streaming saved a few seconds of perceived wait here, not the 20–40 s first estimated.

**Smoke test** (s03): Hit@15 60%, NDCG@15 71%, theme picks 5/6 and visual 4/4 hits; guardrails all pass; 64 s, 4 turns, first turn 36.8 s including a 30 s timeout on busy 3.8-flash.

---

## 12. Reddit answer key: the real data is thin

- **Fetched:** 253,469 r/ifyoulikeblank posts (2013 to now).
- **Matching:** a naive title match found 1,053 "A24" threads, mostly song names and plain words. Stricter rules left 72 genuine music requests across 35 titles ([datasheet §2](../evals/reddit/DATASHEET.md)).
- **Answers:** fetching them left 20 threads with ≥ 3 recognized artists, and a hand check of all 20 found only ~10–12 usable. Many genuine requests got no answers at all; others asked for movies, so film titles were extracted as artists.
- **Implication:** an A24-only test set of ~10 threads can't separate a 3-point improvement from noise. The general pool (3,142 film → music threads, not yet answer-fetched) is the realistic source of statistical power.

---

## 13. Does Reddit measure what we want? Checking r/A24

**Concern (owner):** r/ifyoulikeblank answers are "music like this film's soundtrack", not "music that fans of this film actually like". The spot check agrees: Green Room → more punk; Hereditary → more ambient scores; Under the Skin → more experimental electronic. That rewards the soundtrack signal this project deliberately demoted ([ADR-0006](adr/0006-theme-and-look-over-soundtrack.md)). Plan 1 (general Reddit benchmark) was paused, and r/A24 was checked for threads about A24 fans' own music taste.

**Data:** all 38,040 r/A24 posts (Arctic Shift, `evals/reddit/survey_a24.py`). 1,586 mention music.

| Kind | Posts | With ≥ 10 comments | Examples |
|---|---|---|---|
| A. Fans' own music taste | 14 | 4 | "Favorite music artists because of A24 films?" (10 comments); "What music do you think Beau would listen to?" (75) |
| B. Film → vibe / playlists | 33 | 3 | "Made a playlist based off The Lighthouse"; "I made a Pearl/X playlist"; "70's songs that feel like they should be A24 films" |
| C. Soundtracks and needle drops | 595 | 154 | "Which A24 film has the best soundtrack?" (168) |
| Other music mentions | 944 | 227 | Mostly off-topic matches |

**What the answers contain:**
- "Favorite music artists because of A24 films?": again the **composers** (Colin Stetson, The Haxan Cloak, Disasterpiece), plus one "more Creedence after Green Room".
- "What would Beau listen to?": mostly jokes ("hours of whale sounds", "this a math rock mf").
- Fan playlists are Spotify links, so the songs aren't in the post text.

**Conclusion:** public Reddit has almost no per-person "A24 taste → own music taste" data. Both subreddits mostly measure soundtrack similarity. The construct we care about needs data collected from people directly: their favourite A24 films plus their real listening (e.g. top artists / Spotify Wrapped), or Route B (ListenBrainz listeners with inferred film picks). The 14-thread hand-curated A24 slice (`evals/reddit/a24_slice.json`, 8 "soundtrack" + 6 "taste" requests) is kept as a small secondary check.

### 13.1 The "film vibe → music" posts are valid, but the songs live in playlists

The owner's target is the film's *vibe*, so category B (film → vibe playlists) is the right kind of data. Reading those posts and their answers:

| Post | What it says |
|---|---|
| A playlist "full of songs that make you feel like you're in" The Lighthouse (15 comments) | Comments mention Slint, Duster, Tom Waits; every song comes from an album with black-and-white cover art |
| "I made a Pearl/X playlist" | Fan vibe playlist |
| "Black Boys Look Blue in MOONLIGHT" | Playlist inspired by the film |
| Playlists inspired by C'mon C'mon, Mid90s, "after you finish Waves and feel empty" | Same |
| "70's songs that feel like they should be A24 films" | Elton John "All the Young Girls Love Alice"; a commenter adds Supertramp "Goodbye Stranger" for Beau Is Afraid |

**Limits:**
- There are about 10 such posts.
- The songs are inside linked **Spotify** playlists, not in the post text.

**Spotify is closed to us.** Since the [February 2026 Web API changes](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide), Development Mode apps can read playlist items **only for playlists the user owns or collaborates on**. Other fans' playlists can't be read without extended (business) access. Development Mode also needs a Premium owner, and search is capped at 10 results per page.

**Candidate: YouTube.** Fan "vibe" playlists and "POV: you're in an A24 movie" compilations are common there, and the YouTube Data API can read any public playlist. The free key gives 10,000 units/day (search = 100 units, playlist items = 1). Not yet verified: web search doesn't index YouTube playlists, so this needs an API key to test.

### 13.2 Collecting the vibe playlists

**Seven r/A24 posts** link to fan "film vibe" playlists on Spotify. The pages were read in a browser while logged out, which shows only the first ~29 tracks.

**Kept: 5 playlists, 137 tracks.**

| Film | Artists in the playlist (examples) |
|---|---|
| The Lighthouse (21/21 tracks) | Slint, Duster, Cocteau Twins, Unwound, Codeine, Car Seat Headrest |
| Moonlight (29/47) | Frank Ocean, Blood Orange, Solange, Kendrick Lamar, Earl Sweatshirt, Moses Sumney, plus 10 Britell score cues |
| Pearl/X (29/104) | Cherry Glazerr, Porridge Radio, Kills Birds, Sloppy Jane, Grimes, Yves Tumor |
| C'mon C'mon (29/75) | Emahoy Tsege Mariam Gebru, Jon Brion, Emile Mosseri, h hunt, Arcade Fire & Owen Pallett |
| Mid90s (29/51) | Wu-Tang Clan, A Tribe Called Quest, The Pharcyde, Nas, Pixies, Misfits |

**Dropped:** one 3-track trailer list; one Waves playlist that no longer loads.

These look like what the owner means by vibe: Pearl/X maps to riot-grrrl and noise pop, not 1918 parlor songs. Saved with a datasheet. `--set vibe` evaluates against them. A YouTube collector is ready and waits on an API key (roadmap P16).

### 13.3 Adding YouTube and Reddit, and merging

**YouTube: playlists are videos.** Searching YouTube *playlists* for "Pearl a24 playlist vibes" returned generic personal lists ("chill", "Slashers"). The fan vibe playlists exist, but as single compilation videos with a timestamped tracklist in the description. The collector now searches videos, filters titles (film name + "playlist", no trailers or soundtracks, no Pearl Jam or Steven Universe), and parses the timestamp lines against Deezer.

Result over 28 A24 titles: **8 videos for 7 titles**, most with 5 to 20 verified tracks. The Pearl videos look like the owner's idea of the film: Badflower, 16 Horsepower, Palaye Royale, My Chemical Romance. The Witch's is "whimsigothic witchcore": Enya, Siouxsie, Dead Can Dance, Cocteau Twins. 21 titles have nothing, including Midsommar, Aftersun and Past Lives.

**Reddit: real requests, thin answers.** Of 22 r/ifyoulikeblank "music that feels like <film>" threads, 7 had at least 3 extractable artists. Most of the rest got 1 to 5 comments.

**Review, then merge.** `build_vibe_set.py` removes the films' own composers and needle drops (the set should reward vibe, not soundtrack recall) and word-like false matches, then writes `vibe_set.json`: **19 items, 241 artists**. The eval builds the 7 non-A24 Reddit films from title and year.

**Web posts (2026-10-30).** A second web search returned about 20 candidate posts. Read in full, only 2 tie outside music to the film's mood with at least 4 artists: Uncut Gems (WVAU) and The Lighthouse (WIUX, dark rap). Most candidates were about the film's own soundtrack, comparisons of the score to other composers, or one-song mentions. The search agent's summaries overstated several of them, which is why every source is read by hand before it enters the set. Total: **21 items, 253 artists**.

This is small: one item is about 5 points of Hit@15. It is enough to see whether the theme/look signals point the right way, not to rank close variants.

---

## 14. Vibe development baseline and evaluation reliability (2026-11-12)

The baseline attempted all 12 frozen development items. Nine produced exactly 15 tracks; three ended with 11, 14 and 13 tracks. The pre-fix agent accepted at least 10 tracks, so the eval records this mismatch with the 15-track product target. ADR-0019 repairs that behavior; the numbers below remain pre-fix evidence. No test evaluation was run and no recommendation switch was adopted.

| Measure | Observed value | Scope |
|---|---|---|
| Complete 15-track playlists | 9 / 12 (75%) | All attempted items |
| Hit@15 | 8.15% | 9 complete playlists only |
| Recall@15 | 6.58% | 9 complete playlists only |
| NDCG@15 | 9.95% | 9 complete playlists only |
| Artist coverage | 75.14% | All 173 emitted picks, including short playlists |
| Theme / visual / score hit rate | 11.90% / 7.84% / 0% | Complete playlists only |
| Rejected unknown candidate IDs | 0 | Complete playlists only; not a semantic correctness audit |
| Wrong-version heuristic | 0.00% | Complete playlists only |
| Post-2015 share | 70.37% | Complete playlists with known catalog dates |
| Maximum per artist / score picks | 2 / 2 | Complete playlists |
| Latency p50 / p90 | 14.44s / 97.57s | Complete playlists |
| Mean / max model-call events | 5.44 / 9 | Complete playlists; includes fallback-attempt notes |

**Conclusion:** diagnostic baseline only. The run is incomplete under the exact-15 criterion. Three items exceed six model-call events (7, 7 and 9); a passing mean does not establish the per-run guardrail. Primary metrics condition on successful completion, so they cannot justify adopting a change. Several models exhausted free quota and fallback models varied; the summary provider names only the last model, not one model for the entire run.

**Reliability changes:** save atomic per-item checkpoints; resume only matching inputs and switches; stop after quota exhaustion prevents an item; clear accumulated picks on a new streamed profile; label short or failed playlists incomplete. Offline tests reproduce dev/test calibration leakage, missing score acceptance and quota/checkpoint behavior. Calibration decoys now use dev only. Full calibration requires every score and AUC >= 0.7.

**Decision:** [ADR-0018](adr/0018-vibe-benchmark-and-test-isolation.md) makes the vibe set the headline benchmark. General Reddit collection is paused. P3 (zero score picks) is next; final numbers remain pending configuration freeze.

---

## 15. Zero-score experiment interrupted by free quota (2026-11-12)

P3 used `EXP_MAX_SCORE_PICKS=0` on the same 12 development items. Three outputs completed under the old minimum-10 rule but contained only 13, 14 and 14 tracks; the fourth item failed with a daily free-tier 429. The runner saved all four attempts and stopped. There were no exact-15 outputs, so Hit@15, Recall@15, NDCG@15 and latency aggregates for complete playlists are unavailable. The maximum observed model-call events was 10.

**Conclusion:** inconclusive; do not adopt the switch. Stop further recommender experiments until free quota resets. Do not select or rerun short outputs merely to produce an apparently successful comparison. A new baseline and P3 run are required after the exact-15 repair; preserve these original results as diagnostics.

---

## 16. Completion and evaluation repairs (2026-11-12)

[ADR-0019](adr/0019-require-fifteen-tracks-for-completion.md) requires 15 valid picks before `done`. The existing repair loop now handles shorter attempts. A real-agent offline regression, with only model/catalog I/O replaced, reproduced the old early completion and passed after the repair. The remaining named-artist example in a tool description was removed (ADR-0007).

Independent review found two further issues: custom model endpoints were absent from checkpoint identity, and judge score coercion accepted strings/booleans. Both were reproduced with failing tests and fixed. Checkpoints now hash source revisions as well; the live pre-fix runs cannot be mixed with the repaired configuration. Per-run model-call guardrails use the maximum; missing complete outputs print unavailable rather than pass.

Verification: nine offline regression tests passed; TypeScript check passed. Tests cover exact-15 repair, replacement-profile resets, retaining completed outputs, retrying incomplete/failed outputs, modified input/configuration/endpoint rejection, dev-only decoys, missing/invalid scores and quota-stop persistence. No live recommender validation is claimed after the repair because the free quota is exhausted. No experimental switch was adopted and no held-out test item was run.

---

## 17. Gemma judge calibration on vibe-dev (2026-11-12)

| Measure | Result |
|---|---|
| Model | `gemma-4-31b-it` (different family from Gemini recommender) |
| Development items | 12 / 12 |
| Real / decoy artist scores | 86 / 86 |
| Pooled AUC | 0.773 |
| Predetermined retention threshold | >= 0.7 |
| Required scores present | Yes |
| Decision | Keep |

The decoy pool contains development answers only; no held-out answer artists were used. The threshold was not lowered. The judge is a secondary fit diagnostic; it does not replace artist agreement or guardrails. Decoys can plausibly fit multiple films and scores within an item are correlated, so treat the result as directional rather than broad validation.

The calibration encountered provider overload/internal errors and eventually completed. The current runner saves each item and stops on quota errors; its strict numeric parser rejects strings, booleans, non-finite values and scores outside 1-5. Complete-playlist scoring finished on all nine full pre-fix baseline outputs: 4.13/5. P3 has zero eligible outputs, so its judge score is unavailable rather than zero. Scoring also saves after every item and reports missing scores as incomplete.

---

## 18. Qualified judge scores for the pre-fix baseline (2026-11-12)

| Run | Eligible exact-15 outputs | Fully scored | Mean score |
|---|---|---|---|
| Pre-fix vibe-dev baseline | 9 / 12 attempted | 9 / 9 eligible | 4.13 / 5 |
| Zero-score experiment | 0 / 4 attempted (12 planned) | 0 | Unavailable |

Scores are track-weighted within a playlist, then macro-averaged over eligible playlists. The baseline's high fit score alongside low answer-key overlap suggests the judge finds plausible matches beyond the narrow labels; it does not prove improved listener preference. Both metrics condition on exact-15 completion, and the original baseline remains incomplete with per-item call-limit failures. No adoption or final held-out claim follows.

All live work in this session has ended. Nine offline tests, TypeScript and the production build passed. The owner authorized automatic continuation daily at 00:15 America/Los_Angeles after free quota resets, stopping on completion. A new post-repair baseline must precede further comparisons. No recommendation experiment default was adopted, no held-out item was evaluated and no push was made.

---

## 19. First live exact-15 baseline and an intermediate repeat (2026-11-13)

Both runs used all 12 frozen development items, the same recommendation code and default switches, and the free fallback chain. The intermediate r2 run started before its harness review finished; it is preserved rather than selected for the final comparison.

| Measure | First exact15 baseline | Intermediate r2 |
|---|---|---|
| Exact-15 outputs | 11 / 12 | 12 / 12 |
| Hit@15 | 3.64% (11 complete only) | 7.78% (12 complete) |
| Recall@15 | 4.76% (11 complete only) | 6.45% (12 complete) |
| NDCG@15 | 4.96% (11 complete only) | 8.67% (12 complete) |
| Artist coverage | 68.72% (all 179 picks) | 72.78% (180 picks) |
| Post-2015 share | 67.88% | 60.56% |
| Unknown candidate IDs / wrong-version heuristic | 0 / 0% | 0 / 0% |
| Maximum per artist / score picks | 2 / 2 | 2 / 2 |
| p50 / p90 | 8.63s / 73.77s | 18.69s / 110.63s |
| Mean / maximum model-call events | 5.64 / 10 | 5.08 / 10 |

The first run had one observed 14-track out-of-turn failure. Both failed the per-item six-call guardrail. The apparent primary-metric difference is not an intervention win: neither run resumed, their recommendation behavior was unchanged, completion denominators differ, and fallback availability/stochastic generation varied. Recommendation defaults were not selected from either run. A new r3 baseline is required after the reviewed harness and cooldown repairs below.

---

## 20. Prevent selective resampling on resume (2026-11-13)

The prior resume filter dropped every short or failed outcome and could retry it until success. A real 14-track failure made this a concrete threat to evaluation validity. CLI regressions reproduced the extra model call. The repaired policy keeps all observed non-quota outcomes and retries only structured LLM rate/quota errors, with priorQuotaAttempts retained for audit. Non-quota token-budget exhaustion is not a quota retry. runFinished remains false when quota interrupts the final item. complete remains the stricter exact-15 success measure.

Independent review found the initial broad exhaustion classifier and final-item completion edge cases. Both were reproduced with failing tests and fixed. [ADR-0020](adr/0020-preserve-first-observed-outcomes-on-resume.md) records the decision. The harness source change invalidates earlier checkpoint identity; do not merge old outputs into the fresh revision.

---

## 21. Honor model cooldowns and preserve concurrent blocks (2026-11-13)

The fallback order re-added every blocked model as a last resort. A network-boundary regression demonstrated six requests instead of the allowed three. Blocked models are now excluded until their deadline, and a remembered active quota failure produces a structured rate error when progress is unavailable.

Independent review identified a concurrent success erasing a newer quota block. Success no longer clears that block, and shorter concurrent failures cannot shorten it. Two further regressions reproduce both races and verify re-entry after reset. [ADR-0021](adr/0021-enforce-model-cooldown-deadlines.md) records the correction. All 12 offline regression tests, TypeScript, the Next.js production build and whitespace checks passed. No live improvement is claimed until r3 completes.

---

## 22. Exploratory repeated-generation consistency (2026-11-13)

The two diagnostic runs above share 11 complete-output items. Normalizing artist credits and comparing sets gives mean Jaccard overlap **38.79%**, range **16.00%-71.43%**. On exactly those same 11 paired items, Hit@15 is **3.64% in both runs**.

This is an opportunistic consistency diagnostic, not a controlled intervention: the harness revision changed, the recommendation code and switches did not, and fallback availability varied. It reinforces the need to report paired denominators, completion and sampling variation. No answer-key expansion, hand-selected songs or held-out evaluation was used. Raw item data stays local; only these aggregates are reported.

---

## 23. Final-protocol r3 baseline paused on free quota (2026-11-13)

The fresh source-identified r3 run completed three exact-15 playlists, then the fourth item stopped with a structured API rate error. The runner correctly saved progress and left runFinished=false and complete=false. Nine planned outcomes remain, including the quota-interrupted item. No short or non-quota failure is being resampled.

| Measure | Provisional value | Scope |
|---|---|---|
| Completed outputs / planned items | 3 / 12 | Partial development baseline |
| Hit@15 | 13.33% | Three completed outputs only |
| Recall@15 | 7.61% | Three completed outputs only |
| NDCG@15 | 18.35% | Three completed outputs only |
| Maximum model-call events | 9 | Guardrail fails |

These are not full-set or paired comparison numbers and cannot support adoption. Resume only `2026-11-13-vibe-baseline-exact15-r3.partial.json` on the identical code/input/configuration hash. The r2 and earlier files remain archives. The provider reported the daily free-tier limit; no further recommender requests were made after the stop.

Gemma finished scoring the first exact15 diagnostic run: **4.02/5 across 11/11 eligible outputs**. Scoring of r2 and the three r3 outputs is separately checkpointed and may finish after the primary quota pause. It does not make an incomplete primary evaluation eligible for adoption. The daily automation remains active at 00:15 America/Los_Angeles and now explicitly resumes r3 rather than starting a fresh cohort each day. No experimental switch was adopted; vibe-test remains unrun.

---

## 24. Runtime certificate failure and full-cohort restart (2026-11-14)

At the owner's new daily noon schedule, all prior job metadata was finished. r2 diagnostic judge scoring completed 12/12 eligible outputs, mean 4.02222/5. No duplicate judge job was launched.

The r3 continuation passed the unchanged source/input/config fingerprint check, retained three outputs and one previous quota attempt, then encountered Node connection failures. All nine remaining items were recorded as non-quota failures (the first exhausted the fallback chain, the others hit its busy cooldown). Final status: runFinished=true, complete=false, 3/12 exact-15. Conditional metrics remain the same three-output diagnostic and cannot support adoption.

Root-cause checks: Node HTTPS failed UNABLE_TO_GET_ISSUER_CERT_LOCALLY against both Google and Deezer, while Python HTTPS worked. --use-system-ca alone did not repair Node. Loading the existing Homebrew OpenSSL CA bundle via NODE_EXTRA_CA_CERTS succeeded with verification enabled. No authenticated probe or extra model generation was used for these checks.

Ruling (ADR-0022): preserve the failed cohort intact, and start the entire 12-item r4 cohort under recorded runtime trust rather than selectively retrying any failure. Source is unchanged. Bundle hash and Node version are local in work/runtime-trust-r4.json and must match every paired run/resume; future jobs require a Node HTTPS preflight. This costs a full cohort restart and is not evidence of recommendation improvement. r4 is in progress; its checkpoint and active-eval metadata are authoritative. No test labels, paid tiers, pushes or recommendation defaults were used.

r4 is paused on daily free quota: 7/12 exact-15 outputs, two preserved short failures (13 and 14 tracks), and three outcomes remaining (one quota-interrupted, two unattempted). Conditional Hit@15 is 5.71%, Recall@15 6.40%, NDCG@15 10.26%; these seven-output means cannot support a full-set comparison. p50/p90 are 36.50s/86.78s. Maximum observed model-call events is 9; two successful outputs also fail the per-item 60% modern-share rule. No winner is established.

Gemma scoring of the seven eligible r4 outputs was launched separately with verified runtime trust; metadata work/active-judge-r4.json. It saves per-item progress and may continue after generator quota exhaustion. Inspect saved coverage before any further score job; do not reset or discard partial scores. No calibration rerun.

---

## 25. Early owner-authorized November 15 continuation

The owner requested the scheduled work start early. Source, Node version, trusted CA hash and Node HTTPS preflight matched; all previous jobs were finished. The same r4 checkpoint was resumed, preserving its seven full outputs and both short failures. The quota attempt moved to priorQuotaAttempts. The retried item ended with a terminated connection and is now a retained non-quota failure; the remaining two items generated 15 tracks.

The r4 baseline finished all 12 first non-quota outcomes: nine exact-15 outputs, two genuine short outputs (13/14 tracks) and one terminated connection. Complete-output-only Hit@15 is 7.41%, Recall@15 8.40%, NDCG@15 10.72%; p50/p90 are 36.26s/86.78s, excluding failures. Maximum model-call events is 9; four of nine complete outputs fail the per-item 60% modern-share rule. No adoption is justified.

P3 (zero score picks) stopped on free quota after four exact-15 outputs, one 13-track failure and one quota interruption; six items were unattempted, so seven outcomes remain. Conditional Hit@15 is 6.67%, with 53.33% modern share and maximum eight model-call events. These denominators are unmatched and cannot establish a quality or latency improvement. Preserve the four full and one short outcomes; resume the quota row and unattempted items after reset.

P3 is the original EXP_MAX_SCORE_PICKS=0 switch, separately labeled exp-no-score-exact15 with the same source/runtime trust. No fallback cooldown was bypassed, no short output resampled, no cohort merged and no P4+ request launched after quota stopped progress. The r4 source remains de362f72a6e6a003dc40a59ecc975777885cd7b25eccc2aea97d5172006acbc9. R4's stoppedReason retains the connection termination even though every planned non-quota outcome is recorded; runFinished=true, complete=false are distinct.

The prior r4 scorer ended 4/7 complete. Those four scores were preserved; a missing-only shard finished the remaining three, producing a combined seven-output fit mean4.14286/5. Two newly completed outputs are scored separately, merging only exact matching item/pick signatures. P3's four eligible outputs have a separate per-item scoring job. Means are withheld until all eligible outputs have complete numeric scores; partial progress stays local. Calibration remains the qualified unchanged development-only Gemma AUC0.773, bar0.7.

The owner offered school compute if needed. The pasted allocation confirms active ProjectStorage2 course storage, not GPU access or capacity. No GPU reservation, login, training or paid account was started. The participant roster is not copied into project documentation or aggregate reports. Present bottlenecks remain provider availability/free quota and recommendation guardrails.

Final eligible-output judge coverage on November 15: r4 9/9, mean 4.08/5; P3 partial cohort 4/4 eligible, mean 3.90/5. These exclude generation failures and do not make either cohort a valid complete paired comparison. No further API work is running.

---

## 26. November 16 P3 completion and P4 start

After the owner restored the execution permissions, runtime/source/CA identity and HTTPS preflight matched. The original P3 checkpoint resumed without repeating its four full outputs or one genuine short outcome. All twelve first non-quota outcomes are now recorded:11 exact-15 and the retained13-track failure. Conditional Hit@15 4.85%, Recall3.90%, NDCG7.26%, modern share52.12%, model-call maximum8, p50/p90 31.74s/64.45s. Quality/guardrail adoption fails; no complete-paired improvement is claimed. No P3 generator retry is needed.

Four original eligible judge scores were preserved; only seven new eligible outputs are being scored in a separate local shard, with exact item/picks signature checks before merging. P4 started with EXP_THEMES_ALL=1 alone, label exp-themes-exact15, unchanged recommendation/metric source and recorded runtime trust. Its checkpoint/status metadata must be reconciled before continuation.

The owner also requested a school GPU CLI. A separate30minute single-A40 cached-model/JSON smoke script was provided, based on CARC operational notes: reuse an existing environment without modifications or pip, use scratch cache, record resolved official model revision and script/package/GPU identity, keep output paths unique. No CARC job was submitted by this agent and no school model-quality or fine-tuning result is claimed.

November16 local end state (UTC filenames November17): P4 stopped on daily free quota after four exact-15 outputs and a rate interruption; eight non-quota outcomes remain. Conditional metrics are diagnostic, model-call maximum7 fails, and no switch is adopted. Resume only the matching P4 checkpoint after reset; P3 generation is finished.

---

## 27. November 17 themes completion and lyrics continuation

P4 resumed the original source/input/config/runtime-matched checkpoint after the free reset, preserving four completed outputs and quota history. It finished12/12 exact-15: Hit@15 6.11%, Recall5.82%, legacyNDCG9.00%, artist coverage71.11%, p50/p90 20.20s/50.02s. Maximum model-call events8 fails; five items fail per-item modern share and two fail the call cap, despite aggregate modern share66.11%. No switch is adopted.

The nine paired complete baseline/P4 items have Hit7.41% vs8.15% (+0.74pp). The two development inputs affected by extra catalog themes (The Lighthouse and Cmon Cmon) have3.33% vs0%. X is not an affected development input in this split. These are exploratory conditional subset summaries, not complete-paired adoption evidence; no held-out answers were inspected. Paired aggregates are local in work/2026-11-17-p4-paired-aggregates.json.

P3 judge reconciliation required no API requests: seven new fully scored outputs merged with four preserved scores using exact item/picks signatures. All11 eligible outputs now score4.02424/5. P4 Gemma scoring runs separately, saves each item, and currently encounters provider503s; unfinished means are withheld.

P5 began separately with only EXP_LYRICS=1, same source/runtime. It saved five full outputs, then a structured rate interruption with an explicit free-tier requests-per-minute limit and59-second RetryInfo. This is not evidence that daily quota is exhausted. The runner stopped and saved its checkpoint. Continuation waits for both provider reset and the conservative known busy deadlines in work/rate-cooldown.json before retrying only the rate/unattempted rows. No output is selectively resampled. The lyrics tool is enabled; existing results record theme-signal hit rate and total latency, not actual per-tool usage or an embedding-based lyric-alignment metric.

The owner-approved separate school Qwen A/B/C package and private dev candidates were prepared and reviewed in the chat workspace. No actual array job ID or new GPU execution log was supplied by owner, so no CARC action or duplicate submission was attempted. No model training, paid API, Replit spending, test evaluation, recommendation default adoption, commit or push occurred. Recommendation/metric source remains unchanged.

After the provider minute reset and conservative known busy deadlines expired, P5 resumed the same checkpoint, retained all five existing outputs, and preserved the previous minute-rate attempt in history. It reached9/12 exact-15 outputs before an explicit per-day free-tier limit stopped requests. One rate row and two unattempted items remain. Conditional Hit4.44%, Recall2.94%, legacyNDCG5.30%, p50/p90 16.75s/63.30s; maximum calls7 and two per-item modern-share failures prevent adoption. The theme signal has2hits/50picks=4.00%. On seven paired successful items only, mean/median total-latency differences versus baseline are -21.40s/-13.44s; these include fallback and cannot isolate the lyrics tool's cost or qualify as a complete-paired latency win. No more recommender requests are made this local day. P4 scoring remains independently checkpointed; P5 scoring has not been launched to avoid adding concurrent work during judge overload.

---

## 28. Owner-requested Hydrogen verification (November17)

Official sources confirm gemini-4-hydrogen, unified1048576-token context and free-tier input/output pricing. The existing free-project key returned HTTP200 for model listing with Hydrogen included. Two independent small real generation requests, using only Hydrogen and reasoning_effort=low through the existing adapter, passed tool calling, tool-result continuation and streamed final output. No fan benchmark input was used; no recommendation quality, default-thinking latency or1500RPD entitlement is claimed.

Added Hydrogen as a separate candidate plan item. RPM/TPM/RPD must be checked for the actual project; limits are per project, not per key. Existing checkpoints retain their original model/config; no default, source, judge calibration or billing setting changed. School preflight14306807 failed at module initialization with exit127; A/B/C upload timed out before submission. No remote job was submitted/canceled by this verification. GPU tasks remain independent and need repaired module initialization before retry.

---

## 29. November18 lyrics completion and protocol deviation

November18 update: P5 finished all12 first non-quota outcomes with11 exact-15 outputs and one retained14-track failure. Original nine outputs are byte-equivalent as parsed JSON; two prior quota attempts remain. Conditional Hit@15 3.64%, Recall2.41%, legacyNDCG4.34%, coverage67.60%, p50/p90 16.75s/63.30s, maximum calls8. Three complete outputs fail modern share and two fail the call cap. Theme-signal hit2/60=3.33%; actual lyrics-tool invocation count, isolated overhead and embedding alignment remain unmeasured. No adoption. P4 Gemma now complete12/12, mean3.92222/5, after preserving10 original scores and merging only two missing exact-signature items. P5 scoring is separately checkpointed; withhold its mean while incomplete.

P11 launch protocol deviation: a new low-effort process was started before prior P5 model busy/quota deadlines were carried across processes. It is an invalid diagnostic attempt, never an adoption comparison; preserve all eventual outcomes and do not silently resample it. Process termination was attempted but denied by the runtime. Inspect work/active-eval.json and work/2026-11-18-p11-launch-protocol-deviation.json before any new work. Do not start further generators until all known cooldowns have expired; daily quota stops requests until reset. No recommendation source/default or held-out input changed. Hydrogen is pending confirmation that the existing key's project is on Free Tier; no further Hydrogen calls or billing changes.

---

November18 end state: P11 invalid diagnostic process finished exit0 on an explicit DAILY free-tier20-request limit (RetryInfo37899s). Seven exact-15 outputs and two non-quota short failures are retained, one rate row plus two unattempted remain (three pending outcomes). Conditional Hit8.57% is protocol-invalid and cannot support adoption; do not highlight it as a winner. No more recommender requests this local day. Resume only its original quota/unattempted rows after reset, preserving invalid-protocol provenance and every first outcome; never restart to hide the deviation. After all outcomes, continue P12-P15 separately with explicit cross-process cooldown carryover. P5 generation is finished and never retried. P5 judge exec65813/active-judge-p5.json remains running with provider503s and saved numeric progress; inspect before any duplicate, withhold incomplete mean. No new source or default change. Hydrogen billing hold remains.

---

## November 26 — audience, motivation and owner scope

Owner clarified that Afterimage targets young people, especially teens and young adults, and was inspired by apps recommending across different interests/media. Added this to README, system/model cards and design notes. Contemporary discovery is therefore an intentional product preference; the exact 60% post-2015 per-item cutoff remains a hypothesis, not a validated demographic result. Removed P8 from the active roadmap/product plan while preserving historical experimental records and unrelated school jobs.

Owner asked whether 10 tracks could reduce latency. Recorded a candidate only: do not alter current 15-track behavior or retrospectively change failed old comparisons. A future identified comparison needs appropriate Hit@10/Recall@10 metrics, paired input cohorts and latency/quality/completion checks. Fewer output tokens may help, but provider overload and tool-round time can dominate; no measured speedup is claimed.

P5 final: 11/12 exact-15, conditional Hit@15 3.64%, complete eligible Gemma scoring 11/11 at4.151515/5, p50/p9016.748/63.298s; three modern-share/two call-cap failures. No adoption or causal claim about lyrics utility; actual tool-use/isolated overhead/alignment remain unmeasured. P14 final12/12,Hit8.3333%,p50/p9021.024/28.847s,maxcalls5,five modern failures. P15 final12/12,Hit5.5556%,p50/p9019.112/28.470s,maxcalls6,five modern failures and one per-item wrong-version6.6667% failure. Neither adopted; no final test. The November25 real screenshot run took138.3s after three overloaded-model switches, which is distinct from these cohort statistics.

P9's503 is from Google's hosted Gemma model generation, not ListenBrainz collection. Native API also returned503UNAVAILABLE/highdemand; model-list access200 succeeded. Do not diagnose a missing key or require billing/account changes from this evidence. H2v2also503,0/8validlines. No new model/API request was made for this documentation update. Documentation remains local; no commit/push/publication performed.

---

## November 26 — metric review and P16 registration

Owner approved P16 as10-versus15-track output, with fresh paired12-item development cohorts and K-aware metrics/judge eligibility; registered only, no product-code or API change. Historical P16 answer-key numbering is archived and distinct. Keep current15-track behavior and old experimental outcomes unchanged until implementation review/tests and predeclared manifests.

Metric review: historical Hit@15 is artist-match fraction per track, not exact-song match or an LLM score. Gemma's independent1–5 artist-style fit uses film mood/theme/look and young-fan taste, not actual listening. Calibration AUC0.773 is not accuracy. P5 retains11/12full,judge11/11at4.151515,but3modern/2callcapfailures among full outputs and an additional14-track failure; no adoption proof. P14/P15 remain fast candidates, not demonstrated adopted improvements under the original incomplete-baseline protocol.

Correction: P15's sole version flag is title`Live Room`byTimHecker. Regex token`live`alone triggered it; actual wrong-version status is unverified. Previous prose calling this a confirmedwrongversion was too strong. Old rawflag/resultfile retained, newdocumentation annotated. Five per-itemmodernfailures still stand. Review detector before future identified runs; no retroactive success claim.

---

## November 26 — P16 CLI prepared and evaluation policy clarified

Owner retained artist-match/Hit as reference evidence and chose to keep the qualified Gemma judge unchanged. No prompt/rubric recalibration or lyrics/context judge expansion is introduced in P16. The generator does receive moment/onRepeat via userPrompt; the separate offline judge currently receives only filmIds/artists. Vibe-dev inputs set moment/onRepeat empty, so calibration does not validate commuting-specific fit.

Verified r4 qualified judge9/9mean4.081481; P5judge11/11mean4.151515, raw difference0.070034/5 across unequal complete subsets. The8common scored items have means4.083333versus4.108333, difference0.025; this remains a conditional diagnostic, not a complete paired adoption proof. P5 exposes an optional generation-time LRCLIB tool returning at most400characters, not a full-song lyric-aware judge; invocation coverage and isolated effect remain unmeasured.

P16 prepared in a separate local snapshot with freshK15/K10 labels, dev-only12inputs, constant tools/model/prompt except requestedK, K-aware completion/common10metrics, original grounding/caps, preserved failures and structuredquotaresume. Sourcehash81c028f25b266c2e3a0723e56db5c14336af9c1d9c6d87b58d7e6996979123e3. Sixteen offline tests+TypeScript passed, including actual collector10/15, preserved judge score on savedK10, inherited-key scrubbing, cooldown exit and simulatedrate-resume. Independent review found and tests fixed ambientK judge eligibility and inherited API-key override risks. Simulated tests were not model runs. Manifest/check-only invocation verified; ZEROmodelrequests in preparation. CLI exits on cooldown/quota rather than holding an overnight terminal. Existing P15 quota impliesNovember27 00:10PST earliest; owner can run samecommand later. Current Desktop product unchanged; no push/publication.

Public-dataset search used primary author pages: Douban GA-DTCDR(https://github.com/fengzhu1/GA-DTCDR) and Amazon2018(https://cseweb.ucsd.edu/~jmcauley/datasets/amazon_v2/) provide cross-domain user-preference proxies, not direct fan film-vibe/song labels. MTG-Jamendo(https://github.com/MTG/mtg-jamendo-dataset) provides music-side mood tags only. No verified direct replacement benchmark found in this bounded search; no bulk download, account creation or license clearance claimed. Entity coverage/access/license must be checked before any use; frozen held-out labels stay isolated.

---

## November26 — threshold sensitivity, concrete data schemas, P17 and P18

At50%rather than60%modern share, P14 and P15 each move from5failingplaylists to4, not to a passingcohort. Atknown15tracks, ceil(0.6*15)=9 versus ceil(0.5*15)=8; at10tracks,6versus5. Owner proposal recorded asfuturepolicycandidate; no old result or frozenP16change.

Verified dataset schema references: Douban author DataSet.py reads ratings.dat asuser_id,item_id,rating(TAB), with loader adding dummytime0; musicitem isnotassumedtrack/artist. Author Doc2vec_DoubanDatasets.py uses unifiedusers_cleanedUID acrossdomains; arbitraryunrelatedCSVnumericIDsarenotguaranteedaligned. Amazon2018reviewJSONL hasreviewerID,asin,overall,unixReviewTime; ratings-onlyCSV isitem,user,rating,timestamp. Productmetadata supplies titles; reviews.summary iscommenttitle. Rows areuser-item ratings, notfilm-to-song causal pairs. Explanatory numericexamples areexplicitlyinvented, notclaimedactualrawdata. No datasetbulkdownload.

P17 registered:10tracks perplaylist, lyrics optionaltooloff/on; trackactualtoolcoverage/found/missing/instrumental/latency. Codeinstrumentationneedsfreshcommon-sourcecontrol; noP16edit/reuseunderchangedsource. Designonly,norun.

P18 separate experimental contextjudge prepared: pairedmovie+trackmetadata, contextabsentA/explicitB, no generatedreasons/answerlabels, contextsourceowner-providedorsynthetic-study, separatefilmFit/contextFit1–5, missingknowledge nullwithuncertainty and incompleteaggregate. OriginalP6model/prompt/AUCunchanged; newrubricnotqualified. Inputbuilder/validator/requestadapterimplemented,7offlinetestspassincludingactualinstalledSDKmock503withoneattempt(maxRetries0). Independentreview2issues(zero-countNaNandSDKinternalretry)fixedwithobservedred/greenregressions. No externalmodelrequest/calibration/productionendpointchange. P16manifestcheckstillpasses.

---

## November26 — bounded Douban/Amazon extraction started

Latest owner instruction supersedes a briefA24-only suggestion: accept any movie, retain nonA24, separateTV-only identities. Revised plan then executed bounded public acquisition, no accounts/paid/model APIs. Movie/TV categories and anonymous movie-domain IDs are candidates pending identity verification, not automatically eligible movie labels.

Douban author files fully fetched(13,089,110+811,063bytes) and scanned:1,133,420movie-domainrows,69,709musicrows,0malformedratings.1,666numericUIDoverlap,1,069userswith>=5positive movie-items and>=5music-items;200seededID-levelcandidates saved. ExactprocessedUIDalignment/title/artistmappings stillunverified. Amazon2023officialinitial5MiBprefixeseach normalized8,824MoviesTV/5,270CDsrows,351sharedusers,328positiveoverlap;60usersmeetinitial5/5item-support. Initial4MiBmetadata prefixes contain2,172movieTV/3,055musicrows,27/30reviewitemIDmatches. All57items require semantic review; explicitTV/season, soundtrack/compilation/spoken-word suspects flagged. No brand/store-to-artist inference.

260ID-levelcandidates are NOT260usableevaluationrecords;readycount0. Prefixes are not random/population samples; missing prefixmatchesare notglobalabsence. Fulloriginalfiles/checkpoints/localrawtext retained; generatedbad/trailingJSONline never fabricated. Currentdata payload32,826,115bytes(~31.31MiB),disk~38MiB,within100MiB/1GiBcaps. Sevenoffline regressions+sourceSHA/length checks passed; independentreviewdisk-headroomandcachedfullsourcevalidationissuesfixedwithred/greentests. No live acquisition remains. Main12/9 andP16untouched.

Mappingbottlenecks: authorDoubanrawsemanticarchiveResearchGate lists139.47MB,aboveinitialcap;directpage403,notbypassed. Amazonviewer501,butofficialdirectfileprefixesworked;fullmovie/musicmetadata1.286GB/.949GBoutsidecap. Needpermittedboundedmappingaccessorconcreteresourceapprovalbeforelargeacquisition. No final human-validateddataset/model improvement claim. Onlyaggregates belonginpublicdocs;allrawrecords/userprofilesremainlocal.

---

## November26 — source-linked cross-domain auxiliary pilot frozen

Built a separate, local-only `crossdomain-aux-chart-v1` pilot with30real source-local Douban users, each having5distinct observed positively rated verified films and>=5distinct canonical artist references derived from positively rated music releases. Underlying author-archive normalization retained1,458,248rating observations(1,278,401movie-domain/179,847music), source-native mappings and dates, while excluding personal biographies/comments from derived files. Processed GA-DTCDR numeric IDs are not directly joined to raw archive UIDs.

Semantic bridge: an existing247-item public Douban chart snapshot provided exact source IDs/title/credit fields;32release links were corroborated against primary Deezer album/artist catalogues, yielding23canonical artists. Twenty-six IMDb-linked works had unambiguous direct Wikidata film-type evidence; other movie/TV entries remain unresolved. Chart-translated suffix removal is limited to separated Chinese translation text; original titles and editions remain in evidence, no arbitrary fuzzy artist match.

All30profiles passed exhaustive source/rating checks; independent assistant review rederived32music links/26film identities, checked150selectedfilm and278release observations, and recovered exact eligibleusers/seeded fivefilm selection. There are28distinct fivefilm input groups; repeated input groups are not independent recommendation outcomes. Inputs and hidden artist/release references are separate.27offline regressions passed, including immutable input/output fingerprints and stale-review rejection. Review is bound to exact data fingerprints; source SQLite, raw catalogues and code hashes are frozen.

This is an assistant-audited auxiliary diagnostic, NOT independent human validation, a representative/teen cohort, a training-ready dataset or a replacement for the original12dev/9heldout benchmark. English-credit popular-chart music and26popular films restrict coverage; old release ratings do not measure exact-track satisfaction. Missing artists remain unknown. Target of up to200profiles yielded30under the declared5film/5artist gates; no padding or score-based selection. Amazon2023prefix data remains a separate incomplete feasibility branch and was not pooled. No recommendations/model scoring/training ran; this establishes data usability, not product improvement. Qualified P6, frozen P16 and product behavior are unchanged.

The owner-authorized146,245,269-byte ResearchGate ZIP resolved prior403access; CRC/SHA verified. The specific archive is an exception to the initial100MiB payload cap, not unlimited full-corpus permission. Source archive is eligible for deletion only after final derived verification; normalized database, fingerprints and local evidence remain. Detailed records stay local; public documentation contains aggregates only.

---

Final cleanup: every1,458,248rawauthorrating observation was compared exactly with retained normalized SQLite rows using canonical observation digests. All277source/code/review inputs and7frozen outputs verified. The owner-requested146MB originalZIP was then deleted; sourcehash/provenance, complete normalizedratings, mappings and frozenprivatepilot remain. Read-only verification CLI saved locally; no source reacquisition required.

## November 26 — full Amazon cross-domain expansion completed

The owner authorized complete relevant-category downloads and retaining every qualifying user. This superseded the earlier prefix and 200-user pilot limits for the separate Amazon expansion. Official revision `2b6d039ed471f2ba5fd2acb718bf33b0a7e5598e` supplied six files (14,059,167,206 bytes) across Movies_and_TV, CDs_and_Vinyl and Digital_Music. All **22,286,021 rating observations**, metadata rejections and normalized rows were replayed against pinned source checksums. The 313,988 movie metadata records without titles were not fabricated into named films.

Exact title/year and global IMDb type checks were combined with source-content TV exclusions. The final map supports 41,602 movie products and 28,033 film works. Exact release title plus credited name or authoritative MusicBrainz alias supports 248,067 music products and 64,173 canonical artists. Store/brand text alone never establishes an artist. Source snapshots, licensing and hashes remain local.

The frozen `amazon23-crossdomain-v2` retains **all 1,352 eligible users**, each with five distinct positively rated films and at least five canonical positive artists. It contains 6,760 selected film slots, 31,110 user/artist pairs and 47,213 music-product evidence observations, spanning 3,765 selected films and 9,451 reference artists. All 1,352 film-input groups differ. A five-star-only support sensitivity retains 853 users. Most-recent observations precede positive selection; equal-date and undated conflicts remain unresolved, and works/artists deduplicate before eligibility.

Every case passed source evidence checks (6,785 film-source and 47,213 music observations). Independent assistant review passed **30/30** after a real repair: revision 1 passed only 29/30 semantic checks because IMDb mislabeled Roughnecks TV episode compilations as movies. Revision 2 applied the content rule globally, removed 259 previously mapped products including all 12 Roughnecks-family products, and recomputed eligibility and inputs. Revision 1 remains diagnostic evidence; no recommendation outputs or successful subsets drove the repair. All 32 offline tests passed. The final manifest binds 32 source files, 35 code files and seven outputs, including the independently reviewed data fingerprints.

Concert/music-documentary films remain eligible under the owner's any-film scope. Potential performance cues occur in 137 profiles; potential reference-artist-name overlap occurs in 65; 174 have either. These are diagnostic heuristics, not proof of deliberate leakage. Future metrics must report shortcut-sensitive strata separately because a film title naming a musician can make artist prediction trivial.

This is an assistant-audited, positive-only auxiliary preference proxy, without independent human validation, teen/population representativeness, exact-song truth, causal evidence or training-readiness claims. No recommendation, judging or training run used it. The original 12-development/9-held-out benchmark, P16, qualified P6 and live product remain unchanged. Missing labels are unknown.

After verification, the 14.059 GB Amazon raw downloads and processed lookup archives were deleted as requested. Minimal normalized ratings, identity maps, source fingerprints and private evidence remain. The catalogue now indexes 30 Douban plus 1,352 Amazon profiles: **1,382 source profiles**, not 1,382 proven distinct people across platforms. Historical prefix candidates are not extra users. Public documentation contains aggregates only; no push, publication, paid API or new account occurred.

---

## November 27 — P16 interruption and P17/P18 implementation

P16's first owner-run segment ended on a saved rate interruption: four complete 15-track outputs, one retained 14-track non-quota failure, one quota-interrupted item and six unattempted items. Seven first non-quota outcomes remain; K10 has not started. The original source/input/runtime still match. The final response identified a 5-requests/minute limit with a 46-second retry hint; other fallback responses reported free quota exhaustion. The unchanged supervisor conservatively records eligibility no earlier than November 28, 00:10 Pacific (08:10 UTC). Do not infer daily exhaustion solely from the final response, restart the cohort, or rerun the short outcome. There is no paired length result or adoption.

P17 is implemented offline in a new isolated source configuration: two fresh 12-item development cohorts, both exactly ten tracks, with the optional lyric tool off/on. Common telemetry measures calls, unique candidates, found/missing/instrumental/error, cache/network requests, character counts, selected-track coverage and summed fetch/tool time without storing lyric text in results. Review found that the old lookup could accept another title by the same artist; the new retrieval r2 requires normalized full title and artist equality. Version normalization and provider metadata remain imperfect, so retrieval is not verified lyric/audio truth. Both arms use this new source; P16 and archived P5 remain unchanged. Report all outcomes and prior-quota costs, per-item caps and release-year coverage; 50% modern share remains sensitivity analysis, while the 60% rule stays. Concurrent fetch sums do not isolate wall-clock overhead.

P18 now has a separate guarded batch runner and 12 saved development cases (180 tracks, 24 paired judge arms). Every context is explicitly synthetic-study commuting, because benchmark contexts were blank. Both arms receive the same film identities and track titles/artists; only context presence differs. This candidate is unqualified: it cannot inherit the original P6 AUC or replace the qualified judge. Complete finite 1–5 scores and uncertainty/null incomplete outcomes are retained separately. Human review remains unfilled and is required before execution; approval must bind the actual reviewed record and its hash. A higher context-arm mean alone is not validation.

Both new runners enforce source/input/runtime identities, saved first outcomes, checkpoints, cooldowns, process inventory and a common model API lock. Legacy jobs retain their own guards; launch serially. Three empty historical P11/P12/P9 locks were reversibly archived after checking their saved finished outcomes and recording evidence hashes; this does not authorize retries or prove process inventory. Sandbox process-inventory denial and the saved provider deadline still block execution; P18 also needs completed human review. No lock was blindly removed, no key or model request was used in this preparation, and no recommendation or judge improvement is claimed. Live product defaults, the original qualified judge, original 12/9 benchmark, held-out answers and completed auxiliary datasets are unchanged. No push or publication.

## December 1 — simulated user walkthrough

**What it is:** an AI agent played seven first-time visitors and used the live site in a browser (local dev server, before P14 was switched on). Each persona wrote down what they expected before clicking Develop and judged the playlist against that note. This is a **simulated persona walkthrough, not real user feedback**: the taste and the fit scores are one model's guesses.

**Personas:** horror superfan, quiet-drama lover (mobile), genre-mixer, casual visitor who found films only through search, non-native English speaker with a Korean repeat song (mobile), an impatient visitor (cached replay, then "New playlist, same picks"), and a visitor bringing their own key (fake test key only).

**Runs:** 6 real Gemini runs, 2 cached replays, 2 invalid-key attempts. The shared-quota key box never appeared.

| Persona | Device | Outcome | Time to full list | Fit (1-5) |
|---|---|---|---|---|
| Horror superfan | desktop | 15 songs | ~31-39 s | 4 |
| Quiet-drama lover | mobile | 15 songs | ~22-34 s | 4 |
| Genre-mixer (no answers) | desktop | 15 songs | ~23-33 s | 3 |
| Casual visitor | desktop | 15 songs | ~22-34 s | 4 |
| Non-native speaker | mobile | 15 songs | ~35-47 s | 4 |
| Impatient visitor | desktop | replay < 1 s; new run 15 songs | ~24-36 s | 4 |
| Own key (fake) | desktop | clear rejection message | ~5 s | n/a |

Times are ranges because the agent checked every ~10 s. The 15 songs always appeared at once.

**What worked:** every run returned exactly 15 real songs; 22-47 s felt acceptable on desktop; a messy repeat-song input ("blinding lights weeknd") and a Korean song title were both understood; the cached replay is instant; the bad-key message is clear. A second run on the same picks overlapped the first by only 2 of 15 songs, so "New playlist" really gives a new list.

**Problems found:**

| Area | Problem | Personas |
|---|---|---|
| Bug | Mobile: the sticky result card covers about 3/4 of the screen and hides the song list and play buttons | 2 |
| Bug | "From your answers" label on 2 songs when both questions were skipped | 1 |
| Bug | A rejected own key stays saved, so plain Develop keeps failing | 1 |
| Copy | Progress log shows internal text: "Pulling the The Witch soundtrack", model names, wrong "closest match" lookups, "not in catalog" for a film whose song is in the list | 4 |
| UX | Start over keeps the search text and scroll position (caused one accidental pick) | 3 |
| UX | Search: "X" not ranked first, "cmon cmon" finds nothing, no "No title matches that." once picks exist, mobile matches sit below the picked tiles | 4 |
| UX | "Nostalgic ↔ Now" slider looks reversed on nostalgic cards | 3 |
| Access | All play buttons are named "Preview"; Enter doesn't submit; Save card gives no feedback | 1-2 |
| Quality | Same artists across very different film sets: Mitski in 5 of 6 playlists; Ethel Cain and Caroline Polachek in 3 | 6 runs |
| Quality | Every list had exactly 2 "From the score" tracks, so most picked films get none of their own music; famous needle drops (Aftersun's "Under Pressure", Lady Bird's "Crash Into Me") were missing | 6 runs |
| Quality | Wrong facts in reasons: "Motion Sickness … maternal tension", "Pearl's porch" when Pearl wasn't picked, a repeat-song claim on a different song | 4 |

**Not verified:** audio playback (play buttons change state, but sound can't be heard in the test browser) and Save card downloads (no file appeared; may be a browser-pane limit). Mobile was emulated at 375 px, not a real phone.

**Next:** the bugs, copy and UX items go into one fix round (no change to how songs are picked). Playlist sameness, score coverage and needle drops change recommendation quality and need an eval run first; they are listed in [roadmap.md](roadmap.md). Real feedback from real people is still missing.

## December 1 — reason audit, P14 in the live app, two keys

**Reason audit.** All 135 "why" lines from 9 cached runs were labeled by Claude, not by a person. 10 (7.4%) were clearly wrong:
- 1 named a film the visitor didn't pick ("Pearl's porch").
- 2 had a "From your answers" label when the questions were skipped.
- 7 stated false facts about the song, e.g. "Motion Sickness … maternal tension", or a 1983 song called "90s-coded".

Two changes followed:
- A code check (`lib/reasons.ts`) rejects or strips reasons that name an unpicked title or claim a repeat song or answers that weren't given.
- A prompt line asks each reason to describe sound and mood plus the link to a picked title, instead of retelling lyrics or stating song facts.

6 new runs on the same pick sets gave 2 clearly wrong reasons in 90 (2.2%). Stretched or generic reasons stayed at about 1 per playlist; those mostly come from weak picks. The comparison is directional only:
- 5 of the 6 new runs fell back to `gemini-3.5-flash-lite`.
- The labeler knew which runs came after the change.

**P14 in the live app.** `EXP_PLAN_EXECUTE=1` is set for local dev (`.env.development.local`).
- **First 6 runs:** only 1 of 6 finished. The other 5 ran on `gemini-3.5-flash-lite`, which searched for only about 10 songs, so its playlist came up short. P14 had 2 turns and no repair turn, so those runs failed with "ran out of turns".
- **Fix:** P14 now gets one more search turn and one more write turn when the playlist is short (4 turns at most; the normal path is still 2).
- **After the fix:** 6 of 6 finished. 4 finished in 2 turns; 2 needed the repair turns.
- The earlier P14 eval used the larger models, so it never hit this case.

**Two server keys.** `GEMINI_API_KEY_2` (from a second Google project) is used when the first key's models are out of quota. The server always picks the key whose best available model ranks highest, so a second key's larger model is tried before the first key falls to `flash-lite`. "Busy" is treated as model-wide, so it doesn't trigger a key switch. Today, `gemini-3.5-flash` and `3-flash-preview` were also busy, so the runs still ended on `flash-lite`.

**Slider.** A prompt line now says 0 = the first word and 100 = the second. "Nostalgic ↔ Now" still came out at 65–85 in every run. The model seems to read it as "how recent is the music", and most picks are from after 2015, so the axis wording itself is ambiguous.

**Eval after these changes (vibe-dev, `p14-repair-reasons-exact15-r3`).** P14 on, with the repair turn, the reason check, the sound-first reason line, the Intimate/Epic axis and two keys.

| | P14 (Nov) | r3 (Dec 1) |
|---|---|---|
| Complete | 12/12 | 11/12 |
| Hit@15 | 8.33% | 7.88% |
| Coverage | 78.3% | 75% |
| Modern share | 59.4% (fail) | 59% (fail) |
| p50 / p90 | 21.0 s / 28.8 s | 24 s / 57 s |
| Max calls | 5 | 5 |

- The drop of 0.45 points in Hit@15 is well inside the 3-point noise band; this is not a regression signal. The run is not a clean pairing either.
- **Models:** the large models were busy or out of quota, so the second half of the items ran mostly on `gemini-3.5-flash-lite` (5-10 s per item). Per-item models are not recorded.
- **The one failure:** Notting Hill ran out of turns even with the repair turn, on the small model.
- **Second key:** the log showed "quota reached on one key, re-ranking keys" twice, so it was used live for the first time.
- **Two earlier labels are invalid** (`p14-repair-reasons-exact15` and `-r2`). Node TLS failed (ADR-0022) and no model call went out; both are kept unchanged and excluded.

## December 1 — fixed-lite P16 generation finished

This isolated study used the **old recommendation version**, fixed `gemini-3.5-flash-lite`, and two existing server keys (slot 2 preferred). It did not import the demo application's new P14 repair, reason checks, prompt or slider changes. Only requested playlist length differed between the two study arms; original and full-chain experiments remain separate.

| Outcome | 15-track arm | 10-track arm |
|---|---:|---:|
| Planned first non-quota outcomes recorded | 12/12 | 12/12 |
| Exact requested-length playlists | 10/12 | 12/12 |
| Retained short outputs | 12 and 14 tracks | None |
| Median seconds, successful outputs only | 7.292 (n=10) | 6.379 (n=12) |
| P90 seconds, successful outputs only | 11.586 | 9.850 |
| Modern-share failures among full outputs | 3/10 | 3/12 |
| Maximum cumulative model-call events per item | 6 | 6 |
| Actual HTTP attempts, all segments including rate history | 52 | 47 |

Ten tracks completed more reliably in this 12-item sample. The 0.913-second difference between conditional medians is descriptive: successful subsets differ, and the 15-track arm is incomplete under the exact-length protocol. Conditional artist-match@K was 4.67% (K15, n=10) and 6.67% (K10, n=12); these denominators and item sets are not directly comparable. The automatic common10 mean difference also mixes successful subsets and must not be presented as paired quality lift. Judge scores remain pending, and three complete playlists in each arm fail the unchanged 60% modern-share guard. **No recommendation default was adopted; the product remains at 15 tracks.** The nine-item held-out test remains untouched.

The study made 99 actual HTTP attempts across both arms, including rate interruptions (50 on slot 2, 49 on slot 1). Raw `httpAttemptsTotal` summaries show only the latest process; cumulative numbers above come from the persistent ledger. All previously reviewed non-quota outputs were preserved. Generation finished December 1 at approximately 20:36 Pacific (raw result filenames use December 2 UTC).

Next: fixed-lite P17 compares optional lyrics off/on in fresh cohorts. Its source/runtime checks pass with no applicable saved cooldown, but the agent's actual launch is blocked by `/bin/ps` permission denial, before key or network access. No P17 model request or result has been generated. P18 remains a separate Gemma context-judge candidate pending actual human review. Daily automation remains canceled. Detailed outputs and evidence stay local; only aggregates appear here.

## December 2 — adopt ten tracks by owner decision

The owner chose a ten-track product default and stopped optional P16 judge follow-up. In the fixed-lite, old-source 12-item development study, K10 completed12/12 versus K15 10/12 (two short outcomes retained). Conditional successful-output p50/p90 were6.379/9.850s for K10 and7.292/11.586s for K15; successful sets differ, so these are not complete-paired latency gains. Mean modern share was67.5% versus66.0%, but three full outputs in each arm still failed the60% per-item guard. Artist-match@K was6.67% versus4.67% on differing K and successful subsets, not demonstrated quality lift.

This is an explicit product tradeoff, not a pass under the original experimental adoption protocol. Original Gemma follow-up stopped with just one valid score (Lighthouse K10:4.20/5); subsequent requests returned503. No arm mean or paired judge comparison is available. The owner declined further scoring. Keep all raw generation/scoring results, the original P6 calibration and archived verdicts unchanged; no held-out test has run. No fixed-lite model or P17 lyrics switch is adopted by this length decision. Applying length10 to today's demo source is a new product configuration, not a reproduction of the frozen old-source P16 run.

Current generation targets exactly10 grounded tracks;9 is incomplete. Artist and soundtrack caps remain2 each. Baseline output uses the same target. Cache keys include playlist length so old15-track replays are not served as new10-track runs. Previously saved15-track results and screenshots remain historical. See [ADR-0023](adr/0023-ten-track-default-owner-decision.md).


## December 2 — P17 optional lyrics: generation complete, not adopted

Both fresh fixed-lite arms finished all 12 development items with exactly 10 tracks (24 complete outputs). Source/input fingerprints and all 9,002 manifest files match. This study varies optional lyric-tool availability on the frozen old recommendation source; it is separate from the current demo's length decision and other code changes.

| Metric | Lyrics off | Lyrics available |
|---|---:|---:|
| Complete playlists | 12/12 | 12/12 |
| Artist match@10 | 7.50% | 8.33% |
| Recall@10 | 4.80% | 5.13% |
| NDCG@10 | 7.89% | 11.45% |
| Distinct artist coverage | 74.17% | 72.50% |
| Median / p90 time | 7.471 / 8.917 s | 6.469 / 9.153 s |
| Mean 2015-or-newer share | 61.67% | 64.17% |
| Playlists below 60% modern share | 5 | 6 |
| Playlists over six model-call events | 0 | 1 (maximum 7) |
| Cumulative actual model HTTP attempts | 48 | 47 |
| Lyric tool / HTTP calls | 0 / 0 | 4 / 4 |

Only Ex Machina used the tool: four successful excerpt retrievals, all four tracks selected. Thus just 1/12 playlists and 4/120 selected tracks in the on arm were exposed to retrieved lyric text. Ex Machina's artist-match score was zero in both arms; this does not measure semantic lyric quality or establish that lyrics cannot help. All observed nonzero artist-match differences occurred in items that did not invoke the tool. Across the 12 paired items, two improved, two worsened and eight tied; the aggregate gain is only 0.83 percentage points. It cannot establish a causal benefit from reading lyrics. The lower median also does not isolate lyric retrieval overhead; the on-arm p90 is slightly higher.

Both arms have zero catalog-rejection count and zero alternate-version keyword flags, with artist/score caps at two; these are the recorded checks, not independent audio verification. All 120 release years are known in each arm. The on arm has six per-item modern-share failures and one call-cap failure. Original Gemma scoring has not run, so no LLM quality comparison is available. **Do not adopt P17:** there is insufficient demonstrated lyric benefit and the unchanged per-item guards fail. Keep lyrics off by default; the owner-selected ten-track length remains adopted separately. Do not rerun selected outputs or claim lyrics are ineffective in general.

There were 95 cumulative model HTTP attempts including preserved quota interruptions, plus four lyric HTTP requests. Raw summary HTTP totals describe only the latest process and must not replace these ledger totals. Generation finished December 2 at 17:23:55 Pacific. No new model request, source repair, held-out evaluation, push or deployment was made during review.


## December 2 — P17-B explicit lyric guidance: usage improves, no default adoption

Both fresh arms completed all 12 development inputs with exactly ten tracks, on the same frozen source/input and fixed gemini-3.5-flash-lite. Both enabled the same lyric retrieval tool; only the system workflow and corresponding tool description differed. The optional control's complete model-visible prompt/tools were integration-tested identical to old P17 enabled lyrics. These are new cohorts; no old P17 output was reused.

| Metric | Original optional prompt | Explicit guided prompt |
|---|---:|---:|
| Complete ten-track playlists | 12/12 | 12/12 |
| Playlists actually calling lyrics | 0/12 | 11/12 |
| Lyric checks / selected tracks with returned text | 0 / 0 | 30 / 30 |
| Lyric HTTP requests / cache hits | 0 / 0 | 28 / 2 |
| Artist match@10 | 5.00% | 8.33% |
| Recall@10 | 4.12% | 4.80% |
| NDCG@10 | 7.61% | 8.97% |
| Distinct artist coverage | 75.83% | 73.33% |
| Median / p90 time | 6.470 / 9.368 s | 7.732 / 9.972 s |
| Mean 2015-or-newer share | 65.00% | 62.50% |
| Per-item modern-share failures (<60%) | 5 | 4 |
| Maximum cumulative model-call events | 5 | 6 |
| Cumulative actual model HTTP requests | 42 | 52 |

The guided arm made 30 distinct checks summed across playlists, with no duplicate-ID or over-three query-budget violation. All 30 returned a lyric excerpt and all checked tracks were selected, covering 30/120 = 25% of final selections; the remaining 75% were not text-checked. No instrumental/missing/error/unknown-ID response was recorded. Short excerpts are not complete-song or independently verified semantic evidence. Usage is a clear observed improvement in this cohort, while the behavior of the one zero-check item cannot be explained from telemetry alone.

Across all 12 matched inputs, artist match improved in two, worsened in one and tied in nine: mean gain 3.33 percentage points. This is promising single-cohort evidence for the guided workflow, not proof that reading lyrics alone caused the gain or that users prefer it. Additional instructions and model effort are part of the intervention. Median time increased 1.262 seconds (19.5%); paired mean time increased 0.634 seconds. Cumulative model requests increased ten (23.8%), plus 28 lyric HTTP requests. These whole-run differences do not isolate retrieval overhead.

Both arms recorded zero catalog rejections and zero alternate-version keyword flags, full release-year coverage, and artist/score caps of two. Neither exceeded the six-call maximum; the guided arm still has four per-item modern-share failures despite its aggregate mean exceeding 60%. Coverage decreased 2.50 percentage points. **Keep P17-B as a promising candidate, not the default:** the original unchanged guardrail rule still fails, and no original-Gemma judge comparison or held-out evaluation was run. The owner-selected ten-track product default remains; no lyric switch or model change was applied.

Generation finished December 2 at 18:44:07 Pacific. All 9,005 manifest files matched on review. The ledger contains 94 matched HTTP starts/finishes: 91 successes and three rate responses, with no unresolved attempt. No new API request, selective regeneration, threshold relaxation, push or deployment was made during review. Detailed results stay local; this section reports aggregates only.


## December 2 — owner adopts P17-B guided lyric workflow

After reviewing the P17-B results, the owner explicitly chose to enable the guided lyric workflow in the product. The fixed-lite study completed 12/12 ten-track outputs per arm; actual lyric use rose from 0/12 to 11/12 playlists (30 checked/selected tracks, 25% of selections), artist match@10 from 5.00% to 8.33%, and median latency from 6.470 to 7.732 seconds. Model HTTP attempts rose from 42 to 52, plus 28 lyric HTTP requests and two cache hits. Two inputs improved in artist match, one worsened and nine tied. Four guided playlists still failed the per-item modern-share guard; no independent judge comparison was completed. This owner-selected product tradeoff does not retroactively pass the original experiment protocol or validate the combined current demo configuration.

The current ten-track agent now enables P17-B guidance by default: before writing, request up to three distinct vocal candidates whose selection depends on lyrical themes, in parallel, even if familiar. The model is instructed to use only returned short-excerpt evidence; missing/error/instrumental results do not establish lyrical meaning. Usage remains prompted, not forced, and it is not a claim that every final track's lyrics are checked. The exact normalized full-title/full-artist retrieval r2 from the tested snapshot is included, replacing the older first-token artist lookup. Optional telemetry contains no lyric text.

The existing sound/mood-oriented public reasons, artist/score caps, exact-ten target, provider settings and other code remain. `EXP_LYRICS=0` explicitly disables both tool exposure and its handler, and overrides any saved guided setting. Cache keys include lyric retrieval/guidance policy, so earlier unassisted ten-track results are not replayed as guided results. P14 plan/execute receives a tool turn before writing when combined with guided lyrics; its four-round budget remains. This compatibility scheduling is offline-tested, not a live evaluated recommendation result. Frozen P16/P17/P17-B/P18 snapshots are unchanged. No API request, push or deployment was made for integration. See [ADR-0024](adr/0024-guided-lyrics-owner-adoption.md).


## December 2 — P18 alternate fixed-lite model prepared

After three Gemma503 responses with zero scores, the owner requested the existing free gemini-3.5-flash-lite model used in P17-B. A separate frozen snapshot and empty checkpoint are prepared; the Gemma source, request history and original P6 judge remain unchanged. Same twelve historical fifteen-track playlists, 180 tracks, 24 A/B arms, exact original prompt/rubric/interface, synthetic commuting B and null-context A. No song generation, product-model change or held-out access.

The new scorer shares P17-B's model and the recommender's model family. Every saved outcome is explicitly model-bound, independentJudge:false, calibrationAuc:null, referenceJudgeAucInherited:false, qualified:false, humanValidated:false, exploratory:true and adopted:false. No old AUC is transferred; no manual-review prerequisite is enabled. Complete score means require all24 arms with finite valid values, and still cannot establish reliable or independent judging.

The separate launcher is `outputs/run-p18-fixed-lite-free-api.sh` in the local Codex workspace. It uses the two existing project keys (slot2 preferred, only429 switches keys), fixed model, no SDK retries, saved per-arm progress, shared cooldown/lock/process and request-ledger guards. No original Gemma checkpoint is copied or resumed. Seventy-two offline tests passed and independent review found no important issue. Source/runtime/input check passed; actual agent execution remains blocked before keys/network by process-inventory permission and the saved shared cooldown until December2 19:11:29.886 Pacific. No new model request or availability probe was made. Endpoint validity, available free quota and complete numeric results still require actual owner-terminal execution. Manifest identity: 3d2848425739fbbfbb73fe16767bbe0ec4ca8f589a1ab80be64b2ed8ffa1f4d3.


## December 2 — P18 fixed-lite finished: context scores remain incomplete

The new fixed gemini-3.5-flash-lite run recorded all 24 first outcomes for the twelve frozen historical fifteen-track playlists. All 4,120 manifest-bound files and configuration identities match. It is finished, not a fully valid scoring comparison. No original Gemma output or checkpoint was merged.

| Result | A: no listening moment | B: synthetic commuting |
|---|---:|---:|
| Planned / recorded arms | 12 / 12 | 12 / 12 |
| Complete valid numeric arms | 12 | 3 |
| Incomplete arms, retained unknown scores | 0 | 6 |
| Invalid output, null without required explanation | 0 | 3 |

In A, contextFit=null is correct because no context was supplied. B needs a numeric contextFit for each of its fifteen tracks to qualify as complete: only45/180 applicable context ratings (25%) were available from complete arms. Six B arms returned null context scores with explanations; three also returned null but omitted the required uncertainty explanation. All responses ended normally; output truncation was not recorded. The transport layer made25actual model HTTP requests:24HTTP200 and one429, using slots2/1 for16/9attempts. There was no503 in this run and no unresolved request; the batch bridge is finished.

The immutable B payload does supply moment=commuting, verified through the same paired-input construction used for requests. Some model explanations nevertheless say no moment was supplied, or treat the broad commuting label as insufficient constraints. That is observed instruction/context-handling failure or abstention, not evidence that the application forgot the moment. JSON completeness also failed for three arms. The prompt's null-context example and broad-context wording are possible contributors, not experimentally established causes.

Whole-study filmFit/contextFit means remain null under the frozen all24-valid rule. Do not average only the three successful B cases into a headline A/B comparison, replace unknown values with guessed numbers, or selectively retry these final nonquota outcomes. No conclusion about better recommendations, lower quality due to context, or human preference follows. This is metadata-only judging; no audio or lyric review was supplied. The light scorer shares the recommender's model family and is uncalibrated, independentJudge:false, qualified:false and adopted:false; original P6 AUC0.773 is not inherited.

**Do not adopt P18 in the stable evaluation pipeline.** It solved the repeated-Gemma503 availability issue in this run, but did not provide sufficiently complete context ratings. Preserve this failed comparison. A future change to context instructions/input presentation/output examples would require a new identified full cohort, while retaining genuine uncertainty and these outcomes; none was launched or queued. The owner's ten-track and P17-B product decisions remain unchanged. All detailed records stay local, with aggregates only in shared documents. No new API request, source change, push or deployment was made during review.


## December 2 — repaired six-scene P18 prepared, owner CLI pending

The owner approved12same historical playlists × six UI scenes plus a no-context control:84fresh scoring outcomes. Scene labels are Commuting,3 a.m.,Running,Working,Driving at night,Cooking. All film/track metadata remain unchanged; the old commuting field was removed from production case records. Requests now explicitly bind conditionId,hasContext,moment and synthetic-study provenance. A fixed per-case rotation balances condition order without adapting to results.

The new prompt distinguishes broad supplied context from absence, unknown song characteristics from unspecified personal taste, and includes separate no-context/null and supplied-context/numeric examples. It forbids default3scores, invented listening/lyric evidence and mandatory cross-scene score differences. Genuine unknowns retain null plus an explanation; malformed/incomplete first nonquota outcomes remain final.

The separate .local/p18-multiscene-20261202 snapshot uses fixed gemini-3.5-flash-lite and the existing two free keys. Its launcher is outputs/run-p18-multiscene-free-api.sh in the local Codex workspace. Same command resumes eligible saved quota/busy interruptions on later segments/days; source/config/input identity must match. It reports coverage and outcome counts for each scene. Whole-study means and trackIndex-paired stability/sensitivity require all84complete numeric arms. Identical scores across scenes are allowed; greater variation does not establish quality. The scorer remains uncalibrated/shared-family and cannot inherit P6AUC; no manual-review gate is introduced.

Seventy-seven offline tests passed, including actual simulated84request bodies, partial/unknown preservation, quota/busy resume and reordered-track pairing. Independent code review found no important issue. Startup verified frozen source/runtime/input/authorization and84planned arms, then failed closed on unavailable process inventory before keys or network.0new requests/checkpoints. Original P18Gemma, single-scene lite and P17-B manifests were verified unchanged. No product change, held-out access, push or deployment. Frozen identity: 706102b792d03e81728037294a426663a71c95baec9f2419d7ca90eee982a628.


## December 2 — multi-scene P18 complete: full coverage, auxiliary diagnostic only

All 84 first outcomes completed with valid finite scores on twelve unchanged historical fifteen-track playlists and seven conditions. Each of the six supplied contexts has 180/180 numeric context scores:1,080/1,080 in total. All 1,260 film-fit scores are numeric; no-context contextFit correctly remains null/nonapplicable. There are no unknown, invalid or request-failure scoring outcomes. This is 100%completion/coverage versus the prior single-scene run's 3/12 complete commuting arms; prompt, explicit input presentation and study order changed together, so this is a successful observed repair package rather than an isolated causal estimate for one prompt sentence. No old results were merged or selectively regenerated.

| Condition | Complete arms | Film fit /5 | Context fit /5 |
|---|---:|---:|---:|
| No context | 12/12 | 3.63 | Not applicable |
| Commuting | 12/12 | 3.75 | 3.24 |
| 3 a.m. | 12/12 | 3.64 | 3.41 |
| Running | 12/12 | 3.64 | 3.20 |
| Working | 12/12 | 3.84 | 3.34 |
| Driving at night | 12/12 | 3.58 | 3.50 |
| Cooking | 12/12 | 3.58 | 2.94 |

These are separate dimensions; do not subtract context fit from film fit and interpret that as quality loss/gain. Across all conditions, mean film fit is 3.66746; across the 72 context arms, mean context fit is 3.27130. The same 180 case/track positions are repeated across conditions, not 1,080 independent users or newly observed preferences. This set is rated more suitable for night driving/late night than cooking by this scorer; the ordering is not a universal ranking of listening situations.

Context scores use the full 1–5 range (counts 7/138/527/371/37); they are not a blanket 3. For 180 tracks, the mean maximum-minus-minimum range across the six scenes is 1.25 points;19/180 tracks have equal ratings in all six scenes. Equal ratings are allowed and variation is not itself a correctness signal. Film fit is instructed to be context-independent but has mean absolute deviation 0.27778 points from the same track's no-context score across 1,080 comparisons. Repeated-call model variability and contextual influence are not separated by this study; do not claim the drift is wholly context contamination or that the scorer is calibrated.

**Assessment:** the repaired pipeline is technically usable as a supplementary exploratory scene-fit diagnostic. It does not qualify as an independent reliable replacement for P6 or a sole criterion for choosing a winning recommendation configuration. The model remains the same gemini-3.5-flash-lite used in P17-B, shares the recommender family, and has no measured calibration AUC; original P6 AUC 0.773 is not inherited. Human review is not a collection prerequisite and none is fabricated. No product/default or primary-judge change was made in this review, and no formal adoption flag was changed. The owner-adopted ten-track/guided-lyrics product is not newly evaluated here; these remain frozen historical fifteen-track inputs.

The run ended December 2 at 19:46:22 Pacific after 90 actual HTTP attempts:84 HTTP 200 and six known minute-rate 429 responses; slots 2/1 accounted for 48/42 attempts. All prior 67 outcomes were verified unchanged. All 4,124 frozen files matched, all requests have completed outcomes, no inFlight remains, and the bridge is finished. Detailed data stay local; these documents contain aggregates only. No further API request, push, deployment, held-out evaluation or automation was started.


## December 2 — P18 scope clarification and measured scoring time

P18 rescored unchanged historical playlists; it did not regenerate recommendations with/without a listening scene. The website already passes the chosen moment to the recommendation agent. All twelve original generation-dev moment fields are empty in the frozen P16/P17/P17-B harnesses. Therefore no measured generation-stage scene quality lift or extra generation latency is available. Neither the current joint ten-track/guided-lyrics demo source nor its deployed provider chain has a new complete end-to-end benchmark or complete original-Gemma judge score. The P17-B 7.732 s median is a fixed-lite old-source experiment result, not the current website's live performance promise.

P18's no-context mean film score was 3.62778/5; the same unchanged songs scored 3.67407/5 on average when six scenes were supplied to the scorer. This 0.04630 difference is changed model judgment of identical songs, not improved recommendation quality. Context fit averages 3.27130/5; no-context context fit is nonapplicable and must not be treated as zero. These dimensions, original P6 artist-level Gemma scores and artist-reference hit percentages are not interchangeable.

| P18 condition | Mean successful scoring request seconds | p 90 request seconds |
|---|---:|---:|
| No context | 1.202 | 1.448 |
| Commuting | 1.338 | 1.753 |
| 3 a.m. | 1.160 | 1.367 |
| Running | 1.317 | 1.714 |
| Working | 1.278 | 1.711 |
| Driving at night | 1.322 | 1.616 |
| Cooking | 1.247 | 1.768 |

Each request scores fifteen already-saved tracks. Across 84 successful requests, mean 1.266 s, ordinary median 1.178 s and nearest-rank p90 1.714 s. Success-request time sums to 106.364 s; all 90 attempts sum to 107.459 s. First request to last response spanned 352.528 s (5 m 52.528 s), including local checks, minute-rate pauses and manual-resume gaps. Startup before the first request is not included. These are not playlist generation times. P18 is not invoked in the website generation path, so this review introduced no online scoring wait. Adding it later requires a real end-to-end test; medians from separate generator/scorer cohorts must not simply be added.

A complete local aggregate overview now covers 15 final generation cohorts plus P1/P6-P10/H2 and archived/interrupted scoring states. It explicitly distinguishes owner product choices from original-protocol pass, and missing results from zero scores. No new API call, code change, held-out evaluation, threshold relaxation or automatic experiment launch occurred in this reconciliation.


## December 3 — P19 final review and owner adoption of C

The independent frozen P19 study retained all 36 first non-quota generation outcomes: A no-scene 12/12 exact-ten, B label-only 11/12, C explicit guidance 11/12; both short outputs contained eight tracks. All 34 eligible scoring outcomes ended: A 12, B 9, C 11 complete valid playlists, plus one genuinely uncertain B playlist and one invalid B JSON. No selective resampling, unknown filling or held-out evaluation occurred. Recommendation quality uses only LLM filmFit/contextFit, per owner request.

All valid but unequal-scored groups averaged A 3.6583/3.1417 (n=12), B 3.7889/3.2111 (n=9), C 3.6182/3.2273 (n=11). Do not interpret those unequal means as paired treatment effects. The same eight complete-score cases averaged A 3.625/3.325, B 3.7875/3.25, C 3.5625/3.325; there were no cooking cases in this common subset. C/A's larger eleven-case subset gave film -0.0636 and context +0.0818, with five context wins/five losses/one tie. These conditional diagnostics do not establish a complete-cohort winner.

Mean generation duration over all twelve final attempts per arm, including shorts, was A 9.219, B 7.734, C 8.534 seconds. Prior interrupted attempts, reset gaps and post-generation offline catalog lookups are excluded. All 34 HTTP-200 judge responses averaged 1.181 seconds, separate from generation. The judge is fixed lite, same-family and uncalibrated for this task; original Gemma AUC 0.773 does not transfer. Three-plus scores mean plausible judged fit, not causal benefit or observed user satisfaction.

After the tradeoff was explained, the owner explicitly accepted C on December 3. Enable exact P19-C guidance locally, preserve label-only opt-out and separate cache policies; record ADR-0025. This owner adoption does not rewrite the archived experiment's adopted:false or incomplete full-study means. Current combined product source/provider behavior needs a fresh baseline for any new quality/performance claim. No model/API call, push or deployment is part of this local integration.

## December 3 — live harness follows the ten-track product (offline only)

- `scripts/eval.mts` now reads the playlist length from `lib/playlist.ts` (K = 10). Completion is exact-K, and the primary metrics are recorded as `hitAtK`, `recallAtK` and `ndcgAtK`, with `summary.targetTracks` stored in every run. Runs before this date are @15 and are not comparable to @10 numbers.
- `scripts/judge.mts` scores playlists of the length the run recorded; runs without `targetTracks` are treated as the fifteen-track runs they were.
- The source fingerprint is now the full local import closure of the harness (14 files today, including `lib/playlist.ts`, `lib/reasons.ts`, both lyric helpers and `lib/scene-guidance.ts`) plus `package-lock.json`. The run identity also binds the Node version, the target length and the number of server key slots (never key values). Any change starts a new baseline; old checkpoints cannot be resumed into it.
- No API calls were made. 42 offline tests and the TypeScript check pass. No current-product benchmark has run yet.

## December 3 — plan/execute (P14) becomes the code default

- Owner decision: `lib/agent.ts` now enables plan/execute unless `EXP_PLAN_EXECUTE=0`. Before this, the local website had it on (through `.env.development.local`) while the evaluator, which reads only `.env.local`, had it off, so live-eval numbers did not describe the website loop.
- This is a product choice. The isolated P14 run (12/12 exact-15, December 1 table) did not pass the original adoption rule, and the combined ten-track product has not been benchmarked with it yet.
- Code review follow-up: with guided lyrics, the four-round budget had no repair search left after the first write, so a nine-track first write could end the run short. Plan/execute now uses five rounds in that case (search, lyrics, write, repair search, write); calls stay under the cap of 6. A new test covers it, and another checks that an unset variable means plan/execute.
- The source fingerprint changes with this edit, so any later live run starts a new baseline. 43 offline tests and the TypeScript check pass; no API calls were made.

## December 3 — P7 final held-out evaluation completed

The owner-authorized final run of frozen product `0f9a544` completed 9/9 exact-ten playlists and 9/9 complete numeric judge outputs (90 track score pairs). Mean film fit is 3.85556/5 and scene fit 3.21111/5; generation mean/median/nearest-rank P90 is 37.912/33.795/114.180 seconds. Generation time includes in-attempt fallback and tool waits but excludes evaluator postchecks, separate scoring and between-run cooldowns. The current product is now evaluated; earlier statements that the held-out set is untouched or that this combination has no benchmark are historical.

The owner skipped the proposed new twelve-item integrated dev baseline. Scenes were predeclared synthetic inputs across six situations, not observed user preferences; hidden artist reference answers were omitted and reference match metrics were not used. This final descriptive test is not a paired estimate of improvement, an isolated scene-guidance comparison or a full pass of the original adoption protocol. Two playlists fail the unchanged per-item 60% modern-share rule (30% and 40%), despite 66.67% overall. Grounding, artist/score caps and maximum model-call events of six passed the evaluator checks; version keyword screening is not independent recording verification.

Generation made 35 model requests (31 successes, two controlled client-aborts, two busy responses). Judging made ten (nine successes and one retained 503); completed scoring was resumed after cooldown without regenerating playlists. The judge is fixed same-family gemini-3.5-flash-lite, exploratory and uncalibrated for this task; original P6 AUC 0.773 does not transfer. Empty startup failures were repaired only in an isolated r2 harness; no prior P7 API outcome existed to merge. All final processes are finished, with no in-flight request. The [aggregate-only report](evaluations/2026-12-03-p7-final.md) contains scene results and full limitations. Detailed data remain local. The final test is consumed and must not be reused to tune or resample.

## 11. To do

Open work lives in [roadmap.md](roadmap.md); finished work in the [CHANGELOG](../CHANGELOG.md). One item tracked there as P10:

- [ ] **Switching models mid-run:** when the fallback chain moves to another Gemini model, it carries the previous model's thought signatures, which might be rejected. Not observed yet.
