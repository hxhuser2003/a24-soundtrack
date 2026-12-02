# ADR-0020: Preserve first observed outcomes when resuming evaluations

Date: 2026-11-13

## Status

Accepted; implementation verification follows in the experiment log. Supersedes the retry-all-incomplete wording in earlier checkpoint documentation. Recommendation behavior is unchanged.

## Context

The exact-15 live development baseline produced 11 complete playlists and one genuine 14-track out-of-turn failure. The old resume filter retained only successful 15-track outcomes and reran every other item. Repeated continuation could therefore replace observed failures with favorable outputs, violating the owner's explicit prohibition on selectively rerunning short playlists.

A preliminary fix was reviewed independently. Review identified that generic text such as "exhausted" is not reliable evidence of API quota exhaustion, and that a quota interruption on the final item must not mark the run finished.

## Decision

Retain all first observed non-quota outcomes, including short playlists and model failures. Resume only unattempted items and structurally identified API rate/quota interruptions. Preserve each retried quota interruption in `priorQuotaAttempts`; never rewrite it as a successful original attempt.

Use the LLM layer's structured `rate` error kind, rather than searching arbitrary error text, to authorize a quota retry. Keep `runFinished` (every planned item has a non-quota outcome) separate from `complete` (every planned item returned a valid 15-track playlist). A final-item quota interruption leaves both false. Partial primary means remain explicitly conditional and diagnostic.

Require matching code, input and configuration hashes when resuming. The source change requires a fresh baseline under the existing strict revision policy. Preserve the earlier exact15 and intermediate r2 runs as diagnostics; do not merge their outputs into the new revision or select a favorable one.

## Consequences

Some finished evaluations will correctly remain unsuccessful. This may prevent adopting a change, rather than making the dataset appear complete by resampling failures. Quota-only history makes across-day infrastructure retries auditable. The stricter policy costs a fresh baseline and cannot retroactively repair the provenance of earlier runs.
