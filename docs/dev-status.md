# Development status

## December 3 — final P7 result

The current combined product at `0f9a544` completed **9/9 ten-track playlists** and **9/9 valid judge outputs** on the final held-out film inputs. Mean exploratory film fit is **3.86/5**, scene fit **3.21/5**; generation mean/median/P90 is **37.91/33.80/114.18 seconds**. Two playlists fail the original per-item 60% post-2015 floor, despite 66.67% overall recency. This is not an all-guardrails pass or a matched baseline improvement. The same-family lite judge is uncalibrated for this task and does not inherit P6 Gemma's AUC. Scenes were assigned synthetically; each has only one or two cases. The owner skipped the proposed new twelve-item integrated development baseline. The held-out set is now consumed; preserve this final result without tuning or selective reruns. See the [aggregate P7 report](evaluations/2026-12-03-p7-final.md) for timing scope, scene breakdown, request accounting and limitations. Earlier dated sections below are historical snapshots.

Lab-notebook material moved out of the README on December 1, 2026, unchanged. For the current picture, start with the [system card](system-card.md) and the [experiment log](experiment-log.md).

## Who it is for and why

Afterimage is designed for young film and music fans, especially teens and young adults who want to discover music through the films they love. It starts with five film choices rather than requiring a listening history.

The motivation came from seeing cross-domain recommendation apps: if a person's taste in one medium can help them discover another, could the emotional themes and visual atmosphere of films become a useful entry point into music? Afterimage explores that question through grounded song recommendations, visible reasons and a shareable taste card.

Contemporary music discovery is a deliberate design preference for this audience, while older songs can still be a strong match. This audience definition is product intent, not a validated demographic study. The current experimental rule of at least 60% post-2015 tracks per playlist is a testable design assumption; the target audience alone does not establish that exact cutoff as optimal.

## Evaluation commands and results (moved from the README)

```bash
npx tsx --env-file=.env.local scripts/eval.mts --label my-change            # all personas
npx tsx --env-file=.env.local scripts/eval.mts --label quick --persona s03-rnb-night,s07-slasher-pop
npx tsx --env-file=.env.local scripts/eval.mts --label my-dev-baseline --set vibe-dev
npx tsx --env-file=.env.local scripts/judge.mts --calibrate
```

The headline benchmark is the frozen film-vibe set (12 dev / 9 held-out items). Development experiments and judge calibration never use test labels. The r4 baseline finished all 12 first non-quota outcomes: nine exact-15 outputs, two genuine short outputs (13/14 tracks) and one terminated connection. Complete-output-only Hit@15 is 7.41%, Recall@15 8.40%, NDCG@15 10.72%; p50/p90 are 36.26s/86.78s, excluding failures. Maximum model-call events is 9; four of nine complete outputs fail the per-item 60% modern-share rule. No adoption is justified. Earlier diagnostic runs produced 11/12 and 12/12 complete playlists, but both failed the per-item model-call guardrail. Their paired 11-item Hit@15 is 3.64% in both, so different aggregate denominators are not an intervention win.

Gemma passed development calibration (AUC 0.773; 86 real / 86 dev-only decoys) and scored the first exact15 diagnostic baseline at 4.02/5 on 11/11 eligible outputs. Detailed data/results remain local; only aggregates are published. No experimental default was adopted. Final held-out numbers are pending configuration freeze. See [ADR-0018](adr/0018-vibe-benchmark-and-test-isolation.md), [ADR-0020](adr/0020-preserve-first-observed-outcomes-on-resume.md), [ADR-0021](adr/0021-enforce-model-cooldown-deadlines.md) and [evaluation.md](evaluation.md).


## Current development snapshot — November 26, 2026

The P3–P5 and P11–P15 generation comparisons have recorded all planned first outcomes. No experimental recommendation switch has been adopted under the original protocol; P6 is the adopted independent evaluation judge. P8 local-model/fine-tuning work is removed from the active plan. The nine-item held-out test has not run.

