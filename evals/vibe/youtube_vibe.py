"""Collect fan-made "film vibe" playlists from YouTube for A24 titles.

    python3 evals/vibe/youtube_vibe.py                 # default title list
    python3 evals/vibe/youtube_vibe.py pearl the-witch # specific catalog ids
    python3 evals/vibe/youtube_vibe.py --redo pearl    # drop and refetch a title

Needs YOUTUBE_API_KEY in .env.local (YouTube Data API v3; free quota is
10,000 units/day: a search costs 100, a videos.list call 1).

Fan "vibe playlists" on YouTube are mostly single compilation videos
("I THOUGHT YOU LIKED ME || a pearl playlist") with a timestamped tracklist in
the description, not YouTube playlists. So for each title we search videos
named after the film plus "playlist", drop official soundtrack/score uploads
and known look-alikes (Pearl Jam, Steven Universe's Pearl), read the
descriptions, parse timestamp lines ("0:00 Song - Artist" or "Artist - Song"),
and keep a track only when Deezer finds it with one side of the line as the
exact artist name. Writes evals/vibe/youtube_vibe_playlists.json.
Spotify can't be used for this: since Feb 2026 its API only reads playlists
the caller owns (docs/experiment-log.md §13.1).
"""
import json, re, sys, time, unicodedata, urllib.parse, urllib.request
from pathlib import Path

HERE = Path(__file__).parent
ROOT = HERE.parent.parent
OUT = HERE / "youtube_vibe_playlists.json"
CACHE = HERE / "deezer_track_cache.json"
API = "https://www.googleapis.com/youtube/v3"
MIN_TRACKS = 5

DEFAULT_TITLES = ["pearl", "x", "midsommar", "hereditary", "the-witch", "the-lighthouse", "moonlight", "euphoria",
                  "tv-glow", "lady-bird", "aftersun", "past-lives", "mid90s", "waves", "the-green-knight",
                  "eeaao", "uncut-gems", "good-time", "ex-machina", "priscilla", "talk-to-me", "bodies-bodies-bodies",
                  "eighth-grade", "the-florida-project", "spring-breakers", "maxxxine", "love-lies-bleeding", "saint-maud"]
# Search phrase and the words a result title must contain, when the bare title is too ambiguous.
ALIASES = {"x": ("X 2022 Maxine playlist", ["maxine", "x 2022", "ti west"]),
           "pearl": ("Pearl 2022 playlist", ["pearl"]),
           "waves": ("Waves 2019 movie playlist", ["waves"]),
           "euphoria": ("Euphoria playlist", ["euphoria"])}
NOISE = re.compile(r"steven universe|pearl jam|pearl davis|black pearl|pirates of the caribbean|kinnie|\bsu\b", re.I)
OFFICIAL = re.compile(r"\b(official|trailer|original (motion picture )?(soundtrack|score)|full (ost|soundtrack|score)|ost|score|soundtrack|scene|clip|review|explained|reaction)\b", re.I)
PLAYLIST = re.compile(r"\b(playlist|vibes?|songs? (for|that)|music for|core)\b", re.I)
TIME = re.compile(r"\(?\b\d{1,2}:\d{2}(?::\d{2})?\b\)?")


def env_key() -> str:
    for line in (ROOT / ".env.local").read_text().splitlines():
        if line.startswith("YOUTUBE_API_KEY="):
            return line.split("=", 1)[1].strip()
    raise SystemExit("Add YOUTUBE_API_KEY=... to .env.local first.")


def titles_by_id() -> dict:
    src = (ROOT / "lib" / "a24-catalog.ts").read_text()
    films = {i: t for i, t, _ in re.findall(r'id: "([^"]+)", title: "([^"]+)", year: (\d+)', src)}
    films.update({"euphoria": "Euphoria", "tv-glow": "I Saw the TV Glow", "eeaao": "Everything Everywhere All at Once"})
    return films


def yt(path: str, key: str, **params) -> dict:
    url = f"{API}/{path}?{urllib.parse.urlencode({**params, 'key': key})}"
    with urllib.request.urlopen(url, timeout=30) as r:
        return json.load(r)


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"^the ", "", re.sub(r"[^a-z0-9]+", " ", s.replace("&", " and ")).strip())


cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}


