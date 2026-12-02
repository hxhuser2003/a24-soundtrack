"""Survey r/A24 for threads about what music A24 fans listen to.

    python3 evals/reddit/survey_a24.py      # after: fetch_posts.py A24

Sorts music-related posts into three kinds and prints counts and the most
discussed examples of each:
  A  fan taste:    what music do A24 fans / you listen to, favourite artists
  B  film -> vibe: songs that feel like a film, playlists for a film,
                   what music a character would listen to
  C  soundtrack:   score, needle drops, "what's the song in this scene"
Writes evals/reddit/a24_music_threads.json for the follow-up step.
"""
from __future__ import annotations

import json, re
from pathlib import Path

HERE = Path(__file__).parent

MUSIC = re.compile(r"\b(music|songs?|playlists?|albums?|artists?|bands?|musicians?|spotify|listen(ing)?|soundtracks?|score|ost|needle ?drops?|composer|vinyl)\b", re.I)
KINDS = [
    ("A", re.compile(
        r"(what|which) (music|artists?|bands?|albums?|songs?) (do|does|are) (you|a24 fans|people here|y'?all|everyone)|"
        r"(fans?|people|you guys|y'?all|everyone)\b.{0,30}\b(listen|music taste)|music taste|favou?rite (artists?|bands?|albums?|musicians?)|"
        r"spotify wrapped|what are you listening|a24 fans? (music|playlist)|musicians? (who|that) (are|love|like)", re.I)),
    ("B", re.compile(
        r"(songs?|music|albums?|artists?|playlists?) (that|which)? ?(feel|sound|remind)s? (like|of)|"
        r"playlists? (for|inspired by|based on)|inspired by .{0,40}(film|movie|a24)|"
        r"(would|does) .{0,30} listen to|if .{0,40} (was|were) (an? )?(song|album|band)|vibes? playlist|"
        r"(made|making) (a|an) .{0,20}playlist", re.I)),
    ("C", re.compile(r"\b(soundtracks?|score|ost|needle ?drops?|composer|song (in|from|at|during)|what('s| is) (the|this) song|music (in|from|of) (the|this))\b", re.I)),
]


def kind_of(text: str) -> str | None:
    for kind, pattern in KINDS:
        if pattern.search(text):
            return kind
    return None


def main():
    posts = [json.loads(l) for l in (HERE / "posts-a24.jsonl").open()]
    music = [p for p in posts if MUSIC.search(p["title"] + " " + (p.get("selftext") or "")[:500])]
    buckets: dict[str, list] = {"A": [], "B": [], "C": [], "other": []}
    for p in music:
        k = kind_of(p["title"] + " " + (p.get("selftext") or "")[:500]) or "other"
        buckets[k].append(p)
    print(f"r/A24 posts: {len(posts)}; mention music: {len(music)}")
    labels = {"A": "fan taste", "B": "film -> vibe", "C": "soundtrack", "other": "other music mentions"}
    for k in ["A", "B", "C", "other"]:
        ps = sorted(buckets[k], key=lambda p: -(p.get("num_comments") or 0))
        engaged = [p for p in ps if (p.get("num_comments") or 0) >= 10]
        print(f"\n== {k} {labels[k]}: {len(ps)} posts, {len(engaged)} with >= 10 comments, "
              f"{sum(p.get('num_comments') or 0 for p in ps)} comments total")
        for p in ps[:12]:
            print(f"   {p.get('num_comments') or 0:4} | {p['title'][:105]}")
    out = {k: [{"id": p["id"], "title": p["title"], "num_comments": p.get("num_comments"),
                "created_utc": p.get("created_utc")} for p in buckets[k]] for k in ["A", "B", "C"]}
    (HERE / "a24_music_threads.json").write_text(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