| Configuration | Exact-15 outputs | Artist Hit@15 | p50 / p90 |
|---|---|---|---|
| Original r4 reference | 9/12 | 7.41% on complete outputs only | 36.26s / 86.78s |
| P5 lyrics | 11/12 | 3.64% on complete outputs only | 16.75s / 63.30s |
| P14 plan/execute | 12/12 | 8.33% | 21.02s / 28.85s |
| P15 compact tools | 12/12 | 5.56% | 19.11s / 28.47s |

These are separate small development cohorts with different failure/overload histories, not a guaranteed live latency or a complete paired proof of improvement. P5's qualified judge score is 4.15/5 across all 11 eligible outputs; it still has one short output, three per-item modern-share failures and two call-cap failures. P14 has five modern-share failures; P15 has five modern-share failures and one title-keyword alternate-version flag. The flagged title is `Live Room` by Tim Hecker; its actual version correctness is unverified, so the keyword match must not be presented as a confirmed wrong recording. A real November 25 screenshot run took 138.3 seconds in the agent after three model-overload switches, despite the shorter development medians.

H2 compares no extra theme, the existing manual theme and an attributable-source theme on matched film coverage. Eight sources have been collected/reviewed, but the revised extractor's first request returned 503 and produced zero valid themes. P9 collected public listening preferences, but its synthetic-film-preference generation is blocked by the Google-hosted Gemma endpoint. These are service interruptions, not completed recommendation-quality comparisons.

P16 is the owner-approved ten-versus-fifteen-track development experiment. The first owner-run segment is quota-interrupted with four complete K15 outputs and one retained short output; K10 has not started and no adoption has occurred. Current product output remains 15 tracks. Measure Hit@10/Recall@10 and latency in new identified cohorts rather than comparing their raw numbers directly with Hit@15 or simply truncating successful old outputs.

The dated continuation notes below are historical records; use this snapshot and the local active-plan ledger for current state.

### Historical continuation (2026-11-17)

The r4 baseline and P3 have all twelve first non-quota outcomes and must not be rerun to erase failures. r4:9 exact-15,2 short,1 connection failure; conditional Hit7.41%,Gemma4.08/5 on9/9. P3:11 exact-15,1 retained13-track failure; conditional Hit4.85%,Gemma4.02/5 on11/11. Both fail per-item guardrails and neither supports an adopted improvement.

P4 finished12/12 exact-15 with Hit6.11%, but per-item guardrails fail. The current experiment is P5, lyrics tool enabled:9/12 outputs retained,3outcomes pending after daily free quota. Conditional Hit4.44%,theme-signal hit4.00% across50theme-tagged picks; no adoption. Reconcile `work/active-eval.json` and its checkpoint before any launch. Resume only after quota reset if the job is finished and still quota-interrupted:

```bash
EXP_LYRICS=1 NODE_EXTRA_CA_CERTS=/opt/homebrew/etc/openssl@3/cert.pem npx tsx --env-file=.env.local scripts/eval.mts --set vibe-dev --label exp-lyrics-exact15 --resume evals/results/2026-11-17-exp-lyrics-exact15.partial.json
```

Verify source/input/config/runtime identity and Node HTTPS first. Preserve every observed non-quota outcome and priorQuotaAttempts. After P5 all planned outcomes, continue P11-P15 separately. All original complete-paired adoption thresholds remain; no final test has run.

Hydrogen candidate update (November17): existing-key discovery and two low-thinking compatibility requests passed, including tool calls, tool-result continuation and streaming. Official free-tier availability is verified; actual project1500RPD quota and recommendation quality are unverified. Added a separate candidate baseline plan; no existing checkpoint/model default, billing or held-out evaluation changed.


November18 update: P5 finished all12 first non-quota outcomes with11 exact-15 outputs and one retained14-track failure. Original nine outputs are byte-equivalent as parsed JSON; two prior quota attempts remain. Conditional Hit@15 3.64%, Recall2.41%, legacyNDCG4.34%, coverage67.60%, p50/p90 16.75s/63.30s, maximum calls8. Three complete outputs fail modern share and two fail the call cap. Theme-signal hit2/60=3.33%; actual lyrics-tool invocation count, isolated overhead and embedding alignment remain unmeasured. No adoption. P4 Gemma now complete12/12, mean3.92222/5, after preserving10 original scores and merging only two missing exact-signature items. P5 scoring is separately checkpointed; withhold its mean while incomplete.

