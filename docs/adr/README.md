# Architecture Decision Records

One file per significant decision, in Michael Nygard's format (Status, Context, Decision, Consequences). Records are never deleted: a reversed decision is marked *Superseded*. See [ADR-0001](0001-record-architecture-decisions.md).

| ADR | Decision | Status | Date |
|---|---|---|---|
| [0001](0001-record-architecture-decisions.md) | Record architecture decisions | Accepted | 2026-10-29 |
| [0002](0002-ground-picks-in-tool-results.md) | Ground every pick in tool results | Accepted | 2026-10-26 |
| [0003](0003-deezer-for-catalog-tools.md) | Use Deezer for the agent's catalog tools | Accepted | 2026-10-26 |
| [0004](0004-gemini-free-tier-with-fallback.md) | Gemini free tier behind a provider layer with a model fallback chain | Accepted | 2026-10-26 |
| [0005](0005-default-thinking-plus-streaming.md) | Keep default thinking; handle latency with streaming | Accepted | 2026-10-26 |
| [0006](0006-theme-and-look-over-soundtrack.md) | Weight themes and look above the soundtrack; calibrate for a young audience | Accepted | 2026-10-27 |
| [0007](0007-no-artist-names-in-prompts.md) | No artist names in prompts | Accepted | 2026-10-27 |
| [0008](0008-evals-on-claude-haiku.md) | Run evaluations on Claude Haiku | Superseded by ADR-0009 | 2026-10-27 |
| [0009](0009-recommender-not-claude-for-evals.md) | The recommender under test must not share a model family with the test's author | Accepted | 2026-10-27 |
| [0010](0010-real-data-from-ifyoulikeblank.md) | Real ground truth from r/ifyoulikeblank via the Arctic Shift archive | Accepted | 2026-10-29 |
| [0011](0011-develop-on-all-films-test-on-a24.md) | Develop on all film → music threads; split A24 threads into dev and test | Accepted | 2026-10-29 |
| [0012](0012-evaluation-order.md) | Evaluation order, and synthetic personas as smoke tests | Accepted | 2026-10-29 |
| [0013](0013-judge-calibrated-on-reddit.md) | Calibrate the LLM judge on Reddit answers | Accepted; vibe-dev calibration AUC 0.773 (ADR-0018) | 2026-10-29 |
| [0014](0014-api-models-fine-tuning-as-experiment.md) | Demo stays on API models; fine-tuning only as an experiment | Accepted | 2026-10-29 |
| [0015](0015-english-only.md) | English-only product and docs | Accepted | 2026-10-27 |
| [0016](0016-latency-quality-neutral-first.md) | Cut latency with quality-neutral fixes first; test the rest as experiments | Accepted | 2026-10-29 |
| [0017](0017-stream-playlist-as-text-lines.md) | Write the playlist as streamed text lines, not a tool call | Accepted | 2026-10-29 |
| [0018](0018-vibe-benchmark-and-test-isolation.md) | Film-vibe headline benchmark, dev-only calibration and held-out final test | Accepted | 2026-11-12 |
| [0019](0019-require-fifteen-tracks-for-completion.md) | Require 15 valid tracks before completion; preserve revision identity | Product length superseded by ADR-0023 | 2026-11-12 |
| [0020](0020-preserve-first-observed-outcomes-on-resume.md) | Preserve first observed non-quota outcomes across resume; audit quota retries | Accepted | 2026-11-13 |
| [0021](0021-enforce-model-cooldown-deadlines.md) | Enforce busy/quota cooldowns and protect concurrent blocks | Accepted | 2026-11-13 |
| [0023](0023-ten-track-default-owner-decision.md) | Ten-track product default by explicit owner choice; incomplete quality validation preserved | Accepted | 2026-12-02 |
| [0024](0024-guided-lyrics-owner-adoption.md) | Guided lyric workflow enabled by owner choice; exact retrieval and policy-aware cache | Accepted | 2026-12-02 |
| [0025](0025-explicit-scene-guidance-owner-adoption.md) | Explicit scene guidance enabled by owner choice; no demonstrated quality win | Accepted | 2026-12-03 |
