# ADR-0016: Cut latency with quality-neutral fixes first; test the rest as experiments

- **Status:** Accepted
- **Date:** 2026-10-29

## Context

Runs took 60–200 s. Time goes almost entirely to model turns (first turn 7–48 s, later turns 3–20 s each, the finishing turn 20–40 s) and to waiting out overloaded models (30 s timeout each). Deezer calls take under a second. The owner wants it faster without losing recommendation quality ([ADR-0005](0005-default-thinking-plus-streaming.md) kept default thinking for that reason).

## Decision

Ship three fixes that don't change what the model decides:
1. **Prefetch soundtracks** on the server, in parallel, before the first turn; pass them (with track ids) in the first message; drop the `get_soundtrack` tool.
2. **Sticky model:** try the model that answered last first, for 10 minutes.
3. **Result cache:** replay a finished run for identical input (sorted film ids + answers) for 24 h; a button asks for a fresh run.

Treat the three changes that might affect quality as experiments on reddit-dev, each behind an environment switch (roadmap P11–P13): lower thinking, shorter output, fewer turns. Adopt one only if Hit@15 drops < 3 points and p50 improves ≥ 15 s.

## Consequences

- First measured run: prefetch 0.6 s; 84 s total, versus 60–200 s before. A cached repeat takes under 0.1 s.
- The agent still used all 6 turns, so P13 is the most promising experiment.
- Cached results can go stale if prompts change. The cache lives in `.cache/`; clear it after prompt changes.
- Soundtrack tracks enter the candidate pool even when unused, so pool size grows (about 190 vs 150).
