# ADR-0025: Explicit scene guidance enabled by owner decision

Date: 2026-12-03

## Status

Accepted by the owner's explicit choice after P19. This is a product decision, not a retroactive experimental pass or a demonstrated quality win.

## Context

P19 freshly generated twelve development cases in three matched ten-track arms: A no scene, B label only, C label plus explicit guidance. All 36 first non-quota outcomes were retained; A completed 12/12 playlists, B and C each 11/12. Both failures contained eight tracks. Among 34 eligible scoring outcomes, 32 were completely valid; one B response retained unknown track scores and another had invalid JSON. Quality conclusions use only LLM film/context fit, not reference overlap. The lightweight judge shares the recommender's model family, is uncalibrated for this task, and does not inherit P6's AUC.

The same eight cases with complete scores in every arm had A film/context 3.625/3.325, B 3.7875/3.25, C 3.5625/3.325. Their mean generation times were 9.175/7.614/8.351 seconds. C/A's larger eleven-case conditional comparison gave film -0.0636 and context +0.0818, with five context wins, five losses and one tie. No stable joint quality gain was demonstrated. All twelve final generation attempts, including short outputs, averaged A 9.219, B 7.734, C 8.534 seconds; C was about 0.80 seconds slower than the existing label-only approach. Prior interrupted attempts and cooldown gaps are excluded. These measurements concern frozen old-source fixed-lite experiments, not current website latency.

A score above three reflects judged plausibility of fit under the rubric; it does not prove a causal benefit from adding guidance or predict user satisfaction. After these limitations and latency tradeoffs were explained, the owner accepted C to make scene preferences explicit. Original archived adopted:false fields and incomplete full-study quality remain unchanged.

## Decision

Reuse the exact six P19-C guidance strings in a shared server-side formatter: commuting, 3 a.m., running, working, driving at night and cooking. They are soft preferences applied during search and selection while retaining film atmosphere and explicit listener preferences. Do not invent BPM, audio analysis, lyric evidence or driving-safety claims. Do not infer a supported scene from arbitrary custom text. Missing scene remains unspecified.

Use the formatter in both agent and baseline generation prompts, after request-level moment truncation, so the full server-owned guidance is retained. Default to guidance on; EXP_SCENE_GUIDANCE=0 restores label-only prompting. Version replay-cache identities by scene policy so old label-only results cannot be presented as guided generation. Ten-track length, lyric policy, model/provider selection, reasons, caps and other existing code remain unchanged.

## Consequences

This introduces additional prompt text, not an additional tool or scoring request. Hosted-model runtime can still change; the combined current source/provider configuration has no new complete live benchmark. No statistical superiority, verified rhythm/energy extraction, human-preference validation or inherited judge AUC is claimed. Keep original experimental snapshots/results immutable. Future experiments need a new source-identified baseline. This local adoption does not authorize push, deployment, publication or a held-out final test.
