# ADR-0017: Write the playlist as streamed text lines, not a tool call

- **Status:** Accepted
- **Date:** 2026-10-29

## Context

The playlist used to come back as one `finish` tool call, so nothing showed until the whole call arrived. The owner asked for the 15 songs to appear as they're generated. Tests showed Gemini doesn't stream tool-call arguments: a 15-pick `finish` arrived as a single chunk after 24 s. Text, by contrast, streams. Streamed tool calls do keep Gemini's thought signatures (`extra_content`), so search turns can stream as well.

## Decision

- Every model turn is streamed (`streamWithTools` in `lib/llm.ts`). Search turns are unchanged: tool calls are rebuilt from the chunks with every field kept, and passed back verbatim.
- The `finish` tool is removed. When done searching, the model writes the playlist as plain text, one JSON object per line: a profile line, then up to 15 pick lines `{id, signal, why}`.
- The server checks each line **as it arrives**: ID in the candidate pool, no duplicates, ≤ 2 per artist, ≤ 2 score picks, ≤ 1 by the named artist (`PickCollector` in `lib/agent.ts`). It sends the profile and each valid pick to the page immediately.
- Original rule (superseded by [ADR-0019](0019-require-fifteen-tracks-for-completion.md)): fewer than 10 valid picks → the model is told why, searches more, and rewrites the list; the page starts over on the new profile line.

## Consequences

- Whitelist enforcement is unchanged ([ADR-0002](0002-ground-picks-in-tool-results.md)), just applied line by line.
- First run: profile at 27.2 s; the 15 picks arrived over the next 2.2 s; done at 29.4 s, 3 turns, 0 rejected. Most of the final turn is the model *thinking* before it writes, so the perceived gain here was a few seconds, not the 20–40 s first estimated. The playlist still appears progressively instead of all at once.
- Two bugs found while building it, now handled:
  - Gemini rejects `refusal: null` on a replayed assistant message.
  - Gemini streams parallel tool calls each in its own chunk **without an `index`**, so calls are matched by `id`.
- Smoke test (s03): Hit@15 60%, guardrails all pass.
- Text output depends on the model following the line format; malformed lines are skipped, not fatal.
