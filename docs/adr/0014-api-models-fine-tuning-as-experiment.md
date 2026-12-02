# ADR-0014: Demo stays on API models; fine-tuning only as an experiment

- **Status:** Accepted
- **Date:** 2026-10-29

## Context

The owner's CS544 Movie Recommendation Agent fine-tunes Qwen2.5 with SFT. Music taste here is mostly world knowledge (which niche artists a film's fans love), which large API models carry and a few thousand examples can't teach a 7B model. The demo must run live, and the school's GPUs can't serve a public site.

## Decision

Keep API models for the demo. As an optional experiment (roadmap P8), fine-tune only the final "pick 15 from the candidate pool" step: Qwen 7B + LoRA on CARC A40s, trained on reddit-dev (SFT, and GRPO with reward = Hit@15). Adopt only if it beats the API agent's own pick on reddit-test by ≥ 3 points Hit@15.

## Consequences

- The project's story stays agentic tool use + grounded generation + real-data evaluation, complementing the owner's fine-tuning project.
- A fine-tuned reranker would get its own model card.