P11 launch protocol deviation: a new low-effort process was started before prior P5 model busy/quota deadlines were carried across processes. It is an invalid diagnostic attempt, never an adoption comparison; preserve all eventual outcomes and do not silently resample it. Process termination was attempted but denied by the runtime. Inspect work/active-eval.json and work/2026-11-18-p11-launch-protocol-deviation.json before any new work. Do not start further generators until all known cooldowns have expired; daily quota stops requests until reset. No recommendation source/default or held-out input changed. Hydrogen is pending confirmation that the existing key's project is on Free Tier; no further Hydrogen calls or billing changes.


November18 end state: P11 invalid diagnostic process finished exit0 on an explicit DAILY free-tier20-request limit (RetryInfo37899s). Seven exact-15 outputs and two non-quota short failures are retained, one rate row plus two unattempted remain (three pending outcomes). Conditional Hit8.57% is protocol-invalid and cannot support adoption; do not highlight it as a winner. No more recommender requests this local day. Resume only its original quota/unattempted rows after reset, preserving invalid-protocol provenance and every first outcome; never restart to hide the deviation. After all outcomes, continue P12-P15 separately with explicit cross-process cooldown carryover. P5 generation is finished and never retried. P5 judge exec65813/active-judge-p5.json remains running with provider503s and saved numeric progress; inspect before any duplicate, withhold incomplete mean. No new source or default change. Hydrogen billing hold remains.


### New experiment designs (November26)

P17 compares ten-track selection with the existing optional lyric tool off/on and measures actual lyric-check coverage. P18 prototypes a separate context-aware judge with distinct film-fit/context-fit outputs; the original qualified judge and P16 remain unchanged. P17 and the separate P18 batch runner are now implemented and tested offline (November 27 update below); neither has made a model request or established a quality gain. The proposed50%modern-song floor has not replaced the historical60%rule or modified frozen P16.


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

## December 1–3 — product decisions and experiment summaries (moved from the README)

These dated summaries were in the README until December 3. They are kept here as written, with later decisions noted. Full measurements are in the [experiment log](experiment-log.md); the decisions are ADR-0023, ADR-0024 and ADR-0025.

### Current product defaults (December 2)

Ten tracks with P17-B guided lyric checks enabled. The model is asked to check up to three lyrical-theme candidates before finalizing; this does not verify every song. The owner accepted the measured request/latency tradeoff despite remaining modern-share failures and incomplete independent quality validation. [Decision](adr/0024-guided-lyrics-owner-adoption.md).

### December 1 — isolated playlist-length experiment

Fixed-lite P16 generation finished all 24 planned first outcomes using the old recommendation code and only `gemini-3.5-flash-lite`: the 15-track arm completed 10/12 (two short failures retained), while the 10-track arm completed 12/12. Successful-only median times were 7.292 and 6.379 seconds on different subsets, so the 0.913-second difference is not a complete-paired speed result. Three full outputs in each arm still fail the 60% modern-share guard; judge scoring is pending. No default change or held-out evaluation followed. This is separate from the current demo application's P14/reason changes. See the December 1 fixed-lite section in the experiment log. Fixed-lite P17 is prepared but its agent launch is blocked by process-inventory permissions; no P17 results yet. Daily automation is canceled.

### Current playlist length (December 2)

Ten tracks is the owner-selected product default. Fixed-lite P16 completed 12/12 ten-track outputs versus 10/12 fifteen-track outputs. This motivated a product tradeoff, not a demonstrated paired quality win: three complete outputs in each arm failed the modern-share guard, and optional judge scoring stopped after one valid score when the owner declined further 503 retries. Older 15-track screenshots and measurements are historical. The current demo uses a different source/model configuration from that frozen experiment. [Decision and limits](adr/0023-ten-track-default-owner-decision.md).

