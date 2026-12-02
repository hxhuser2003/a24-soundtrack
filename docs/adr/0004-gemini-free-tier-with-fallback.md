# ADR-0004: Gemini free tier behind a provider layer with a model fallback chain

- **Status:** Accepted
- **Date:** 2026-10-26

## Context

The demo must cost nothing to run. The owner's school Google account blocks AI Studio, so a personal account is used. Free-tier models get overloaded (503), queue for minutes, retire names (404), and cap usage at 20 requests per model per day.

## Decision

`lib/llm.ts` abstracts providers (Gemini default; GLM, Groq, any OpenAI-compatible endpoint; Claude via the Anthropic SDK). Gemini runs a 5-model fallback chain. A busy model is skipped for 10 minutes; one out of daily quota is skipped until the reset time Google reports; state survives hot reloads. Early models get a 30 s timeout, the last one 90 s. Each switch is shown live.

## Consequences

- Roughly 15 agent runs a day at no cost.
- Mixed models within a run are possible (watch for rejected thought signatures).
- A public launch would need a paid fallback.
