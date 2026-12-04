# Roadmap

## December 3 — final P7 result

The current combined product at `0f9a544` completed **9/9 ten-track playlists** and **9/9 valid judge outputs** on the final held-out film inputs. Mean exploratory film fit is **3.86/5**, scene fit **3.21/5**; generation mean/median/P90 is **37.91/33.80/114.18 seconds**. Two playlists fail the original per-item 60% post-2015 floor, despite 66.67% overall recency. This is not an all-guardrails pass or a matched baseline improvement. The same-family lite judge is uncalibrated for this task and does not inherit P6 Gemma's AUC. Scenes were assigned synthetically; each has only one or two cases. The owner skipped the proposed new twelve-item integrated development baseline. The held-out set is now consumed; preserve this final result without tuning or selective reruns. See the [aggregate P7 report](evaluations/2026-12-03-p7-final.md) for timing scope, scene breakdown, request accounting and limitations. Earlier dated sections below are historical snapshots.

## December 3 — P19-C accepted as a product choice

P19 generation/scoring is finished with failures retained (34/36 full playlists; 32/34 complete valid judge outputs). No stable joint quality gain was demonstrated. The owner nevertheless explicitly accepted the six soft scene preferences, including approximately 0.8-second mean overhead versus label-only in the frozen fixed-lite experiment. Local integration, opt-out and cache-policy isolation are documented in ADR-0025. This is not a full protocol pass, calibrated scene judge, current-product benchmark or authorization to repeat the held-out test. Preserve immutable snapshots; later experiments require new source-identified baselines.


Only decided work that is not finished. Finished measurements go in [experiment-log.md](experiment-log.md), changes in [CHANGELOG](../CHANGELOG.md), and decisions in [adr/](adr/).

Last updated: 2026-12-03 (P7 final evaluation completed)

The headline benchmark is the frozen film-vibe set: 12 development items and 9 held-out test items ([ADR-0018](adr/0018-vibe-benchmark-and-test-isolation.md)). Use development data for all experiments and judge calibration. The general Reddit collection is paused; the 14-thread A24 slice is a secondary check. All collected data and detailed evaluation outputs remain local.

| # | Remaining work | Dependency |
|---|---|---|
| P1 | Expand and independently validate the separate auxiliary dataset; current small pilot: 8 records / 55 artist labels | Preserve frozen dev/test set |
| H1 | Separate Hydrogen12-item dev baseline: existing-key tool/multi-turn/stream compatibility passed; verify actual project free quota, distinct model/config/label | Owner-requested API candidate; no default adoption |
| Freeze | Adopt only measured winners; write an ADR for each | Experiments |
| P7 (completed December 3) | Final 9/9 generation and scoring; [aggregate report](evaluations/2026-12-03-p7-final.md). No repeat or tuning on these cases. | Frozen product 0f9a544 |
| P10 | Smaller diagnostics described below | Baseline and quota |
| P9 | Music profiles collected; synthetic film preferences blocked by Gemma 503 | Service availability; no repeated busy probes |
| H2 | Compare no/manual/source-grounded themes; source prep complete, C extraction blocked by 503 | Eight valid reviewed lines, source freeze and fresh paired cohorts |
| Judge backlog | Score completed eligible P11–P15 outputs without resetting saved scores | Qualified Gemma availability |


## P18 multi-scene — finished December 2

All84outcomes have complete valid scores; six-scene context coverage100%. The repaired scorer is technically available as an auxiliary exploratory diagnostic. No primary-judge qualification, product/default adoption or held-out claim follows; original P6 remains. No further API run is queued. See the December2 experiment-log final-result section.

### Historical preparation record

Owner-approved84-outcome revision is ready in the isolated Codex workspace. New prompt/explicit condition fields, all six UI labels and no-context control; original playlists unchanged.77offline tests pass. Owner launcher outputs/run-p18-multiscene-free-api.sh; agent startup is blocked before keys/network by process inventory permissions. No requests yet. See the December2 experiment-log preparation entry.

## P18 — fixed-lite run finished, not adopted

All24first outcomes recorded: A12/12complete, B3/12complete plus6incomplete and3invalid. No complete whole-study score comparison; no further run is queued. Any later context-prompt/input repair requires a new identified full cohort and must preserve these failures. See December2 experiment log.

## P17-B — adopted by owner decision

Guided lyrics is now enabled in the local ten-track product by explicit owner choice; see ADR-0024. Original modern-share failures and incomplete judge validation remain. The new combination with today’s demo source is a separately identified configuration; do not resume old experimental checkpoints or treat historical metrics as its live performance.

### Earlier P17-B review, before owner adoption

