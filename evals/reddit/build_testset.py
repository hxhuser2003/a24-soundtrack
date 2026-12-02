"""Turn r/ifyoulikeblank threads into a ground-truth set for A24 film -> music.

    python3 evals/reddit/build_testset.py --count-only   # coverage + samples, no fetching
    python3 evals/reddit/build_testset.py                # full build (after fetch_posts.py)

1. Keep threads whose title or text names an A24 film (whole-word match, with
   known collisions such as "Pearl Jam" removed) and that ask for music.
2. Fetch each thread's top-level comments from the Arctic Shift archive.
3. Extract recommended artists without an LLM: every short fragment of a
   comment is checked against Deezer's artist search and kept only on an exact
   name match, so the answer key can't be biased by the model under test.
4. Split threads into dev / test (see docs/evaluation.md §3.3) and write
   evals/reddit/a24_threads.json.
"""
import json, random, re, sys, time, unicodedata, urllib.parse, urllib.request
from collections import defaultdict
from pathlib import Path

# Identify ourselves; the archive rejects the default Python user agent.
USER_AGENT = "afterimage-research/0.1 (student project; one request every few seconds)"

HERE = Path(__file__).parent
ARCTIC = "https://arctic-shift.photon-reddit.com/api/comments/search"
DEEZER = "https://api.deezer.com/search/artist"
PAUSE = 6
MUSIC = re.compile(r"\[\s*music\s*\]|\bmusic\b|\bsongs?\b|\balbums?\b|\bbands?\b|\bartists?\b|\bplaylist|\bsoundtrack|\bost\b", re.I)
# Phrases that contain a film title but mean something else.
COLLISIONS = {
    "pearl": r"pearl jam|black pearl|pearl harbor",
    "the-witch": r"the witcher|witch house",
    "moonlight": r"moonlight sonata|moonlight shadow",
    "midsommar": r"$^",
    "euphoria": r"euphoria morning|gender euphoria",
    "heretic": r"$^",
    "waves": r"$^",
}
CACHE_PATH = HERE / "deezer_artist_cache.json"


def norm(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    s = s.replace("&", " and ").replace("+", " and ")
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    return re.sub(r"^the ", "", s)


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=60) as r:
        return json.load(r)


def catalog():
    src = (HERE.parent.parent / "lib" / "a24-catalog.ts").read_text()
    films = {i: t for i, t, _ in re.findall(r'id: "([^"]+)", title: "([^"]+)", year: (\d+)', src)}
    films["euphoria"] = "Euphoria"
    return films


# A post must talk about film or TV for a title match to count: many A24
# titles are also song names or plain words ("Waves", "Moonlight", "Good Time").
FILM_CONTEXT = re.compile(
    r"\b(movies?|films?|cinema|a24|directors?|watched|tv|shows?|series|episode|scene|cinematography)\b|\((19|20)\d\d\)",
    re.I,
)


# Titles that are also everyday words or song names need the film context right
# next to them ("the movie Waves", "Waves (2019)"), not just somewhere in the post.
COMMON_WORDS = {"waves", "moonlight", "pearl", "y2k", "good-time", "white-noise", "civil-war", "the-witch",
                "sing-sing", "past-lives", "heretic", "euphoria", "the-farewell", "the-whale", "zola", "minari",
                "lady-bird", "uncut-gems", "the-lighthouse", "first-cow", "green-room", "enemy", "midsommar"}
NEAR = 60


