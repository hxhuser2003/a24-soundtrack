# ADR-0008: Run evaluations on Claude Haiku

- **Status:** Superseded by [ADR-0009](0009-recommender-not-claude-for-evals.md)
- **Date:** 2026-10-27

## Context

The Gemini free tier can't run a full persona set in a day. Claude Haiku 5.5 is cheap ($0.10 / $0.50 per million tokens, about $0.12 per full eval).

## Decision

Run evaluations on Claude Haiku 5.5.

## Consequences

Superseded the same day: the synthetic personas were written by Claude, so a Claude recommender would be grading a test its own model family wrote.
