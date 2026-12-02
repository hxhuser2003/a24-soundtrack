# ADR-0006: Weight themes and look above the soundtrack; calibrate for a young audience

- **Status:** Accepted
- **Date:** 2026-10-27

## Context

The owner liked 2 of 15 picks: one echoed an artist they'd named; the real hit (Paris Paloma, "Labour") matched Pearl's theme, not its score. Synthetic evals later showed score picks hit 8% vs theme picks 53%. A24's audience skews young (half of Letterboxd users are under 35); period-matching songs (1918 parlor songs for Pearl) miss them.

## Decision

Signals ranked theme > visual > you > score. Each curated title has `themes` and `look` notes, with no artist names. Code caps score picks at 2 and picks by the visitor's named artist at 1. The prompt defaults to artists active since 2015 and forbids picking a song only because it matches a film's period. Each track is labelled with its signal.

## Consequences

- The visual and thematic link shows up on the page.
- Uncurated titles depend on the model's own knowledge (tested in roadmap P4).
- Whether score picks should go to 0 is open (roadmap P3).