def mentions(film_id, title, text):
    """True when `text` names this A24 title as a film (see datasheet §4)."""
    if not FILM_CONTEXT.search(text):
        return False
    # Case-sensitive: "Good Time" the film, not "a good time".
    variants = [title]
    if film_id == "the-witch":
        variants = ["The Witch", "The VVitch"]
    for v in variants:
        for m in re.finditer(r"\b" + re.escape(v) + r"\b", text):
            before = text[max(0, m.start() - 12):m.start()].lower()
            after = text[m.end():m.end() + 12].lower()
            # Song credits: "Moonlight by Ariana Grande", "Waves - Kanye", "by X - Pearl".
            if re.match(r"\s*(by\b|-|–|—)", after) or re.search(r"(\bby|-|–|—)\s*[\"']?$", before):
                continue
            if film_id in COMMON_WORDS and not FILM_CONTEXT.search(text[max(0, m.start() - NEAR):m.end() + NEAR]):
                continue
            window = text[max(0, m.start() - 40):m.end() + 40].lower()
            collision = COLLISIONS.get(film_id)
            if collision and re.search(collision, window):
                continue
            return True
    return False


def comments(post_id):
    q = urllib.parse.urlencode({"link_id": post_id, "limit": 100, "fields": "id,body,score,parent_id"})
    for attempt in range(3):
        try:
            d = get(f"{ARCTIC}?{q}")
            if d.get("error"):
                raise TimeoutError(d["error"])
            return [c for c in d["data"] or [] if str(c.get("parent_id", "")).startswith("t3_")]
        except Exception:
            time.sleep(15 * (attempt + 1))
    return []


cache = json.loads(CACHE_PATH.read_text()) if CACHE_PATH.exists() else {}


def deezer_artist(fragment):
    """Exact-name artist lookup; returns the canonical name or None."""
    key = norm(fragment)
    if not key or len(key) < 2:
        return None
    if key in cache:
        return cache[key]
    time.sleep(0.15)  # Deezer allows 50 requests / 5 s
    try:
        hits = get(f"{DEEZER}?{urllib.parse.urlencode({'q': fragment, 'limit': 5})}").get("data", [])
    except Exception:
        return None
    match = next((h for h in hits if norm(h["name"]) == key and h.get("nb_fan", 0) >= 500), None)
    cache[key] = match["name"] if match else None
    return cache[key]


STOP = {"i", "you", "the", "and", "a", "it", "this", "that", "try", "check out", "also", "yes", "lol",
        "music", "song", "songs", "album", "albums", "band", "movie", "film", "edit", "thanks", "same"}


LEAD_IN = re.compile(
    r"^(?:(?:definitely|maybe|also|honestly|seconding|second|try|check out|listen to|i'?d (?:recommend|suggest|say)|"
    r"you (?:might|may|would|will|should) (?:like|enjoy|love|try)|have you (?:heard|tried)|look into|give)\s+)+",
    re.I,
)


def fragments(body):
    """Short spans that could be an artist name: list items, 'Artist - Song' heads, comma pieces."""
    out = set()
    for line in re.split(r"[\n;]", body):
        line = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", line)  # markdown links
        line = re.sub(r"https?://\S+", " ", line)
        line = re.sub(r"^[\s*\-•\d.)]+", "", line).strip()
        line = LEAD_IN.sub("", line).strip()
        if not line:
            continue
        head = re.split(r"\s+[-–—:]\s+|\s+by\s+", line, maxsplit=1)
        candidates = [line, head[0]] + re.split(r",|/|\band\b(?=\s+[A-Z])", line)
        if len(head) > 1:
            candidates.append(re.split(r"[,(]", head[1])[0])  # "Song by Artist"
        for c in candidates:
            c = c.strip(" .!?\"'()*_~")
            words = c.split()
            if 1 <= len(words) <= 5 and c.lower() not in STOP and not c.islower() or c.isupper():
                out.add(c)
    return out


AMBIGUOUS = {"x", "men", "pi", "room", "amy", "tony", "skin", "val", "slice", "share", "close", "opus",
             "lamb", "enemy", "instinct", "equals", "remember", "tusk", "outlaws", "climax", "eternity",
             "friendship", "tuesday", "queer", "warfare", "the moment", "the drama", "the invite",
             "onslaught", "primetime", "mojave", "the lovers", "the exception", "the monster", "the captive",
             "the sixth", "the humans", "the whale", "babygirl", "sharper", "showing up", "undertone"}
