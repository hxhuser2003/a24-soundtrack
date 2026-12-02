# ADR-0010: Real ground truth from r/ifyoulikeblank via the Arctic Shift archive

- **Status:** Accepted
- **Date:** 2026-10-29

## Context

No public dataset links A24 film taste to music taste: reference projects use music-only or synthetic data, and cross-domain sets have anonymized IDs or few shared users. r/ifyoulikeblank has real people asking "I like these films, what music?" and real answers. Reddit's API needs auth, PullPush refuses automated clients, and Arctic Shift's title search times out.

## Decision

Read all r/ifyoulikeblank posts since 2013 from Arctic Shift in time order (its fast path), one request every 2 s, with a descriptive User-Agent and no Reddit account. Match titles locally. Extract answer artists by exact Deezer name match, with no LLM, so extraction can't bias scoring. Document it in a datasheet.

## Consequences

- The headline metric becomes "did we recommend what real people recommend".
- The answer key is incomplete (commenters name a few artists); the judge covers that (roadmap P6).
- About 2 hours to fetch; the data stays local and isn't redistributed.
