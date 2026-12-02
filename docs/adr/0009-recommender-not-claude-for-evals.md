# ADR-0009: The recommender under test must not share a model family with the test's author

- **Status:** Accepted
- **Date:** 2026-10-27

## Context

Synthetic personas (`evals/personas.json`) were written by Claude. A model scoring well on prompts written by its own family proves little.

## Decision

While personas are Claude-written, evaluations run on Gemini (the production model) or a self-hosted open model on the school's GPUs, never on Claude. The same rule applies to the LLM judge (roadmap P6).

## Consequences

- Supersedes ADR-0008.
- Reddit threads (ADR-0010) are human-written, so the rule matters less once they're the headline.