SCREEN = re.compile(r"\b(movies?|films?|cinema|a24|director)\b", re.I)


def main():
    dry_run = "--count-only" in sys.argv  # match and report coverage, fetch nothing
    films = {i: t for i, t in catalog().items() if t.lower() not in AMBIGUOUS}
    threads, general, samples = {}, [], {}
    with (HERE / "posts.jsonl").open() as f:
        for line in f:
            p = json.loads(line)
            if not MUSIC.search(p["title"]) and "music" not in (p.get("link_flair_text") or "").lower():
                continue
            text = f"{p['title']}\n{p.get('selftext') or ''}"
            hit = [fid for fid, title in films.items() if title.lower() in text.lower() and mentions(fid, title, text)]
            if hit and dry_run:
                samples.setdefault(hit[0], []).append(p["title"])
            base = {"post_id": p["id"], "title": p["title"], "text": (p.get("selftext") or "")[:1500],
                    "created_utc": p.get("created_utc"), "num_comments": p.get("num_comments", 0)}
            if hit:
                threads[p["id"]] = {**base, "a24_films": hit}
            elif SCREEN.search(text):
                general.append(base)  # film -> music request without A24: the general dev pool
    print(f"{len(threads)} music-request threads name an A24 film; {len(general)} other film -> music threads")
    (HERE / "general_dev_threads.json").write_text(json.dumps(general))
    # Coverage: how many A24 titles real people bring up when asking for music.
    per_film = defaultdict(int)
    for t in threads.values():
        for fid in t["a24_films"]:
            per_film[fid] += 1
    (HERE / "a24_coverage.json").write_text(json.dumps(
        {"titles_total": len(catalog()), "titles_searchable": len(films), "titles_mentioned": len(per_film),
         "threads_per_title": dict(sorted(per_film.items(), key=lambda x: -x[1]))}, indent=1))
    print(f"{len(per_film)} of {len(films)} searchable A24 titles appear in music requests")
    if dry_run:
        rng = random.Random(1)
        for fid, n in sorted(per_film.items(), key=lambda x: -x[1])[:15]:
            print(f"\n== {fid}: {n}")
            for t in rng.sample(samples[fid], min(4, len(samples[fid]))):
                print("   ", t[:110])
        return

    out = []
    for n, t in enumerate(sorted(threads.values(), key=lambda t: t["post_id"]), 1):
        votes = defaultdict(int)
        for c in comments(t["post_id"]):
            if c.get("score", 0) < 1:
                continue
            for frag in fragments(c.get("body") or ""):
                name = deezer_artist(frag)
                if name:
                    votes[name] += max(1, c["score"])
        time.sleep(PAUSE)
        t["answers"] = [{"artist": a, "votes": v} for a, v in sorted(votes.items(), key=lambda x: -x[1])]
        print(f"[{n}/{len(threads)}] {t['title'][:70]}: {len(t['answers'])} artists", flush=True)
        CACHE_PATH.write_text(json.dumps(cache))
        if len(t["answers"]) >= 3:
            out.append(t)

    # Split (docs/evaluation.md §3.3): by thread if there are enough, otherwise by film.
    random.Random(24).shuffle(out)
    if len(out) >= 60:
        for i, t in enumerate(out):
            t["split"] = "test" if i % 2 else "dev"
        how = "by thread"
    else:
        film_ids = sorted({f for t in out for f in t["a24_films"]})
        random.Random(24).shuffle(film_ids)
        test_films = set(film_ids[: len(film_ids) // 2])
        for t in out:
            t["split"] = "test" if test_films & set(t["a24_films"]) else "dev"
        how = "by film"
    (HERE / "a24_threads.json").write_text(json.dumps({"split": how, "threads": out}, indent=1))
    print(f"\n{len(out)} threads with >= 3 recognised artists, split {how}: "
          f"{sum(t['split'] == 'dev' for t in out)} dev / {sum(t['split'] == 'test' for t in out)} test")


if __name__ == "__main__":
    main()
