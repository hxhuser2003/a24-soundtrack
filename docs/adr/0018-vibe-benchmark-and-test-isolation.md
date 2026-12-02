# ADR-0018: Use the film-vibe benchmark with development/test isolation

Date: 2026-11-12

## Status

Accepted. Supersedes the benchmark and split choices in ADR-0011 and ADR-0012, and the calibration dataset in ADR-0013. Their historical reasoning and synthetic smoke-test restrictions remain applicable.

## Context

The product recommends by a film's themes, look and audience taste. General film-to-music threads often reward similarity to the soundtrack. The reviewed fan-vibe set better matches the intended construct, although it is small and incomplete.

The owner froze a source-stratified split before experiments: 12 development items and 9 test items. The original calibration implementation sampled decoys from both splits, exposing held-out answer artists during development.

## Decision

Use the 21-item film-vibe set as the headline benchmark. Tune and compare configurations only on vibe-dev. Keep vibe-test for one evaluation after configuration freeze. The general Reddit collection is paused; the 14-thread A24 slice remains secondary.

Gemma calibration uses only development items, including the decoy pool. Keep the judge only with complete, valid 1-5 scores and AUC >= 0.7. Missing responses do not count as negative evidence about model quality and cannot qualify the judge. Preserve the threshold if calibration fails.

Use artist-level Hit@15 as primary, excluding artists named in the input; report Recall@15, NDCG@15, coverage and guardrails. Adopt quality changes only with a gain of at least 3 percentage points, a coverage drop of at most 5 points and no guardrail failure. Keep detailed collected data and outputs local; publish aggregates only.

## Consequences

Results measure agreement with a small set of fan curators, not universal listener preference. Shared films can appear in both source-stratified subsets; this is an item-level holdout, not an unseen-film benchmark. No artist labels from test items may enter calibration or prompts used to tune the recommender. Report uncertainty and avoid ranking close configurations confidently.

Evaluation writes per-item checkpoints so interruptions do not discard completed work. Incomplete runs are labeled and cannot justify adopting a change. No final test number is available until configuration freeze.