Fresh optional/guided arms finished 12/12 exact-ten outputs each. Actual lyric use 0/12 versus11/12; artist match5.00/8.33%, p50 6.470/7.732s. Four guided per-item modern-share failures remain, judge comparison absent; no default adoption or selective rerun. See the December2 P17-B experiment-log section. Any further quality or policy decision must be separately authorized; no additional API run is queued.

## P17 — generation completed December 2

Both fixed-lite arms finished 12/12 exact ten-track outputs. P17 is not adopted: only 1/12 on-arm playlists used lyrics (4/120 selected tracks); gains occurred on unexposed items, while per-item modern-share and call-cap guards fail. No judge comparison exists. Preserve results; no selective rerun. See the December 2 experiment-log section.

## P16 — completed length decision (December 2)

Owner adopted10 tracks for the product and canceled optional judge follow-up. This is a product tradeoff supported by completeness, not a pass of original quality/guardrail adoption rules; see ADR-0023. Frozen experiments remain unchanged. Before future evaluation of the new demo configuration, adapt the repository’s legacy15-track evaluator/judge eligibility to identified K-aware runs; do not resume old checkpoints or run the held-out set through that legacy harness.

### Historical November 26 protocol

Compare exactly15 versus exactly10 tracks on all12 vibe-dev items, varying only requested length. K-aware validation/evaluation/judge eligibility and guarded CLI are implemented in a separate local experiment snapshot, with16offline tests and TypeScript checks passed; no model request yet. The then-current product default was15. Both arms need fresh source-identified configurations and the same inputs/model/tool settings. Compare first-ten artist-match/Recall@10 in both arms, each arm's full-list metrics, completion, latency, diversity and qualified judge scores. Preserve original hard caps and predeclared adoption rules; do not tune thresholds after outcomes. Existing P14/P15 or r4 outputs cannot substitute for the new15-track control. Do not use held-out labels. The older archived P16 label for vibe-answer-key construction is unrelated.

Before new runs, review the title-keyword alternate-version detector. P15 flagged `Live Room` by Tim Hecker solely because of the token `live`; actual wrong-version status is unverified. Keep its archived raw flag, annotate uncertainty, and identify any metric repair separately.

## Current owner scope

Young film/music fans, especially teens and young adults, are the intended users; cross-domain recommendation apps motivated the project. Contemporary discovery is intentional, but the exact modern-share threshold remains an assumption to validate. P3–P5 and P11–P15 generation work is complete; no new selection switch adopted, P6 judge retained, final test untouched. The original numerical adoption rules remain in force for archived comparisons. The dated notes below preserve the earlier protocol history.

## Runtime and daily continuation

The owner canceled daily automation; runs now use owner-launched foreground CLIs. Historical runtime notes follow. r3 finished with only 3/12 outputs after a Node TLS trust failure. Preserve it unchanged; ADR-0022 authorizes a whole r4 cohort under the repaired trust environment. Set NODE_EXTRA_CA_CERTS=/opt/homebrew/etc/openssl@3/cert.pem for every live job, verify its hash against work/runtime-trust-r4.json and preflight unauthenticated Node HTTPS before API work. Do not disable certificate verification. No source changed in this infrastructure repair. Resume the current unfinished experiment rather than starting daily cohorts; never retry r3's non-quota failures.

## Current development state

The r4 baseline finished all 12 first non-quota outcomes: nine exact-15 outputs, two genuine short outputs (13/14 tracks) and one terminated connection. Complete-output-only Hit@15 is 7.41%, Recall@15 8.40%, NDCG@15 10.72%; p50/p90 are 36.26s/86.78s, excluding failures. Maximum model-call events is 9; four of nine complete outputs fail the per-item 60% modern-share rule. No adoption is justified.

P3 finished all twelve first outcomes: eleven exact-15 outputs and one retained13-track failure. Conditional Hit@15 4.85%, modern share52.12%, maximum calls8; guardrails fail. Gemma scoring is complete11/11 eligible, mean4.02/5. No adoption and no generator/scorer rerun. P4 resumes its existing checkpoint under the same source/runtime; retain all prior outcomes.

The baseline is finished, not successful; do not resample it. Run the remaining predeclared experiments for honest diagnostic evidence, but no conditional successful subset can satisfy the original complete-paired adoption requirement. If none qualifies, freeze no new experimental default. The held-out set remains untouched until the prescribed development work ends.

## Finished baseline and calibration

The r4 baseline and qualified Gemma calibration are finished and archived. Do not start another baseline or recalibrate merely for a daily continuation. Use the current P5 checkpoint with EXP_LYRICS=1, matching identities and quota-only retries. Save all original failures and quota history; distinguish every-planned-outcome runFinished from exact-15 complete. P4 is finished. After P5 finishes, proceed with P11-P15 in table order. Necessary recommendation/metric source fixes require their own tests/review and a separately identified configuration; never change an in-flight run.