def deezer_track(a: str, b: str):
    """Find the track for a tracklist line split into two sides; either side may be the artist."""
    ck = f"{norm(a)}|{norm(b)}"
    if ck in cache:
        return cache[ck]
    time.sleep(0.12)
    try:
        q = urllib.parse.urlencode({"q": f"{a} {b}", "limit": 10})
        hits = json.load(urllib.request.urlopen(f"https://api.deezer.com/search?{q}", timeout=15)).get("data", [])
    except Exception:
        return None
    found = None
    for side, other in ((a, b), (b, a)):
        main = norm(re.split(r"\s*(?:,|&|\bfeat\.?|\bft\.?|\bx\b)\s*", side, flags=re.I)[0])
        song = norm(other)
        for h in hits:
            hit_title = norm(h["title"])
            if norm(h["artist"]["name"]) == main and song and (song[:12] in hit_title or hit_title[:12] in song):
                found = {"artist": h["artist"]["name"], "title": h["title"], "deezer_id": h["id"]}
                break
        if found:
            break
    cache[ck] = found
    return found


def parse_tracklist(desc: str) -> list:
    tracks = []
    for line in desc.splitlines():
        if not TIME.search(line):
            continue
        text = TIME.sub(" ", line)
        text = re.sub(r"^[\s\-–—:|.)\]]+|[\s\-–—:|]+$", "", text)
        text = re.sub(r"[\(\[][^)\]]*(slowed|sped up|reverb|remix|lyrics?|audio|version)[^)\]]*[\)\]]", "", text, flags=re.I)
        text = re.sub(r"\s*-\s*(slowed|sped up|reverb)\b.*$", "", text, flags=re.I)
        parts = re.split(r"\s+(?:[-–—|•]|by)\s+|\s+[-–—]\s*|\s*[-–—]\s+", text.strip(), maxsplit=1)
        if len(parts) != 2 or not all(p.strip() for p in parts):
            m = re.match(r"(.+?)\s*\(([^)]+)\)\s*$", text.strip())  # "song (artist)"
            if not m:
                continue
            parts = [m.group(1), m.group(2)]
        hit = deezer_track(parts[0].strip(" \"'“”"), parts[1].strip(" \"'“”"))
        if hit and all(t["deezer_id"] != hit["deezer_id"] for t in tracks):
            tracks.append(hit)
    return tracks


def collect(fid: str, title: str, key: str) -> list:
    query, must = ALIASES.get(fid, (f"{title} playlist", [title.lower()]))
    seen, kept = set(), []
    for q in (query, f"songs that feel like {title} a24"):
        found = yt("search", key, part="snippet", type="video", maxResults=25, q=q)
        ids = [it["id"]["videoId"] for it in found.get("items", []) if it["id"]["videoId"] not in seen]
        seen.update(ids)
        if not ids:
            continue
        for v in yt("videos", key, part="snippet,statistics", id=",".join(ids)).get("items", []):
            name, desc = v["snippet"]["title"], v["snippet"]["description"]
            low = name.lower()
            if not any(re.search(rf"(?<![a-z0-9]){re.escape(m)}(?![a-z0-9])", low) for m in must):
                continue
            if not PLAYLIST.search(name) or OFFICIAL.search(name) or NOISE.search(name + " " + desc[:1500]):
                continue
            tracks = parse_tracklist(desc)
            if len(tracks) >= MIN_TRACKS:
                kept.append({"film_id": fid, "name": name, "url": f"https://www.youtube.com/watch?v={v['id']}",
                             "channel": v["snippet"]["channelTitle"], "views": int(v["statistics"].get("viewCount", 0)),
                             "published": v["snippet"]["publishedAt"][:10],
                             "tracks": [{"artist": t["artist"], "title": t["title"]} for t in tracks]})
    return kept


def main():
    key = env_key()
    films = titles_by_id()
    args = sys.argv[1:]
    redo = "--redo" in args
    ids = [a for a in args if a != "--redo"] or DEFAULT_TITLES
    results = json.loads(OUT.read_text()) if OUT.exists() else {"playlists": [], "searched": []}
    if redo:
        results["playlists"] = [p for p in results["playlists"] if p["film_id"] not in ids]
        results["searched"] = [i for i in results.get("searched", []) if i not in ids]
    for fid in ids:
        if fid in results.setdefault("searched", []) or fid not in films:
            continue
        kept = collect(fid, films[fid], key)
        results["playlists"] += kept
        results["searched"].append(fid)
        print(f"{films[fid]}: {len(kept)} playlists, {sum(len(p['tracks']) for p in kept)} tracks", flush=True)
        OUT.write_text(json.dumps(results, indent=1, ensure_ascii=False))
        CACHE.write_text(json.dumps(cache))


if __name__ == "__main__":
    main()
