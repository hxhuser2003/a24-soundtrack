"""Read every r/ifyoulikeblank post since 2013 from the Arctic Shift research
archive, oldest first, 100 per request. Time-ordered paging is the archive's
fast path (title search is slow and times out), and one pass gives both the
A24 test threads and the general dev threads; film matching happens locally.

    python3 evals/reddit/fetch_posts.py         # r/ifyoulikeblank -> posts.jsonl (resumable)
    python3 evals/reddit/fetch_posts.py A24     # r/A24 -> posts-a24.jsonl

~2,500 requests at one every 2 s: roughly 1.5-2 hours, ~90 MB.
"""
import json, sys, time, urllib.parse, urllib.request
from pathlib import Path

# Identify ourselves; the archive rejects the default Python user agent.
USER_AGENT = "afterimage-research/0.1 (student project; one request every few seconds)"

HERE = Path(__file__).parent
# Optional first argument: another subreddit (default r/ifyoulikeblank).
SUBREDDIT = sys.argv[1] if len(sys.argv) > 1 else "ifyoulikeblank"
OUT = HERE / ("posts.jsonl" if SUBREDDIT == "ifyoulikeblank" else f"posts-{SUBREDDIT.lower()}.jsonl")
API = "https://arctic-shift.photon-reddit.com/api/posts/search"
FIELDS = "id,title,selftext,num_comments,score,created_utc,link_flair_text"
START = 1356998400  # 2013-01-01, A24's first release
PAUSE = 2


def last_seen():
    if not OUT.exists():
        return START
    last = START
    with OUT.open() as f:
        for line in f:
            last = max(last, json.loads(line)["created_utc"])
    return last


def page(after):
    q = urllib.parse.urlencode({"subreddit": SUBREDDIT, "after": after, "limit": 100,
                                "sort": "asc", "fields": FIELDS})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(f"{API}?{q}", headers={"User-Agent": USER_AGENT}), timeout=60) as r:
                d = json.load(r)
            if d.get("error"):
                raise TimeoutError(d["error"])
            return d["data"] or []
        except Exception as e:
            wait = 20 * (attempt + 1)
            print(f"  retry in {wait}s ({e})", flush=True)
            time.sleep(wait)
    raise SystemExit("archive kept failing; rerun later to resume")


def main():
    after = last_seen()
    total = sum(1 for _ in OUT.open()) if OUT.exists() else 0
    with OUT.open("a") as f:
        while True:
            posts = page(after)
            if not posts:
                break
            for p in posts:
                f.write(json.dumps(p) + "\n")
            total += len(posts)
            after = max(p["created_utc"] for p in posts)
            if total % 5000 < 100:
                day = time.strftime("%Y-%m-%d", time.gmtime(after))
                print(f"{total} posts, up to {day}", flush=True)
            time.sleep(PAUSE)
    print(f"done: {total} posts")


if __name__ == "__main__":
    main()
