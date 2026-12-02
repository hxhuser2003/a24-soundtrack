"""Build the Reddit part of the film-vibe set: r/ifyoulikeblank threads that ask
for music matching a specific film's mood (not its soundtrack).

    python3 evals/vibe/reddit_vibe.py     # after evals/reddit/fetch_posts.py

The thread list was picked by hand from posts.jsonl (requests like "music that
feels like Do the Right Thing"). Answers are extracted the same way as the
r/ifyoulikeblank test set (evals/reddit/build_testset.py): top-level comments
from the Arctic Shift archive, exact-name Deezer artist matches, votes summed.
Composers of the named films' own scores are dropped afterwards (DROP), so the
set rewards the vibe, not the soundtrack. Writes evals/vibe/reddit_vibe_threads.json.
"""
import json, sys, time
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE.parent / "reddit"))
import build_testset as bt  # noqa: E402

# post id -> films the request names
THREADS = {
    "1p1yx97": ["Do the Right Thing"],
    "n2qdzq": ["The Shape of Water"],
    "nhxqns": ["Oldboy"],
    "v900jr": ["The Place Beyond the Pines"],
    "370p3p": ["Mad Max: Fury Road"],
    "i3f734": ["Zodiac"],
    "o8m2sm": ["American Psycho"],
    "plepwk": ["Nocturnal Animals", "Se7en"],
    "18h9i7s": ["Lost in Translation", "Enter the Void"],
    "1e94q7x": ["Dark City"],
    "1h6a17n": ["The Substance", "Challengers", "Euphoria"],
    "nl0al3": ["Spirited Away", "Howl's Moving Castle"],
    "nujupr": ["Greener Grass"],
    "92g6cq": ["Blade Runner 2049"],
    "1t72gzw": ["Blade Runner 2049"],
    "1e5caa0": ["Avatar"],
    "788xa4": ["Tampopo"],
    "809lul": ["Annihilation"],
    "f0wao7": ["Detectorists"],
    "g1wdw2": ["Unorthodox"],
    "1huj0up": ["Yellowjackets"],
    "pjjmxd": ["Notting Hill"],
}
# Score composers and soundtrack artists of the named films: answers that only echo the soundtrack.
DROP = {"Spike Lee", "Bill Lee", "Public Enemy", "Alexandre Desplat", "Jo Yeong-wook", "Mike Patton", "Junkie XL",
        "David Shire", "Abel Korzeniowski", "Howard Shore", "Thomas Newman", "Thomas Bangalter", "Trevor Jones",
        "Mica Levi", "Trent Reznor", "Atticus Ross", "Joe Hisaishi", "Hans Zimmer", "Benjamin Wallfisch",
        "Vangelis", "James Horner", "Geoff Barrow", "Ben Salisbury", "Craig Van Hees", "Craig Wedren",
        "Anna Waronker", "Raffertie", "Burns", "Mike Patton", "Daft Punk", "Air", "Kevin Shields", "The Jesus and Mary Chain"}
MIN_ARTISTS = 3


def main():
    posts = {}
    with (HERE.parent / "reddit" / "posts.jsonl").open() as f:
        for line in f:
            p = json.loads(line)
            if p["id"] in THREADS:
                posts[p["id"]] = p
    out = []
    for n, (pid, films) in enumerate(THREADS.items(), 1):
        p = posts.get(pid, {})
        votes, dropped = defaultdict(int), set()
        for c in bt.comments(pid):
            if c.get("score", 0) < 1:
                continue
            for frag in bt.fragments(c.get("body") or ""):
                name = bt.deezer_artist(frag)
                if not name:
                    continue
                if name in DROP:
                    dropped.add(name)
                    continue
                votes[name] += max(1, c["score"])
        time.sleep(bt.PAUSE)
        answers = [{"artist": a, "votes": v} for a, v in sorted(votes.items(), key=lambda x: -x[1])]
        print(f"[{n}/{len(THREADS)}] {pid} {films}: {len(answers)} artists, dropped {sorted(dropped)}", flush=True)
        bt.CACHE_PATH.write_text(json.dumps(bt.cache))
        if len(answers) >= MIN_ARTISTS:
            out.append({"post_id": pid, "films": films, "title": p.get("title", ""),
                        "text": (p.get("selftext") or "")[:1500], "created_utc": p.get("created_utc"),
                        "answers": answers, "dropped_soundtrack": sorted(dropped)})
    (HERE / "reddit_vibe_threads.json").write_text(json.dumps(out, indent=1, ensure_ascii=False))
    print(f"kept {len(out)} threads with >= {MIN_ARTISTS} artists")


if __name__ == "__main__":
    main()