### December 2 — completed P17 result

Optional-lyrics fixed-lite generation finished 12/12 exact ten-track outputs per arm. Artist match@10 was 7.50% off versus 8.33% on, but only one on-arm item actually used lyrics (four selected tracks out of 120); its artist-match score was unchanged. Two paired items improved, two worsened and eight tied. The on arm has six modern-share failures and one call-cap failure; judge scoring has not run. P17 is not adopted, and lyrics remain off by default (later superseded by P17-B, below). The ten-track product decision is separate. Full metrics and limitations are in the December 2 P17 section of the [experiment log](experiment-log.md).

### December 2 — P17-B explicit lyric guidance

In two fresh matched 12-item fixed-lite cohorts, both ten-track arms completed 12/12. Explicit workflow guidance increased actual lyric use from 0/12 to 11/12 playlists, with 30 selected tracks receiving excerpts (25% coverage). Artist match@10 rose from 5.00% to 8.33%; two inputs improved, one worsened and nine tied. Median latency rose from 6.470 to 7.732 seconds; model HTTP requests rose from 42 to 52, plus 28 lyric HTTP requests. Four guided playlists still failed the per-item modern-share guard; no Gemma judge comparison was run. The workflow is a promising candidate, not an adopted default. Lyrics remain off in the current product (superseded the same day: the owner adopted the guided workflow, see ADR-0024); the ten-track length decision is unchanged. Full analysis is in the December 2 P17-B experiment-log section.

### December 2 — P18 light-model result

The separate uncalibrated light scorer finished all 24 first outcomes on historical inputs. No-context scores were complete for 12/12 cases, but commuting-context scores for only 3/12; six returned unknowns and three lacked required uncertainty explanations. Whole-study means are unavailable, so no valid full A/B score comparison or quality lift is claimed. P18 is not adopted; the existing P6 judge and owner-adopted ten-track/guided-lyrics product remain unchanged. Detailed results stay local; see the P18 fixed-lite section in the experiment log.

### December 2 — completed six-scene P18

The repaired exploratory light scorer completed 84/84 arms; all six contexts have 100% numeric coverage (180 ratings each), compared with 25% complete commuting arms in the earlier single-scene run. Context-fit means /5: commuting 3.24, 3 a.m. 3.41, running 3.20, working 3.34, night driving 3.50, cooking 2.94. Film fit varies by 0.28 points on average relative to matched no-context ratings; the study does not separate call variability from context influence. The pipeline is usable as an auxiliary diagnostic, not a calibrated/independent replacement for P6 or proof of user-preference improvement. No product or judge default changed. Historical fifteen-track inputs, not the current ten-track product, were scored. Full limitations are in the experiment log.

### December 2 — what the scene timing means

P18 judges unchanged historical playlists; it does not generate new playlists conditioned on scenes. No scene-generation A/B quality or latency improvement has been measured. A successful P18 request scores fifteen saved tracks in 1.266 seconds on average; this is not current playlist generation time. The current joint ten-track/guided-lyrics demo configuration has no fresh complete live benchmark or full judge mean. P18 remains offline and adds no online scoring step. See the experiment log for complete timing scope and historical generation measurements.


### Scene guidance (owner decision, December 3)

The six listening moments now add explicit soft selection guidance, such as steady rhythm for running and lower distraction for working, while preserving film atmosphere and listener preferences. P19-C was enabled by owner choice, not a demonstrated quality win: conditional common-case context fit was unchanged versus no-scene generation, and the complete planned comparison had retained failures. A three-plus judge score indicates plausible fit under its rubric, not proof that guidance helped. The experimental judge shares the generation model family and has no measured calibration for this task. See [ADR-0025](adr/0025-explicit-scene-guidance-owner-adoption.md).

Set `EXP_SCENE_GUIDANCE=0` to use labels alone. Scene policy versions the replay cache. This combination was subsequently evaluated in the December 3 P7 final test above; historical fixed-lite times remain separate and are not website latency guarantees.
