# Datasheet: "film vibe" answer key

Format follows Gebru et al., *Datasheets for Datasets*. Status: 21 items (5 Spotify playlists, 7 YouTube playlist videos, 7 Reddit threads, 2 web posts), 253 artist labels, merged into `vibe_set.json` (last rebuilt 2026-10-30).

## Motivation

The project recommends music that fits a film's **vibe** (themes and look), not its soundtrack ([ADR-0006](../../docs/adr/0006-theme-and-look-over-soundtrack.md)). Reddit "if I like X" threads mostly measure soundtrack similarity ([experiment-log §13](../../docs/experiment-log.md)). Fan-made playlists titled after a film ("songs that make you feel like you're in the movie") are the closest public record of what fans feel matches a film.

## Composition

`a24_vibe_playlists.json`: one entry per playlist.

| Field | Meaning |
|---|---|
| `film_ids` | Catalog ids the playlist is about |
| `name`, `url` | The playlist |
| `reddit_post` | The r/A24 post that shared it |
| `total` | Track count shown on Spotify |
| `tracks` | `{artist, title}` as read from the page |
| `partial` | `true` when only part of the playlist could be read |

| Playlist | Film | Tracks read / total | Artists |
|---|---|---|---|
| The Lighthouse | the-lighthouse | 21 / 21 | 13 |
| Black Boys Look Blue in MOONLIGHT | moonlight | 29 / 47 | 23 |
| cherry glazed (posted as "Pearl/X") | pearl + x | 29 / 104 | 24 |
| C'mon C'mon | c-mon-c-mon | 29 / 75 | 17 |
| mid90s | mid90s | 29 / 51 | 33 |

`youtube_vibe_playlists.json`: one entry per YouTube compilation video, with `film_id`, `channel`, `views`, `published` and Deezer-verified `tracks`.

`reddit_vibe_threads.json`: r/ifyoulikeblank threads asking for music that matches a film's mood, with the request text and extracted `answers` (artist, summed comment votes).

`vibe_set.json` (**the file the eval reads**): all three merged after hand review. Each item has `id`, `source`, `film_ids`, `artists` (the answer key), and for Reddit the poster's `request`. `external_films` gives title, year and kind for the non-A24 titles that Reddit threads name (ids start with `ext-`).

| Source | Items | Films | Artist labels |
|---|---|---|---|
| Spotify | 5 | The Lighthouse, Moonlight, Pearl+X, C'mon C'mon, Mid90s | 110 |
| YouTube | 7 | Pearl (2), X, Hereditary, The Witch, Euphoria, Ex Machina | 61 |
| Reddit | 7 | The Shape of Water, Oldboy, The Place Beyond the Pines, Dark City, Blade Runner 2049, Yellowjackets, Notting Hill | 72 |
| Web | 2 | Uncut Gems, The Lighthouse | 12 |

The Reddit items are not A24 titles. They test the same skill (film mood to music) and fit the "develop on all films, test on A24" split of [ADR-0011](../../docs/adr/0011-develop-on-all-films-test-on-a24.md).

## Collection

**Spotify.** The 5 playlists are linked from r/A24 posts. They were read on 2026-10-29 from the public Spotify web page, logged out, in a browser, one page each.
- Logged-out pages show only about the first 29 tracks, so long playlists are partial.
- The Spotify API can't read other users' playlists since February 2026.

**Excluded:**
- Official soundtrack lists (Waves, X, Parthenope)
- A 3-track trailer-song list (Pearl)
- Fans' own original songs
- A Waves playlist that no longer loads

**YouTube.** Fan vibe playlists on YouTube are mostly single compilation videos with a timestamped tracklist in the description ("I THOUGHT YOU LIKED ME || a pearl playlist"). YouTube playlist search returned only generic personal playlists, so `youtube_vibe.py`:
- searches videos with "<film> playlist" and "songs that feel like <film> a24" (200 quota units per title);
- keeps titles that name the film and a playlist word;
- drops official, trailer, scene and soundtrack uploads and known look-alikes (Pearl Jam, Steven Universe's Pearl);
- parses timestamp lines ("0:00 Song - Artist", either order);
- keeps a track only when Deezer finds it with one side of the line as the exact artist name;
- keeps videos with at least 5 verified tracks.

28 A24 titles searched: 8 videos kept for 7 titles. Most titles (Midsommar, Aftersun, Past Lives, Lady Bird, The Lighthouse...) have no fan tracklist videos; YouTube results for them are trailers, clips and same-name songs.

**Reddit.** 22 threads picked by hand from the r/ifyoulikeblank archive (`evals/reddit/posts.jsonl`) whose request is "music that feels like <film>". `reddit_vibe.py` fetches top-level comments from Arctic Shift and extracts artists by exact Deezer match, the same way as the r/ifyoulikeblank test set. 15 threads had fewer than 3 artists (most got 1 to 5 comments) and were dropped.

**Web.** `web_vibe_posts.json` is entered by hand. A web search for posts where a fan describes an A24 film's mood and names music from outside the film turned up about 20 candidates across 20 titles. Each was read in full:
- **Kept (2):** a WVAU alternative soundtrack for Uncut Gems, and a WIUX dark-rap playlist for The Lighthouse.
- **Rejected:** artists not actually tied to the film; witch-themed songs with the film only mentioned; comparisons of the score to other composers; songs inside the film; posts with one or two artists.

The reasons are recorded in the file. The two Lighthouse items disagree: the Spotify list is slowcore and dream pop, while the WIUX list is dark rap. That is a real property of vibe, since one film can map to more than one sound.

**Hand review** (in `build_vibe_set.py`, so it can be re-run and audited):
- Removed the named film's own composers and needle-drop artists (Nicholas Britell and Boris Gardiner on Moonlight, Labrinth on Euphoria, Ben Salisbury on Ex Machina, and others).
- Removed exact-name matches that are ordinary words in a comment ("Hey", "Sing", "Maps", "Well").
- Dropped one YouTube video ("Waves (2019) Movie Playlist") whose tracks are all from the film itself.
- Kept items with at least 4 artists.

## Known limits

- **Small:** 21 items, one curator per playlist, so one person's taste per film. Good for spotting direction, not for fine-grained comparisons: a 3-point Hit@15 change is about one item.
- **Uneven:** two Reddit items (Yellowjackets 34 artists, Notting Hill 13) hold a third of the Reddit labels.
- **Extraction misses:** inline mentions ("Gil Scott Heron? Too old?") aren't caught by the fragment rules, so some Reddit threads look emptier than they are.
- **Mixed content:** some playlists mix vibe songs with era needle drops (Mid90s keeps Wu-Tang Clan and Pixies, which fit the period rather than the film's score).
- **Partial reads:** may bias toward a playlist's opening tracks.

## Uses

- Evaluation only (`scripts/eval.mts --set vibe`): input = the film(s), plus the poster's words for Reddit items; answer key = `artists`.
- Not redistributed: track lists stay local, and only aggregate metrics are reported.

## Frozen development/test split

Before experiments, the builder shuffles each source group with seed 24 and alternates dev/test labels. The result has 12 dev and 9 test items. Experiments and all judge-calibration artists, including decoys, come only from dev. Final test evaluation occurs after configuration freeze ([ADR-0018](../../docs/adr/0018-vibe-benchmark-and-test-isolation.md)). This item-level split can share film identities across subsets; it does not establish unseen-film generalization. Labels were not rebuilt during this handoff.
