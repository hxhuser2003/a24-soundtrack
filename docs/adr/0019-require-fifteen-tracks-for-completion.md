# ADR-0019: Require 15 valid tracks before reporting completion

Date: 2026-11-12

## Status

Accepted. Supersedes the minimum-10 completion rule in ADR-0017. The streaming format and replacement-profile behavior remain unchanged.

Product length superseded by [ADR-0023](0023-ten-track-default-owner-decision.md) on2026-12-02: new product runs require exactly10. The historical15-track evaluation protocol and exact-length principle remain unchanged.

## Context

The product promises a grounded 15-track playlist. The original agent prompted for 15 but accepted 10 or more. In the first vibe-dev baseline, only 9 of 12 outputs had 15 tracks; three ended at 11, 14 and 13. The incomplete zero-score experiment also produced three short playlists before exhausting quota.

## Decision

Report `done` only after exactly 15 valid, unique, rule-compliant picks. If the current attempt is shorter, use the existing repair loop within its round budget. Exhausting that budget is an error, not a successful short playlist. Continue to enforce candidate IDs and artist/score caps; do not fill the list with hand-picked tracks.

Remove the remaining named-artist example from the search-tool description, consistent with ADR-0007. Evaluation checkpoints include recommendation and metric source hashes as well as input/configuration identity, so outputs from different revisions cannot be resumed together. Per-item model-call limits are checked with the maximum, not the mean.

## Consequences

Short responses can require another model turn and increase latency or quota use. An offline regression reproduces a 14-track first attempt and verifies that the agent retries before completing with 15. The repair is not yet validated against live APIs because the free recommendation quota was exhausted. Preserve the earlier baseline and experiment as pre-fix diagnostics and run a new complete development baseline before comparison. Do not resume pre-fix checkpoints into the repaired configuration.
