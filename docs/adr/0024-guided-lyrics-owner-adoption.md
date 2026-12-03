# ADR-0024: Guided lyric checks enabled by owner decision

Date: 2026-12-02

## Status

Accepted by explicit owner instruction after P17-B. The original experimental guardrails and archived verdicts remain unchanged.

## Context

After reviewing the P17-B results, the owner explicitly chose to enable the guided lyric workflow in the product. The fixed-lite study completed 12/12 ten-track outputs per arm; actual lyric use rose from 0/12 to 11/12 playlists (30 checked/selected tracks, 25% of selections), artist match@10 from 5.00% to 8.33%, and median latency from 6.470 to 7.732 seconds. Model HTTP attempts rose from 42 to 52, plus 28 lyric HTTP requests and two cache hits. Two inputs improved in artist match, one worsened and nine tied. Four guided playlists still failed the per-item modern-share guard; no independent judge comparison was completed. This owner-selected product tradeoff does not retroactively pass the original experiment protocol or validate the combined current demo configuration.

## Decision

Enable P17-B guided lyric prompting by default in the existing ten-track agent. Reuse the tested guided workflow and tool description and the matching retrieval r2. Ask for up to three distinct vocal lyrical-theme candidates in parallel before writing. Keep short-excerpt uncertainty explicit; do not invent missing lyrics or present metadata/excerpts as full-song listening verification. Do not force artificial tool use or copy lyric text into the UI.

Maintain an explicit EXP_LYRICS=0 opt-out that also disables the handler. Version replay-cache keys by lyric policy. Preserve the demo's existing provider/model selection, reasons and caps. When plan/execute is enabled, allow a lyric tool turn before writing within the existing four-round budget. This combined production source is new and is not an experimentally validated reproduction of old-source P17-B.

## Consequences

Accept extra request cost and latency as an owner-selected tradeoff. Four modern-share failures and absent independent judge comparison remain documented limitations; no statistical significance, complete protocol pass or final-test quality improvement is claimed. Preserve frozen experimental code, data, checkpoints and partial scores. Further evaluation must identify the combined configuration and never resume old checkpoints into new source. Local adoption does not authorize API work, a final held-out run, push or deployment.
