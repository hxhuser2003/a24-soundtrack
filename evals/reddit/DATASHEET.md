# Datasheet: r/ifyoulikeblank film → music answer key

Format follows Gebru et al., *Datasheets for Datasets* (2021). Status: **being built** (roadmap P1). Counts marked ⏳ are filled in when `build_testset.py` runs.

- **Last updated:** 2026-10-29
- **Files:** `posts.jsonl` (raw posts, local only), `a24_threads.json` (answer key + split), `general_dev_threads.json` (non-A24 dev pool), `a24_coverage.json`, `deezer_artist_cache.json`
- **Decision records:** [ADR-0010](../../docs/adr/0010-real-data-from-ifyoulikeblank.md), [ADR-0011](../../docs/adr/0011-develop-on-all-films-test-on-a24.md)

## 1. Motivation

- **Purpose:** an automatic answer key for "people who like these films, what music do they recommend?", the exact task of Afterimage. No public dataset links film taste to music taste ([evaluation.md §3](../../docs/evaluation.md)).
- **Created by:** the Afterimage project, for offline evaluation only.
- **Funding:** none.

## 2. Composition

**Unit:** one thread = one r/ifyoulikeblank post asking for music that names at least one film.

| Field | Meaning |
|---|---|
| `post_id`, `title`, `text`, `created_utc`, `num_comments` | From the post; text truncated to 1,500 characters |
| `a24_films` | A24 titles the post names (catalog IDs) |
| `answers` | Artists recommended in top-level comments with score ≥ 1, as `{artist, votes}` (votes = summed comment scores) |
| `split` | `dev` or `test` |

**Source size:** r/ifyoulikeblank has 261,582 posts and 1.63M comments (Arctic Shift metadata, Oct 2026). Posts since 2013-01-01 are fetched.

Posts fetched: **253,469** (2013-01-01 to 2026-10-29, 95 MB).

**Matching precision.** The first matching pass (whole-word, case-insensitive) found 1,053 "A24" threads, mostly false positives: song names and plain words ("Waves" by Kanye, "Moonlight" by Ariana Grande, "a good time", "white noise", grunge posts for "Pearl"). Three rules cut that to 72, nearly all genuine:
1. The post must have film/TV context (movie, film, A24, show, series, director, watched, scene, or a "(2019)"-style year).
2. Case-sensitive title match.
3. Skip song credits ("X by Artist", "X - Artist"); for titles that are everyday words, the film context must be within 60 characters of the title.

| Count | Value |
|---|---|
| Music-request threads naming an A24 film | **72** (35 titles) |
| …with ≥ 3 recognized artists (kept) | **20** (split by film: 9 dev / 11 test) |
| A24 titles that appear (of 210; 42 ambiguous titles excluded, e.g. *X*, *Men*, *Pi*, *Room*) | **35** of 168 searchable |
| Non-A24 film → music threads (general dev pool) | **3,142** |
| Split | by thread if ≥ 60 A24 threads, else by film; seed 24 |

**Known gaps and noise:**
- **Incomplete answers:** commenters name a few artists each, so an artist absent from a thread isn't a wrong answer.
- **Missed artists:** names Deezer doesn't match exactly, or with < 500 fans, are dropped.
- **Title matching:** whole-word, case-insensitive. Known collisions are filtered ("Pearl Jam", "The Witcher", "Moonlight Sonata", "gender euphoria").
- **Mixed requests:** some posts name films *and* music; the artists the poster named are excluded when scoring.
- **Audience skew:** Reddit users skew young, male and English-speaking; this partly matches A24's audience.

**Personal data:** usernames are not collected. Post text may contain personal remarks written publicly by the poster.

## 3. Collection process

**Posts.** `fetch_posts.py` reads posts from the [Arctic Shift](https://arctic-shift.photon-reddit.com) research archive, oldest first, 100 per request.
- Pace: one request every 2 s, with a descriptive User-Agent.
- No Reddit account and no Reddit API.
- Collected 2026-10-29.

**Comments.** `build_testset.py` fetches top-level comments for kept threads only, at one request every 6 s.

**Not used, and why:**
- Reddit's own API: requires auth.
- PullPush: refuses automated clients.
- Arctic Shift title search: times out.

## 4. Preprocessing and labeling

1. **Music request:** title matches `[music]`, music, song, album, band, artist, playlist, soundtrack or OST, or the flair says music.
2. **A24 match:** whole-word title match in title + text, minus known collisions; 41 ambiguous short titles are skipped.
3. **Artist extraction, with no LLM:** each comment is split into short fragments (list items, "Artist - Song", "Song by Artist", comma pieces, lead-ins like "check out" removed). A fragment counts as an artist only if Deezer's artist search returns an **exact normalized name match** with ≥ 500 fans.
   - No LLM is used, so the answer key can't share biases with the model under test.
4. **Votes:** each artist's votes = the summed scores of the comments recommending it.
5. **Kept:** threads with ≥ 3 recognized artists.
6. **Spot check of all 20 kept threads (2026-10-29), by hand:**

   | Outcome | Threads | Examples |
   |---|---|---|
   | ✅ Genuine film → music request with real answers | ~10–12 | Green Room soundtrack (Bad Brains, Black Flag, Minor Threat…); Under the Skin + Kid A (Aphex Twin, Autechre…); Hereditary scores (Tim Hecker, Julianna Barwick…); Euphoria-style music; Stop Making Sense |
   | ❌ Asks for **movies**, so extracted "artists" are film titles that also exist as Deezer artists | ~6 | "Soundtrack Driven Movies" → Drive, Bronson; "movies involving rituals like Midsommar" → Suspiria, Event Horizon; "Movies like Scott Pilgrim" → Big Fish, Her |
   | ⚠️ Wrong or doubtful film match | 2–3 | A Sturgill Simpson song request matched to *Civil War* |

   **Finding:** most genuine A24 threads got few or no answers (e.g. "the OST for the show Euphoria": 0 comments; "the OST for film Under the Skin": only the subreddit's automatic reminder). Real A24 film → music data on r/ifyoulikeblank is about a dozen threads, **too few for reliable numbers on its own**. Next steps are an open decision; see experiment-log §12.

## 5. Uses

- **Intended:**
  - offline evaluation of Afterimage: Hit@15, Recall@15, NDCG@15 against `answers`;
  - calibrating the LLM judge (dev only);
  - optionally, training a reranker (dev only; roadmap P8).
- **Leakage rule:** nothing built for the system (prompts, tools, fine-tuning) may use `test` threads.
- **Not intended:**
  - profiling Reddit users;
  - training models for redistribution;
  - any use that identifies posters.

## 6. Distribution

- **Not redistributed.** Raw posts stay local (`posts.jsonl` is git-ignored).
- Reddit content belongs to its authors and is subject to Reddit's terms.
- Only aggregate metrics and short quoted thread titles appear in project docs.

## 7. Maintenance

- **Rebuild:** `python3 evals/reddit/fetch_posts.py && python3 evals/reddit/build_testset.py`. The fetch is resumable; the split is deterministic (seed 24) for a given set of posts.
- **Freezing:** `a24_threads.json` is frozen once reported. Any rebuild that changes it gets a new label in eval results.
- **Contact:** the project owner.
