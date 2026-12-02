# ADR-0022: Record runtime certificate trust and preserve failed cohorts

Date: 2026-11-14

## Status

Accepted for local evaluation execution; no recommendation default changes.

## Context

The scheduled r3 continuation matched its saved source/input/config identity, but Node HTTPS failed with UNABLE_TO_GET_ISSUER_CERT_LOCALLY. The first item exhausted the model fallback chain on connection errors; the remaining items encountered active busy cooldowns. All nine non-quota failures were preserved. r3 finished all 12 outcomes with only three exact-15 outputs, so it cannot support a complete paired comparison.

Unauthenticated checks reproduced the Node TLS failure against Google and Deezer. Python HTTPS worked with Homebrew's existing OpenSSL trust bundle. Node --use-system-ca alone failed; NODE_EXTRA_CA_CERTS=/opt/homebrew/etc/openssl@3/cert.pem succeeded against both hosts with certificate verification enabled.

## Decision

Archive r3 unchanged, including its failures and prior quota history. Start one whole fresh 12-item development cohort labeled vibe-baseline-exact15-r4 under the repaired runtime trust configuration. Do not selectively retry r3 failures, merge cohorts, or select the favorable cohort as quality evidence. Recommendation and metric source remain unchanged.

Record Node version, trusted bundle path and SHA-256 in work/runtime-trust-r4.json. Use the same runtime configuration for all paired experiments and resumed segments, checking bundle/source/input/config identities before execution. Preflight unauthenticated HTTPS with Node before future API work; stop before starting a cohort if it fails. Never disable TLS verification.

## Consequences

The environmental mistake costs a failed cohort and a full restart. Report both cohorts and do not attribute any difference to a recommendation intervention. The r4 baseline must finish before comparisons; first-outcome preservation, quota-only retries and the original adoption thresholds still apply. No held-out data is involved.
