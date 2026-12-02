# ADR-0021: Enforce model cooldown deadlines

Date: 2026-11-13

## Status

Accepted. Corrects the implementation of the cooldown policy in ADR-0004/0016; no experimental recommendation switch is adopted.

## Context

Live development baselines repeatedly contacted models already marked busy or out of quota. The fallback order appended blocked models as a last resort, undoing the documented ten-minute busy cooldown and provider-reported quota reset. This consumed extra requests and inflated latency and call counts.

## Decision

Only models whose cooldown deadline has passed can enter the request order. Keep the sticky successful model first among eligible models. If every model is unavailable and an active quota block remains, return a structured rate error without another HTTP request; otherwise return busy.

Cache quota errors alongside the existing global cooldown state, with migration for state created by an older hot-reloaded module. Successful older requests must not erase newer cooldowns, and a concurrent shorter failure must not shorten a longer block. Expired models become eligible again automatically. Preserve immediate auth/config/nonretry error propagation.

## Consequences

There is no speculative last-resort request during a cooldown. A visitor may receive an unavailable response until a deadline passes; this matches the existing stated policy and protects the free budget. No claim of quality or latency improvement is made before a fresh baseline. Source identity changes require the r3 baseline; earlier runs remain diagnostic.

Offline regression calls the real model layer with only network I/O replaced: the old behavior made six HTTP calls where three were allowed. Concurrent success/busy regressions also reproduce lost cooldowns, then verify that the block survives and the model is eligible again after reset. Independent review identified the concurrent-success issue; the fix and full suite pass are recorded in the experiment log.
