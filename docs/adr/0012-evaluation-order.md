# ADR-0012: Evaluation order, and synthetic personas as smoke tests

Benchmark/split or calibration dataset superseded by [ADR-0018](0018-vibe-benchmark-and-test-isolation.md), 2026-11-12. Historical context below.


- **Status:** Accepted
- **Date:** 2026-10-29

## Context

Free quota is limited (about 15 runs a day). Synthetic personas were the only yardstick until real data existed.

## Decision

Run the baseline on reddit-dev, then experiments on reddit-dev, then the final numbers on reddit-test once. Synthetic personas become 1–2 persona smoke tests after code changes; their baseline was deliberately left at 6 of 12. A change counts if Hit@15 rises ≥ 3 points, no guardrail fails, and coverage drops ≤ 5 points, all set before experiments.

## Consequences

- No tuning on the reported set.
- Early synthetic findings (score picks 8%) are rechecked on real data.
