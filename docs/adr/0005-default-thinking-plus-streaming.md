# ADR-0005: Keep default thinking; handle latency with streaming

- **Status:** Accepted
- **Date:** 2026-10-26

## Context

Runs took 60–90 s, plus queueing. Lowering Gemini's thinking would speed things up but might cost recommendation quality.

## Decision

Keep the default thinking level. Stream every agent step to the page as newline-delimited JSON, so the wait shows visible progress.

## Consequences

- Total time is unchanged; perceived wait is much better.
- The progress list doubles as a demonstration of the agent.