## Quality experiments

Run separately against P2 on all 12 development items:

| # | Switch | Label |
|---|---|---|
| P3 | `EXP_MAX_SCORE_PICKS=0` | `exp-no-score-exact15` |
| P4 | `EXP_THEMES_ALL=1` | `exp-themes-exact15` |
| P5 | `EXP_LYRICS=1` | `exp-lyrics-exact15` |

Use `npx tsx --env-file=.env.local scripts/eval.mts --set vibe-dev --label <label>` with one switch at a time. P4 changes catalog notes for X, The Lighthouse and C'mon C'mon, so compare those items as well. P5 must report theme-signal hit rate and added latency. A separate embedding-based theme-alignment diagnostic remains unimplemented; do not claim it has been measured.

Adoption requires Hit@15 to rise by at least 3 percentage points, artist coverage to fall by at most 5 points, and no guardrail to fail. Report results as directional given the small sample.

## Latency experiments

| # | Switch | Label |
|---|---|---|
| P11 | `EXP_REASONING_EFFORT=low` | `exp-effort-low-exact15` |
| P12 | `EXP_SHORT_OUTPUT=1` | `exp-short-output-exact15` |
| P13 | `EXP_MAX_ROUNDS=4` | `exp-max-rounds-4-exact15` |
| P14 | `EXP_PLAN_EXECUTE=1` | `exp-plan-execute-exact15` |
| P15 | `EXP_COMPACT_TOOLS=1` | `exp-compact-tools-exact15` |

Use vibe-dev and a separate run per switch. Retain the previously specified latency rule: p50 improves by at least 15 seconds, Hit@15 drops by less than 3 percentage points, and no guardrail fails. Do not reinterpret noisy differences as a clear win.

## Freeze and final evaluation

Completed December 3 under an explicit owner decision to skip the new integrated dev baseline: P7 evaluated frozen product `0f9a544` once, with ten tracks and LLM film/scene-fit scores. Results and protocol deviations are in the [final report](evaluations/2026-12-03-p7-final.md). Historical @15 development results and Gemma scores are not interchangeable with these @10 exploratory scores. No new freeze experiment or rerun is pending. Any future product experiment needs a new protocol and independent evaluation data; never tune on the consumed test set.

## Smaller diagnostics (P10)

- Candidate-position bias: shuffle tool-result positions and compare.
- Explicit planning: measure an initial shared-theme/search plan on development items.
- Model switching: monitor whether a fallback model rejects another model's thought signatures.
- An owner taste persona is an optional sanity check, not the benchmark.
- Claude agent mode would require a separate Anthropic tool loop and cannot evaluate Claude-authored synthetic personas.

## From the simulated user walkthrough (December 1)

