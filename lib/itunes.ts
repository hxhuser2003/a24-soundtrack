// Verifies model-suggested songs against the iTunes Search API (free, no key).
// Anything not found in the catalog is treated as a hallucination and dropped.

export type VerifiedTrack = {
  title: string;
  artist: string;
  album: string;
  artwork: string;
  previewUrl: string | null;
  url: string;
};

type ItunesResult = {
  trackName: string;
  artistName: string;
  collectionName: string;
  artworkUrl100: string;
  previewUrl?: string;
  trackViewUrl: string;
};

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, "") // "(Remastered 2011)", "[feat. X]"
    .replace(/\s-\s.*$/, "") // "Song - Live"
    .replace(/feat\..*$|ft\..*$/, "")
    .replace(/&/g, "and")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function loosely(a: string, b: string): boolean {
  const x = normalize(a);
  const y = normalize(b);
  return x.length > 0 && y.length > 0 && (x === y || x.includes(y) || y.includes(x));
}

export async function verifyTrack(
  title: string,
  artist: string,
): Promise<VerifiedTrack | null> {
  const params = new URLSearchParams({
    term: `${title} ${artist}`,
    entity: "song",
    limit: "10",
  });
  try {
    const res = await fetch(`https://itunes.apple.com/search?${params}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { results: ItunesResult[] };
    const hit = data.results.find(
      (r) => loosely(r.trackName, title) && loosely(r.artistName, artist),
    );
    if (!hit) return null;
    return {
      title: hit.trackName,
      artist: hit.artistName,
      album: hit.collectionName,
      artwork: hit.artworkUrl100.replace("100x100", "300x300"),
      previewUrl: hit.previewUrl ?? null,
      url: hit.trackViewUrl,
    };
  } catch {
    return null;
  }
}
