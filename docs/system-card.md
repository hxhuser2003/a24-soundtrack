# System Card: Afterimage

A one-page overview of the whole product: what it does, how it works, how well, and where it falls short. Details: [design.md](design.md) (architecture), [model-card.md](model-card.md) (the recommender), [evaluation.md](evaluation.md) (metrics), [roadmap.md](roadmap.md) (what's next).

- **Last updated:** 2026-11-13 · **Version:** v0.3 ([CHANGELOG](../CHANGELOG.md))
- **Unofficial fan project; not affiliated with A24.**

## What it does

Afterimage is intended for young film/music fans, especially teens and young adults, discovering music from film taste without a listening history. Inspired by cross-domain recommendation apps, it treats film themes and visual atmosphere as discovery signals. Contemporary discovery is an audience-driven design preference, not evidence that every young listener prefers recent music or that the exact 60% post-2015 quota is optimal. This is a product audience assumption, not a demographic research finding.

Pick A24 titles (usually five) from all 210 in the catalog, answer two optional questions, and get:
- a 15-track playlist with 30-second previews;
- a taste "archetype" and portrait;
- a one-line reason and signal label (themes / look / your answers / score / bridge) for every song;
- a shareable card.

The agent's work streams live while it runs.

## How it works

1. A **Gemini agent** reads what the chosen films are about (themes), how they look, and their music, plus the visitor's answers.
2. The server prefetches soundtracks; the agent **searches Deezer** with song search, related artists and artist top tracks. Every track enters the candidate pool. Lyrics checking is optional and experimental.
3. It finishes by picking 15 tracks. **Code accepts only tracks from that pool**, so it can't recommend a song that doesn't exist. Code also enforces variety rules (≤ 2 per artist, ≤ 2 soundtrack picks).

**Design lineage:** Spotify's Text2Tracks (grounded generation) and KAIST's TalkPlay-Tools (LLM tool calling for music). See [references.md](references.md).

## How well it works

| Measure | Result | Status |
|---|---|---|
| Output IDs outside the candidate pool | Rejected by code | Mechanical grounding constraint |
| Match with fan vibe labels (Hit@15, held-out vibe-test) | — | Pending configuration freeze |
| Match with synthetic personas (Hit@15, 6 personas) | 36% | ✅ smoke test only |
| Which signal works | Theme picks 53%, soundtrack picks 8% (synthetic) | ✅; recheck on real data |
| Diagnostic run time | p50 9-19 s; p90 74-111 s | Archive runs; current r4 pending |
| API tier | Free APIs only | Quota-bound |
| Simulated user walkthrough (7 AI personas, 6 live runs, 2026-12-01) | 6/6 runs gave 15 songs in ~22-47 s; simulated fit 3-4 of 5 | Not real user feedback ([log](experiment-log.md#december-1--simulated-user-walkthrough)) |

## Known limitations

- **Quota-bound:** free models queue at peak times and impose per-model request limits; actual runs per day depend on tool rounds and fallback failures.
- **Uncurated titles:** 186 of 210 titles have no hand-written notes, so they rely on the model's knowledge.
- **Catalog:** only songs on Deezer; English-language and Western music is overrepresented.
- **Reasons:** explanations can misdescribe a song. A code check removes reasons that name an unpicked film or invent the visitor's answers, and reasons are asked to describe sound rather than lyrics. In a small Claude-labeled audit, about 2% of reasons were still clearly wrong, and about 1 per playlist was a stretch. Lyrics verification exists only behind the unadopted EXP_LYRICS experiment.
- **Popularity bias:** LLMs lean toward well-known artists; this is tracked, not solved.
- **Same artists across different films:** in a simulated walkthrough, Mitski appeared in 5 of 6 playlists built from very different film sets, and each list used only 2 tracks from the films' own music.
- **No real user feedback yet:** usability so far comes from the owner's own run and a simulated persona walkthrough.
- **English only.**

## Responsible use

- No accounts or stored personal data. Prompts sent to Google contain only film names and short answers.
- Previews stream from Deezer/Apple; lyrics are never shown or stored.
- Evaluation data comes from public Reddit posts via a research archive, kept local ([datasheet](../evals/reddit/DATASHEET.md)).
- The portrait is entertainment, not an assessment of the person.

## What's next

Complete the sourced-theme feasibility work and remaining judge scoring, settle the development configuration, then run the held-out set once. See [roadmap.md](roadmap.md).

## Current development snapshot — November 26, 2026

The P3–P5 and P11–P15 generation comparisons have recorded all planned first outcomes. No experimental recommendation switch has been adopted under the original protocol; P6 is the adopted independent evaluation judge. P8 local-model/fine-tuning work is removed from the active plan. The nine-item held-out test has not run.

| Configuration | Exact-15 outputs | Artist Hit@15 | p50 / p90 |
|---|---|---|---|
| Original r4 reference | 9/12 | 7.41% on complete outputs only | 36.26s / 86.78s |
| P5 lyrics | 11/12 | 3.64% on complete outputs only | 16.75s / 63.30s |
| P14 plan/execute | 12/12 | 8.33% | 21.02s / 28.85s |
| P15 compact tools | 12/12 | 5.56% | 19.11s / 28.47s |

These are separate small development cohorts with different failure/overload histories, not a guaranteed live latency or a complete paired proof of improvement. P5's qualified judge score is 4.15/5 across all 11 eligible outputs; it still has one short output, three per-item modern-share failures and two call-cap failures. P14 has five modern-share failures; P15 has five modern-share failures and one per-item wrong-version failure. A real November 25 screenshot run took 138.3 seconds in the agent after three model-overload switches, despite the shorter development medians.

H2 compares no extra theme, the existing manual theme and an attributable-source theme on matched film coverage. Eight sources have been collected/reviewed, but the revised extractor's first request returned 503 and produced zero valid themes. P9 collected public listening preferences, but its synthetic-film-preference generation is blocked by the Google-hosted Gemma endpoint. These are service interruptions, not completed recommendation-quality comparisons.

A ten-track playlist is an owner-requested candidate for a separate development experiment. It has not been implemented or adopted; current product output remains 15 tracks. Measure Hit@10/Recall@10 and latency in new identified cohorts rather than comparing their raw numbers directly with Hit@15 or simply truncating successful old outputs.

The dated continuation notes below are historical records; use this snapshot and the local active-plan ledger for current state.

## Current development evaluation (2026-11-13)

The frozen benchmark has 12 dev and 9 held-out items. The r3 baseline finished 12 outcomes with only three exact-15 outputs after a local Node certificate-trust failure; all nine non-quota failures are preserved. The r4 cohort finished9/12 exact-15 with two short failures and one connection failure under repaired runtime trust (ADR-0022). No complete comparable baseline or final held-out result is available.

| Diagnostic archive | Exact-15 completion | Hit@15 | Model-call maximum | Judge fit |
|---|---|---|---|---|
| First live exact15 | 11 / 12 | 3.64% on complete outputs only | 10 (fails) | 4.02/5, 11/11 eligible |
| Intermediate r2 | 12 / 12 | 7.78% | 10 (fails) | Pending |

Recommendation code and switches were identical between these archives; the harness changed. On the same 11 paired complete items, Hit@15 is 3.64% in both, with mean artist Jaccard overlap 38.79%. Do not interpret different completion denominators as an intervention gain.

Gemma passed development-only calibration at pooled AUC 0.773 (86 real / 86 dev-only decoy scores), above the unchanged 0.7 bar. It is a secondary fit diagnostic, not a measurement of listener preference. Earlier results remain in the experiment log; r3 is the first revision with the final continuation/cooldown protocol.

Resume retains all observed non-quota outcomes; only typed API rate/quota interruptions can be retried, with history preserved. Blocked models are excluded until cooldown expiry. All 12 offline regressions, TypeScript and the production build passed. No experimental recommendation switch has been adopted; no test item has been evaluated. See ADR-0018 through ADR-0021 and experiment-log sections 19-23.

### Current development status (2026-11-17)

r4 finished12 outcomes,9 exact-15,2 short and1 terminated connection. Conditional Hit@15 7.41%; Gemma9/9 eligible,4.08/5. P3 finished12 outcomes,11 exact-15 and1 retained13-track failure; conditional Hit4.85%,modern52.12%,maximum calls8. Gemma11/11 eligible,4.02/5. Both fail guardrails. P4 finished12/12 exact-15 with Hit6.11%, but five modern-share failures and two call-limit failures; P5 continues its lyrics checkpoint; the baseline and P3 are never resampled. No experimental default or held-out result is available.

November17 final generator state: P5 saved9/12 full outputs,one daily-rate interruption and two unattempted items. Conditional Hit4.44%,maximum calls7 and two per-item modern-share failures; no adoption. Theme-tagged picks have4.00% answer-key hit rate (2/50), not an embedding-based alignment or actual lyric-tool-use measure. Resume only rate/unattempted items after the next daily reset. P4 qualified-judge scoring remains partial; unfinished means are withheld.

Hydrogen candidate update (November17): existing-key discovery and two low-thinking compatibility requests passed, including tool calls, tool-result continuation and streaming. Official free-tier availability is verified; actual project1500RPD quota and recommendation quality are unverified. Added a separate candidate baseline plan; no existing checkpoint/model default, billing or held-out evaluation changed.


November18 update: P5 finished all12 first non-quota outcomes with11 exact-15 outputs and one retained14-track failure. Original nine outputs are byte-equivalent as parsed JSON; two prior quota attempts remain. Conditional Hit@15 3.64%, Recall2.41%, legacyNDCG4.34%, coverage67.60%, p50/p90 16.75s/63.30s, maximum calls8. Three complete outputs fail modern share and two fail the call cap. Theme-signal hit2/60=3.33%; actual lyrics-tool invocation count, isolated overhead and embedding alignment remain unmeasured. No adoption. P4 Gemma now complete12/12, mean3.92222/5, after preserving10 original scores and merging only two missing exact-signature items. P5 scoring is separately checkpointed; withhold its mean while incomplete.

P11 launch protocol deviation: a new low-effort process was started before prior P5 model busy/quota deadlines were carried across processes. It is an invalid diagnostic attempt, never an adoption comparison; preserve all eventual outcomes and do not silently resample it. Process termination was attempted but denied by the runtime. Inspect work/active-eval.json and work/2026-11-18-p11-launch-protocol-deviation.json before any new work. Do not start further generators until all known cooldowns have expired; daily quota stops requests until reset. No recommendation source/default or held-out input changed. Hydrogen is pending confirmation that the existing key's project is on Free Tier; no further Hydrogen calls or billing changes.


November18 end state: P11 invalid diagnostic process finished exit0 on an explicit DAILY free-tier20-request limit (RetryInfo37899s). Seven exact-15 outputs and two non-quota short failures are retained, one rate row plus two unattempted remain (three pending outcomes). Conditional Hit8.57% is protocol-invalid and cannot support adoption; do not highlight it as a winner. No more recommender requests this local day. Resume only its original quota/unattempted rows after reset, preserving invalid-protocol provenance and every first outcome; never restart to hide the deviation. After all outcomes, continue P12-P15 separately with explicit cross-process cooldown carryover. P5 generation is finished and never retried. P5 judge exec65813/active-judge-p5.json remains running with provider503s and saved numeric progress; inspect before any duplicate, withhold incomplete mean. No new source or default change. Hydrogen billing hold remains.


### November26 cross-domain auxiliary data status

A separate local-only auxiliary pilot now contains30source-local Douban users with5verified positively rated films and>=5distinct positive artist references each, derived from observed release ratings.32catalogue-corroborated releases,23canonical artists,26verified film works;28distinct input groups across30users. All30source-evidence audits and independent assistant review passed;27offline tests passed. Inputs and hidden references are separated and frozen with exact source/code hashes. No independent human validation, teen/population representativeness, training readiness or recommendation-quality improvement is claimed. Coverage is English-credit popular-chart music and popular films; missing labels remain unknown, album ratings are not track ratings. Amazon prefixes are not pooled. Original benchmark, P16, qualified judge and live recommendation behavior stay unchanged; no model request/training/public data release.


### November 26 — full Amazon auxiliary dataset v2

Processed the complete Amazon 2023 movie, CD/vinyl and digital-music categories. All **1,352 users** meeting the five-film/five-artist evidence requirements are retained, with no user cap. Together with the separate 30-user Douban pilot, the catalogue contains **1,382 source profiles**. People are not matched across platforms.

The build verified 22,286,021 rating observations, every exported case, and a 30-case independent assistant sample. All 32 offline tests passed. Inputs and hidden references are separated and frozen with source, code and output hashes. A global content check removed TV episode compilations that IMDb had mislabeled as films; the failed first revision remains diagnostic evidence. Concert and music-related films remain eligible under the owner's any-film scope and carry shortcut-sensitive flags for separate future reporting.

These are incomplete, positive-only preference proxies. They are not independently human-validated, representative of young users, or evidence of recommendation improvement. No training, recommendation or judge run used this data; the original benchmark, P16, qualified judge and live product are unchanged. Raw downloads were deleted after verified processing; minimal local derivatives and provenance remain.


## November 27 — P16 interruption and P17/P18 implementation

P16's first owner-run segment ended on a saved rate interruption: four complete 15-track outputs, one retained 14-track non-quota failure, one quota-interrupted item and six unattempted items. Seven first non-quota outcomes remain; K10 has not started. The original source/input/runtime still match. The final response identified a 5-requests/minute limit with a 46-second retry hint; other fallback responses reported free quota exhaustion. The unchanged supervisor conservatively records eligibility no earlier than November 28, 00:10 Pacific (08:10 UTC). Do not infer daily exhaustion solely from the final response, restart the cohort, or rerun the short outcome. There is no paired length result or adoption.

P17 is implemented offline in a new isolated source configuration: two fresh 12-item development cohorts, both exactly ten tracks, with the optional lyric tool off/on. Common telemetry measures calls, unique candidates, found/missing/instrumental/error, cache/network requests, character counts, selected-track coverage and summed fetch/tool time without storing lyric text in results. Review found that the old lookup could accept another title by the same artist; the new retrieval r2 requires normalized full title and artist equality. Version normalization and provider metadata remain imperfect, so retrieval is not verified lyric/audio truth. Both arms use this new source; P16 and archived P5 remain unchanged. Report all outcomes and prior-quota costs, per-item caps and release-year coverage; 50% modern share remains sensitivity analysis, while the 60% rule stays. Concurrent fetch sums do not isolate wall-clock overhead.

P18 now has a separate guarded batch runner and 12 saved development cases (180 tracks, 24 paired judge arms). Every context is explicitly synthetic-study commuting, because benchmark contexts were blank. Both arms receive the same film identities and track titles/artists; only context presence differs. This candidate is unqualified: it cannot inherit the original P6 AUC or replace the qualified judge. Complete finite 1–5 scores and uncertainty/null incomplete outcomes are retained separately. Human review remains unfilled and is required before execution; approval must bind the actual reviewed record and its hash. A higher context-arm mean alone is not validation.

Both new runners enforce source/input/runtime identities, saved first outcomes, checkpoints, cooldowns, process inventory and a common model API lock. Legacy jobs retain their own guards; launch serially. Three empty historical P11/P12/P9 locks were reversibly archived after checking their saved finished outcomes and recording evidence hashes; this does not authorize retries or prove process inventory. Sandbox process-inventory denial and the saved provider deadline still block execution; P18 also needs completed human review. No lock was blindly removed, no key or model request was used in this preparation, and no recommendation or judge improvement is claimed. Live product defaults, the original qualified judge, original 12/9 benchmark, held-out answers and completed auxiliary datasets are unchanged. No push or publication.
