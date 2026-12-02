# ADR-0002: Ground every pick in tool results

- **Status:** Accepted
- **Date:** 2026-10-26

## Context

LLMs confidently invent songs (e.g. a non-existent Phoebe Bridgers title). Spotify's Text2Tracks found generating titles directly works poorly and constrains generation to item IDs. We can't train the model, but we control the system around it.

## Decision

Every track a catalog tool returns enters a per-request candidate pool with an ID. The agent's final picks may only reference pool IDs (originally a `finish` tool call; since [ADR-0017](0017-stream-playlist-as-text-lines.md), streamed text lines checked one by one). The check is enforced in code (`lib/agent.ts`), not only asked for in the prompt. Invalid IDs are rejected, and if fewer than 10 picks survive, the agent is told why and keeps searching.

## Consequences

- Hallucination rate is 0% by construction: a guardrail, not a hope.
- Recommendations are limited to what the catalog (Deezer) contains.
- The agent spends turns on retrieval, so runs take 60–90 s; addressed with streaming (ADR-0005).
