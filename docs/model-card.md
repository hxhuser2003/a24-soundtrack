# Model Card: Afterimage recommender (prompted agent)

## December 3 — final P7 result

The current combined product at `0f9a544` completed **9/9 ten-track playlists** and **9/9 valid judge outputs** on the final held-out film inputs. Mean exploratory film fit is **3.86/5**, scene fit **3.21/5**; generation mean/median/P90 is **37.91/33.80/114.18 seconds**. Two playlists fail the original per-item 60% post-2015 floor, despite 66.67% overall recency. This is not an all-guardrails pass or a matched baseline improvement. The same-family lite judge is uncalibrated for this task and does not inherit P6 Gemma's AUC. Scenes were assigned synthetically; each has only one or two cases. The owner skipped the proposed new twelve-item integrated development baseline. The held-out set is now consumed; preserve this final result without tuning or selective reruns. See the [aggregate P7 report](evaluations/2026-12-03-p7-final.md) for timing scope, scene breakdown, request accounting and limitations. Earlier dated sections below are historical snapshots.

Format follows Mitchell et al., *Model Cards for Model Reporting* (2019). No weights are trained here: the "model" is a fixed configuration of hosted LLMs, prompt, tools and code rules. Local-model/fine-tuning work is outside the current active plan.

- **Last updated:** 2026-12-03
- **Version:** v0.3 configuration (see [CHANGELOG](../CHANGELOG.md))

## Model details

| | |
|---|---|
| Type | Tool-calling LLM agent with a grounded candidate pool (retrieve → rank → explain) |
| Base models | Google Gemini Flash family via the free-tier API, as a fallback chain: `gemini-3.8-flash` → `gemini-3.6-flash` → `gemini-3.5-flash` → `gemini-3-flash-preview` → `gemini-3.5-flash-lite`. Default thinking level. Alternatives supported: GLM-4.7-Flash, Groq gpt-oss-120b, any OpenAI-compatible endpoint |
| Our part | System prompt (`lib/agent.ts`), film notes (`lib/films.ts`, `lib/themes.ts`), three Deezer catalog tools plus server-side soundtrack prefetch (`lib/tools.ts`), and code rules applied to each streamed pick line |
| Inputs | 1–5 A24 film IDs; optional listening moment; optional "song on repeat"; in evals, the poster's own request text |
| Outputs | Archetype, tagline, 60–90-word portrait, four taste axes (0–100), 10 tracks, each with a signal label and a ≤ 20-word reason; written as streamed JSON lines ([ADR-0017](adr/0017-stream-playlist-as-text-lines.md)) |
| Code-enforced rules | Picks only from tool-returned IDs; ≤ 2 per artist; ≤ 2 soundtrack picks; ≤ 1 by the artist the visitor named; no duplicates; exactly 10 valid picks or keep searching; default guided-lyrics plan/execute budget 5 rounds |
| Decision records | [ADR-0002](adr/0002-ground-picks-in-tool-results.md), [0004](adr/0004-gemini-free-tier-with-fallback.md), [0006](adr/0006-theme-and-look-over-soundtrack.md), [0007](adr/0007-no-artist-names-in-prompts.md) |

## Intended use

Afterimage is intended for young film/music fans, especially teens and young adults, discovering music from film taste without a listening history. Inspired by cross-domain recommendation apps, it treats film themes and visual atmosphere as discovery signals. Contemporary discovery is an audience-driven design preference, not evidence that every young listener prefers recent music or that the exact 60% post-2015 quota is optimal. This is a product audience assumption, not a demographic research finding.

- **Primary:** a playful, explainable music discovery demo for fans of A24 films, especially teens and young adults, English-speaking.
- **Out of scope:**
  - personal profiling or any decision about a person;
  - recommendations for children's content;
  - commercial use of the generated portraits;
  - treating the "taste axes" as a measurement of personality.

## Factors

The configuration is expected to perform differently across:
- **Film:** 24 curated titles have theme/look/music notes; the other 186 rely on the model's own knowledge of the film.
- **Taste niche:** mainstream tastes are easier to hit than niche ones (synthetic results below).
- **Model in the chain:** later fallback models are smaller and may perform worse; the model used is logged per run.
- **Catalog coverage:** only songs on Deezer can be recommended.

## Metrics

Defined in [evaluation.md §4](evaluation.md):
- **Primary:** Hit@15, Recall@15, NDCG@15, artist-level, excluding artists the user named, macro-averaged.
- **Guardrails:**

| Guardrail | Threshold |
|---|---|
| Hallucination | 0% |
| Wrong version | ≤ 5% |
| Released 2015 or later | ≥ 60% |
| Per artist | ≤ 2 |
| Soundtrack picks | ≤ 2 |
| p50 latency | ≤ 90 s |
| Model calls | ≤ 6 |

## Evaluation data

