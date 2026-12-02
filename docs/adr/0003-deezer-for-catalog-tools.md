# ADR-0003: Use Deezer for the agent's catalog tools

- **Status:** Accepted
- **Date:** 2026-10-26

## Context

The first tools used iTunes Search. Its ~20 requests/minute limit starved the agent's parallel searches: real songs came back as "no match". Loose album matching also misfired ("Moonlight" → a Persona 3 album).

## Decision

Back all agent tools with the Deezer API: free, no key, 50 requests / 5 s, plus related artists (collaborative filtering) and 30-second previews. Soundtrack albums must start with the film title and say original / motion picture / score / HBO, searched as title + composer. iTunes stays only for the baseline route's verification.

## Consequences

- Soundtracks found for 22 of 24 curated titles with no mismatches.
- Responses are cached per server process.
- Catalog coverage is Deezer's; regional gaps are possible.
