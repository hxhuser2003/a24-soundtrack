# ADR-0023: Ten-track product default by owner decision

Date: 2026-12-02

## Status

Accepted by explicit owner instruction. Supersedes only the product length15 in ADR-0019; its exact-length completion principle, grounding, caps and historical evaluation verdicts remain.

## Context

The owner chose a ten-track product default and stopped optional P16 judge follow-up. In the fixed-lite, old-source 12-item development study, K10 completed12/12 versus K15 10/12 (two short outcomes retained). Conditional successful-output p50/p90 were6.379/9.850s for K10 and7.292/11.586s for K15; successful sets differ, so these are not complete-paired latency gains. Mean modern share was67.5% versus66.0%, but three full outputs in each arm still failed the60% per-item guard. Artist-match@K was6.67% versus4.67% on differing K and successful subsets, not demonstrated quality lift.

This is an explicit product tradeoff, not a pass under the original experimental adoption protocol. Original Gemma follow-up stopped with just one valid score (Lighthouse K10:4.20/5); subsequent requests returned503. No arm mean or paired judge comparison is available. The owner declined further scoring. Keep all raw generation/scoring results, the original P6 calibration and archived verdicts unchanged; no held-out test has run. No fixed-lite model or P17 lyrics switch is adopted by this length decision. Applying length10 to today's demo source is a new product configuration, not a reproduction of the frozen old-source P16 run.

## Decision

Use exactly10 grounded tracks in new agent and baseline outputs. Keep the current demo model/provider and other settings; do not adopt fixed-lite or optional lyrics as part of this change. Use a shared length constant and length-versioned cache keys. Keep the share-card renderer capable of displaying historical saved lists. Stop optional P16 judge follow-up at owner request; keep its valid progress and all raw evidence local.

## Consequences

This is a deliberate product choice despite incomplete quality validation, not a retroactive change to experimental success rules. New product source needs new identified evaluation; legacy15-track evaluator/judge defaults must be adapted before evaluating it. Existing independent experiment snapshots, results and checkpoints stay intact. No further API request, final held-out test, push or deployment is authorized by this local implementation.