| Set | What | Status |
|---|---|---|
| vibe-test | 9 held-out film-vibe items | P7 complete: 9/9 exact-ten and valid scoring; film/scene fit 3.86/3.21, exploratory judge |
| vibe-dev | 12 frozen fan-vibe items | r4 finished 9/12; P3 quota-interrupted |
| Reddit A24 slice | 14 curated threads | Secondary check; general collection paused |
| Synthetic personas | 12 Claude-written personas; smoke tests only ([ADR-0009](adr/0009-recommender-not-claude-for-evals.md)) | ✅ 6 run |

## Training data

None. The model isn't trained or fine-tuned. Prompt and rules were tuned on synthetic personas and an owner test; development comparisons use vibe-dev.

## Quantitative analyses

**Synthetic personas, v0.3, 2026-10-27** (6 personas; smoke-test quality, not a headline number):

| Persona | Hit@15 | Recall@15 |
|---|---|---|
| gothic folk | 53% | 42% |
| sad indie | 27% | 21% |
| R&B night | 53% | 42% |
| hyperpop | 50% | 37% |
| slasher pop | 20% | 16% |
| ambient modern | 15% | 11% |
| **mean** | **36%** | **28%** |

- **Hit rate by signal:** theme 53%, visual 42%, bridge 25%, you 14%, score 8%.
- **Guardrails:** all pass, except mean model calls 6.5 vs a target of ≤ 6.
- **vibe-test:** pending configuration freeze (roadmap P7); this will be the headline number.

## Ethical considerations

- **Grounding:** every recommended song exists in the catalog; reasons are model-written and can be wrong about a song's meaning (roadmap P5 adds a lyrics check).
- **Popularity bias:** LLMs favor well-known artists. Tracked with novelty and artist coverage, so a score gain from popularity alone is visible.
- **Cultural bias:** the base models and Deezer skew toward English-language and Western music.
- **Portraits:** the second-person "taste portrait" is entertainment, written to feel personal. It shouldn't be read as an assessment of the person.
- **Data:** Gemini's free tier may use prompts to improve Google's products; prompts contain only film names and short answers. No personal data is collected.
- **Unofficial:** not affiliated with A24; no A24 logos or artwork used.

## Caveats and recommendations

- Free-tier quotas (about 15 runs a day) and overloads mean a live demo can fail at peak times. Keep a recorded walkthrough.
- Results vary run to run (sampling, fallback model). Compare configurations on the same set, and treat differences under 3 points Hit@15 as noise.
- Numbers on synthetic personas measure agreement with Claude-written tastes, not real people. Use held-out vibe-test numbers once available.

## Current development snapshot — November 26, 2026

The P3–P5 and P11–P15 generation comparisons have recorded all planned first outcomes. No experimental recommendation switch has been adopted under the original protocol; P6 is the adopted independent evaluation judge. P8 local-model/fine-tuning work is removed from the active plan. The nine-item held-out test has not run.

| Configuration | Exact-15 outputs | Artist Hit@15 | p50 / p90 |
|---|---|---|---|
| Original r4 reference | 9/12 | 7.41% on complete outputs only | 36.26s / 86.78s |
| P5 lyrics | 11/12 | 3.64% on complete outputs only | 16.75s / 63.30s |
| P14 plan/execute | 12/12 | 8.33% | 21.02s / 28.85s |
| P15 compact tools | 12/12 | 5.56% | 19.11s / 28.47s |

These are separate small development cohorts with different failure/overload histories, not a guaranteed live latency or a complete paired proof of improvement. P5's qualified judge score is 4.15/5 across all 11 eligible outputs; it still has one short output, three per-item modern-share failures and two call-cap failures. P14 has five modern-share failures; P15 has five modern-share failures and one unverified title-keyword version flag (`Live Room` matched `live`); no actual incorrect recording has been established. A real November 25 screenshot run took 138.3 seconds in the agent after three model-overload switches, despite the shorter development medians.

H2 compares no extra theme, the existing manual theme and an attributable-source theme on matched film coverage. Eight sources have been collected/reviewed, but the revised extractor's first request returned 503 and produced zero valid themes. P9 collected public listening preferences, but its synthetic-film-preference generation is blocked by the Google-hosted Gemma endpoint. These are service interruptions, not completed recommendation-quality comparisons.

P16 is the owner-approved ten-versus-fifteen-track development experiment. Its first owner-run segment is rate-interrupted with four full K15 outputs and one retained short outcome; K10 has not started and no adoption has occurred. Current product output remains 15 tracks. Measure Hit@10/Recall@10 and latency in new identified cohorts rather than comparing their raw numbers directly with Hit@15 or simply truncating successful old outputs.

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


### December 1 — isolated playlist-length experiment

