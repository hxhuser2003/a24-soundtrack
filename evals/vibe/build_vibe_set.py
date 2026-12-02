"""Merge the three film-vibe sources into one answer key: evals/vibe/vibe_set.json.

    python3 evals/vibe/build_vibe_set.py   # after youtube_vibe.py and reddit_vibe.py

Sources (see DATASHEET.md):
  spotify  a24_vibe_playlists.json     fan playlists linked from r/A24
  youtube  youtube_vibe_playlists.json fan "<film> playlist" compilation videos
  reddit   reddit_vibe_threads.json    r/ifyoulikeblank "music that feels like <film>"
  web      web_vibe_posts.json         blog / college-radio posts, entered by hand
Hand review (one pass, 2026-10-29) is written down here, not applied by editing
the source files, so it can be re-run and audited:
  - SOUNDTRACK: artists who scored or are needle drops in the named film; they
    measure soundtrack recall, which this set is meant to exclude.
  - NOT_ARTIST: exact-name Deezer matches that are ordinary words in the comment
    ("Hey", "Sing"), not recommendations.
  - DROP_ITEMS: whole items that turned out to be soundtrack lists.
Films outside the A24 catalog carry a title and year so the eval can build them.
"""
import json, random
from pathlib import Path

HERE = Path(__file__).parent
SOUNDTRACK = {
    "euphoria": {"Labrinth"},
    "ex-machina": {"Ben Salisbury", "Geoff Barrow"},
    "the-witch": {"Mark Korven"},
    "pearl": {"Tyler Bates"},
    "x": {"Tyler Bates"},
    "the-lighthouse": {"Mark Korven"},
    "moonlight": {"Nicholas Britell", "Boris Gardiner", "Jidenna", "Goodie Mob", "Barbara Lewis", "Aretha Franklin"},
    "c-mon-c-mon": {"Aaron Dessner", "Bryce Dessner"},
    "mid90s": {"Trent Reznor", "Atticus Ross"},
    "uncut-gems": {"Daniel Lopatin", "Oneohtrix Point Never", "The Weeknd", "Billy Joel"},
}
NOT_ARTIST = {"Hey", "Rebellion", "Maps", "Chocolate", "Young Blood", "Say Something", "Sing", "Well", "Ghost",
              "Seether", "Alternative Radio", "Rise and Fall of a Decade", "Free Cake For Every Creature"}
# Every track is a needle drop from the film itself (Frank Ocean, H.E.R., Dinah Washington...).
DROP_ITEMS = {"youtube:you're in Waves II Waves (2019) Movie Playlist"}
# Non-catalog films named by Reddit threads: title -> (id, year, kind)
EXTERNAL = {
    "The Shape of Water": ("ext-the-shape-of-water", 2017, "film"),
    "Oldboy": ("ext-oldboy", 2003, "film"),
    "The Place Beyond the Pines": ("ext-the-place-beyond-the-pines", 2012, "film"),
    "Dark City": ("ext-dark-city", 1998, "film"),
    "Blade Runner 2049": ("ext-blade-runner-2049", 2017, "film"),
    "Yellowjackets": ("ext-yellowjackets", 2021, "series"),
    "Notting Hill": ("ext-notting-hill", 1999, "film"),
}
MIN_ARTISTS = 4


def clean(artists, film_ids):
    banned = set(NOT_ARTIST).union(*(SOUNDTRACK.get(f, set()) for f in film_ids))
    out = []
    for a in artists:
        if a not in banned and a not in out:
            out.append(a)
    return out


def main():
    items, dropped = [], []
    spotify = json.loads((HERE / "a24_vibe_playlists.json").read_text())["playlists"]
    for p in spotify:
        artists = [a.strip() for t in p["tracks"] for a in t["artist"].split(",")]
        items.append({"source": "spotify", "name": p["name"], "url": p["url"], "film_ids": p["film_ids"],
                      "artists": clean(artists, p["film_ids"])})
    for p in json.loads((HERE / "youtube_vibe_playlists.json").read_text())["playlists"]:
        if f"youtube:{p['name']}" in DROP_ITEMS:
            dropped.append(p["name"])
            continue
        items.append({"source": "youtube", "name": p["name"], "url": p["url"], "film_ids": [p["film_id"]],
                      "views": p["views"], "artists": clean([t["artist"] for t in p["tracks"]], [p["film_id"]])})
    external = {}
    for t in json.loads((HERE / "reddit_vibe_threads.json").read_text()):
        ids = []
        for title in t["films"]:
            fid, year, kind = EXTERNAL[title]
            external[fid] = {"id": fid, "title": title, "year": year, "kind": kind}
            ids.append(fid)
        items.append({"source": "reddit", "name": t["title"], "url": f"https://www.reddit.com/comments/{t['post_id']}",
                      "film_ids": ids, "request": f"{t['title']}\n{t['text']}".strip()[:800],
                      "artists": clean([a["artist"] for a in t["answers"]], ids)})
    for p in json.loads((HERE / "web_vibe_posts.json").read_text())["posts"]:
        items.append({"source": "web", "name": p["name"], "url": p["url"], "film_ids": p["film_ids"],
                      "artists": clean(p["artists"], p["film_ids"])})
    kept = [i for i in items if len(i["artists"]) >= MIN_ARTISTS]
    dropped += [i["name"] for i in items if len(i["artists"]) < MIN_ARTISTS]
    for n, i in enumerate(kept, 1):
        i["id"] = f"v{n:02d}-{i['source']}-{'+'.join(i['film_ids'])}"
    # Dev/test split, fixed before any experiment: within each source, shuffle
    # with a fixed seed and alternate, so both halves mix all four sources.
    # Experiments are judged on dev; the final number (roadmap P7) on test, once.
    for source in sorted({i["source"] for i in kept}):
        group = [i for i in kept if i["source"] == source]
        random.Random(24).shuffle(group)
        for k, i in enumerate(group):
            i["split"] = "dev" if k % 2 == 0 else "test"
    out = {"about": "Film-vibe answer key: artists fans associate with a film's mood and themes, not its soundtrack. "
                    "Built by evals/vibe/build_vibe_set.py; see DATASHEET.md.",
           "external_films": list(external.values()), "items": kept, "dropped": dropped}
    (HERE / "vibe_set.json").write_text(json.dumps(out, indent=1, ensure_ascii=False))
    by = {}
    for i in kept:
        by[i["source"]] = by.get(i["source"], 0) + 1
    print(f"{len(kept)} items {by}; {sum(len(i['artists']) for i in kept)} artist labels; dropped {len(dropped)}")
    for i in kept:
        print(f"  {i['split']:4} {i['id']:45} {len(i['artists']):3}  {', '.join(i['artists'][:8])}")


if __name__ == "__main__":
    main()
