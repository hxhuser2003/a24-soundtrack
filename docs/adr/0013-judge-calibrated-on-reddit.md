# ADR-0013: Calibrate the LLM judge on Reddit answers

Benchmark/split or calibration dataset superseded by [ADR-0018](0018-vibe-benchmark-and-test-isolation.md), 2026-11-12. Historical context below.


- **Status:** Accepted (not yet implemented)
- **Date:** 2026-10-29

## Context

A judge can score picks the answer key is silent about, but only if it agrees with humans. Owner labels don't scale.

## Decision

Calibrate on reddit-dev: compare judge scores for artists humans recommended vs random catalog artists (AUC). Keep the judge only if AUC ≥ 0.7, a bar set before looking. Owner labels are optional, as a sanity check.

## Consequences

- The judge stays a secondary metric; Hit@15 stays the headline.

## Calibration result (2026-11-12)

Under the revised vibe-dev protocol in ADR-0018, Gemma achieved pooled AUC 0.773 on 86 real and 86 dev-only decoy scores across all 12 development items. All requested scores were present; the original 0.7 retention threshold was kept. Retain the judge as a secondary diagnostic. See experiment-log section 17.
