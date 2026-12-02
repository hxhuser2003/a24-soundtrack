# ADR-0011: Develop on all film → music threads; split A24 threads into dev and test

Benchmark/split or calibration dataset superseded by [ADR-0018](0018-vibe-benchmark-and-test-isolation.md), 2026-11-12. Historical context below.


- **Status:** Accepted
- **Date:** 2026-10-29

## Context

The demo is for A24 fans, so tuning should see A24 taste. But tuning and reporting on the same threads would measure memorization. Non-A24 threads are far more numerous.

## Decision

Dev = all non-A24 film → music threads + half of the A24 threads (random by thread). Test = the other A24 half, frozen. If there are fewer than 60 A24 threads, split by film instead. Anything built from thread data (tools, fine-tuning) uses dev only.

## Consequences

- Proposed by the owner.
- Reported numbers come from data never used for tuning.