Items that change which songs are picked need an eval run before adoption ([experiment-log.md](experiment-log.md#december-1--simulated-user-walkthrough)):

- Artist repetition across playlists and too few tracks from the films' own music: **not planned** (owner decision, December 1).
- **Reason accuracy:** some reasons misdescribe the song. A code check for unpicked film names and false answer labels is in the current fix round; checking what a song is about needs lyrics (P5).
- **Share link:** a reload loses the result and there is no link to come back to.

## Optional work

P9 uses public listener music preferences as a separate auxiliary dataset; its generated film preferences must remain explicitly synthetic. Local-model/fine-tuning work has been removed from the active plan; historical records and unrelated school jobs are retained.

## Parked ideas

Model cascades, semantic caching and a retrieve-first ranking call remain undecided until latency experiments report. See [experiment-log.md](experiment-log.md) for prior research.

## Hydrogen candidate (owner request, November17)

Official Gemini4Hydrogen free-tier availability and model ID gemini-4-hydrogen are verified. Existing key model listing and two small real tool/multi-turn/streaming calls passed with low reasoning; no new key, billing or source change was required. A universal1500free generation requests/day entitlement is not verified; use the actual AIStudio project RPM/TPM/RPD. List access does not certify a particular quota.

Add an independent twelve-item vibe-dev baseline with LLM_MODEL=gemini-4-hydrogen and a distinct label/model/config identity after quota review. Do not change the old P5 checkpoint's model, merge results, tune on held-out labels, or claim the low-thinking smoke proves default-thinking latency/quality. Keep the old core comparisons and frozen test protocol intact.


November18 update: P5 finished all12 first non-quota outcomes with11 exact-15 outputs and one retained14-track failure. Original nine outputs are byte-equivalent as parsed JSON; two prior quota attempts remain. Conditional Hit@15 3.64%, Recall2.41%, legacyNDCG4.34%, coverage67.60%, p50/p90 16.75s/63.30s, maximum calls8. Three complete outputs fail modern share and two fail the call cap. Theme-signal hit2/60=3.33%; actual lyrics-tool invocation count, isolated overhead and embedding alignment remain unmeasured. No adoption. P4 Gemma now complete12/12, mean3.92222/5, after preserving10 original scores and merging only two missing exact-signature items. P5 scoring is separately checkpointed; withhold its mean while incomplete.

P11 launch protocol deviation: a new low-effort process was started before prior P5 model busy/quota deadlines were carried across processes. It is an invalid diagnostic attempt, never an adoption comparison; preserve all eventual outcomes and do not silently resample it. Process termination was attempted but denied by the runtime. Inspect work/active-eval.json and work/2026-11-18-p11-launch-protocol-deviation.json before any new work. Do not start further generators until all known cooldowns have expired; daily quota stops requests until reset. No recommendation source/default or held-out input changed. Hydrogen is pending confirmation that the existing key's project is on Free Tier; no further Hydrogen calls or billing changes.


November18 end state: P11 invalid diagnostic process finished exit0 on an explicit DAILY free-tier20-request limit (RetryInfo37899s). Seven exact-15 outputs and two non-quota short failures are retained, one rate row plus two unattempted remain (three pending outcomes). Conditional Hit8.57% is protocol-invalid and cannot support adoption; do not highlight it as a winner. No more recommender requests this local day. Resume only its original quota/unattempted rows after reset, preserving invalid-protocol provenance and every first outcome; never restart to hide the deviation. After all outcomes, continue P12-P15 separately with explicit cross-process cooldown carryover. P5 generation is finished and never retried. P5 judge exec65813/active-judge-p5.json remains running with provider503s and saved numeric progress; inspect before any duplicate, withhold incomplete mean. No new source or default change. Hydrogen billing hold remains.


### P16 prepared execution (November 26)

Owner Mac command: `bash "/Users/hxh/Documents/Codex/2026-11-12/files-pasted-by-the-user-agent/outputs/run-p16-free-api.sh"`. Separate snapshot `.local/p16-playlist-length-20261126`, source hash `81c028f25b266c2e3a0723e56db5c14336af9c1d9c6d87b58d7e6996979123e3`. Both fresh12-item dev cohorts, no held-out answers. Original P15 quota implies earliestNovember27 00:10PST; longer saved provider deadlines take precedence. Script saves and exits on cooldown/quota; same command resumes later, no overnight waiting terminal required. Unknown interruption/identity mismatch stops for review. Source/runtime/CA/input/runner hashes checked; existing approved Desktop Gemini key only, inherited key overrides scrubbed. No automatic default change or judge requests. Qualified judge prompt/model/calibration stay unchanged; Hit remains reference evidence rather than a sole adoption gate.


### November26 added scope and threshold proposal

P17 is10tracks per playlist on12dev items, not10playlists. Only optional P5-style lyrics-tool availability varies; record calls/found/missing/instrumental/fetch time. Instrumentation changes require fresh paired10-track cohorts; do not silently reuse P16 as a changed-source control. Design stays local in outputs/p17-ten-track-lyrics-plan.md.

P18 is a separate experimental track-aware judge: identical movie/track information in both arms, no moment inA versus explicit moment inB, separate filmFit/contextFit, unknown scores null/incomplete. Existing qualified P6 and frozen P16 remain unchanged. Prompt/input validator/request adapter are prepared with7offline tests and explicit request retries0, but no model request or context calibration. Do not inherit AUC0.773 for a changed rubric. Do not treat higherBmean as validation; use small dev-only human-reviewed scenario checks. Local plan outputs/p18-context-judge-plan.md.

Owner proposed50%recent-song floor. This is a candidate policy, not an implemented threshold change: report both50/60in prospective sensitivity analysis, keep archived decisions and frozen P16 unchanged. P14 and P15 each have5failuresbelow60%and4below50%. A lower threshold alone does not demonstrate an algorithm improvement.


### November26 cross-domain pilot first acquisition

Owner's latest scope accepts all movies, not onlyA24. Bounded local pilot collected complete Douban processed ratings(1,133,420movie-domain,69,709music) and Amazon2023small official prefixes(8,824MoviesTV,5,270CDs). Saved200Douban+60AmazonID-levelcandidateprofiles;ZEROreadyfornamed-film/artist evaluation. MovieversusTV, exact processedUID mapping and album/artist identity still need verification. Metadata prefixes match57AmazonitemIDs only. Payload31.31MiBof100MiBcap,disk~38MiBof1GiB;sevenoffline tests passed, source hashes checked. No model requests, full-corpus download, public release or frozen-benchmark/P16change. Next resolve semantic mappings through a permitted bounded route; raw Douban semantic archive139.47MBexceeds current cap/direct403, Amazon full metadata too large. Preserve checkpoints and do not repeat completed transfers.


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