Fixed-lite P16 generation finished all 24 planned first outcomes using the old recommendation code and only `gemini-3.5-flash-lite`: the 15-track arm completed 10/12 (two short failures retained), while the 10-track arm completed 12/12. Successful-only median times were 7.292 and 6.379 seconds on different subsets, so the 0.913-second difference is not a complete-paired speed result. Three full outputs in each arm still fail the 60% modern-share guard; judge scoring is pending. No default change or held-out evaluation followed. This is separate from the current demo application's P14/reason changes. See the December 1 fixed-lite section in the experiment log. Fixed-lite P17 is prepared but its agent launch is blocked by process-inventory permissions; no P17 results yet. Daily automation is canceled.

## December 2 — current product decision

Ten tracks is adopted by explicit owner choice after fixed-lite P16 completed12/12 versus10/12 fifteen-track outputs. Three full outputs in each arm failed the modern-share guard; differing successful subsets prevent full paired quality/latency claims. Optional original-Gemma scoring stopped at1/22 eligible playlists (one K10 score4.20/5), after503 responses and owner cancellation; no comparative judge mean exists. Model/provider defaults, P6 qualification and frozen experiments are unchanged. Today’s demo source differs from P16’s old source, so that study does not validate the combined current product configuration. No final held-out run. See ADR-0023.

## December 2 — completed P17 result

Optional-lyrics fixed-lite generation finished 12/12 exact ten-track outputs per arm. Artist match@10 was 7.50% off versus 8.33% on, but only one on-arm item actually used lyrics (four selected tracks out of 120); its artist-match score was unchanged. Two paired items improved, two worsened and eight tied. The on arm has six modern-share failures and one call-cap failure; judge scoring has not run. P17 is not adopted, and lyrics remain off by default. The ten-track product decision is separate. Full metrics and limitations are in the December 2 P17 section of the [experiment log](experiment-log.md).

## December 2 — P17-B explicit lyric guidance

In two fresh matched 12-item fixed-lite cohorts, both ten-track arms completed 12/12. Explicit workflow guidance increased actual lyric use from 0/12 to 11/12 playlists, with 30 selected tracks receiving excerpts (25% coverage). Artist match@10 rose from 5.00% to 8.33%; two inputs improved, one worsened and nine tied. Median latency rose from 6.470 to 7.732 seconds; model HTTP requests rose from 42 to 52, plus 28 lyric HTTP requests. Four guided playlists still failed the per-item modern-share guard; no Gemma judge comparison was run. The workflow is a promising candidate, not an adopted default. Lyrics remain off in the current product; the ten-track length decision is unchanged. Full analysis is in the December 2 P17-B experiment-log section.

## December 2 — current guided-lyrics default

The owner adopted P17-B guided lyric prompting in the current ten-track agent (ADR-0024), accepting extra latency/cost while retaining four experimental modern-share failures and the missing independent judge comparison as limitations. The model is instructed to check up to three vocal theme candidates; exact normalized full-title/full-artist retrieval and short evidence-only excerpts are used. This is prompted use, not mandatory verification of all tracks. EXP_LYRICS=0 opts out safely; replay caches separate policy versions. Plan/execute permits a lyric tool turn within four rounds. The combined current source has only offline integration validation; frozen historical experiments and provider defaults are unchanged.

## December 2 — P18 light-model result

The separate uncalibrated light scorer finished all24first outcomes on historical inputs. No-context scores were complete for12/12cases, but commuting-context scores for only3/12; six returned unknowns and three lacked required uncertainty explanations. Whole-study means are unavailable, so no valid full A/B score comparison or quality lift is claimed. P18 is not adopted; the existing P6 judge and owner-adopted ten-track/guided-lyrics product remain unchanged. Detailed results stay local; see the P18 fixed-lite section in the experiment log.

## December 2 — completed six-scene P18

The repaired exploratory light scorer completed 84/84 arms; all six contexts have 100%numeric coverage (180 ratings each), compared with 25%complete commuting arms in the earlier single-scene run. Context-fit means /5: commuting 3.24,3 a.m.3.41,running 3.20,working 3.34,night driving 3.50,cooking 2.94. Film fit varies by 0.28 points on average relative to matched no-context ratings; the study does not separate call variability from context influence. The pipeline is usable as an auxiliary diagnostic, not a calibrated/independent replacement for P6 or proof of user-preference improvement. No product or judge default changed. Historical fifteen-track inputs, not the current ten-track product, were scored. Full limitations are in the experiment log.


### December 3: owner-selected scene guidance

Recognized UI moments add the exact P19-C soft selection preferences in the generator's user prompt, expanded server-side. Empty/unsupported moments remain unchanged; `EXP_SCENE_GUIDANCE=0` restores labels only. Replay cache identity includes scene policy. No audio/BPM/lyric verification is added by this formatter. P19's same-family uncalibrated judge measured film and context fit separately and did not demonstrate a stable joint gain; three-plus ratings are not causal evidence. Adoption is the owner's product choice (ADR-0025), with all original failures preserved. At that adoption point the combined revision had no new benchmark; the subsequent December 3 P7 result above evaluates the combined product at `0f9a544`, without a matched improvement claim.
