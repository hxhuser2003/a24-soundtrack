// M5: lets the agent check what a song is actually about before calling it a
// "theme" pick. Lyrics come from LRCLIB (free, no key). Only a short excerpt is
// passed to the model, and nothing is shown to the visitor or stored.
import type { Candidate } from "./tools";

const EXCERPT_CHARS = 400;
const cache = new Map<string, string | null>();

type LrcResult = { trackName: string; artistName: string; plainLyrics: string | null; instrumental: boolean };

function simplify(s: string): string {
  return s.toLowerCase().replace(/\(.*?\)|\[.*?\]/g, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

async function lyricsFor(c: Candidate): Promise<string | null> {
  const key = `${simplify(c.title)}|${simplify(c.artist)}`;
  if (cache.has(key)) return cache.get(key)!;
  const params = new URLSearchParams({ track_name: c.title.replace(/\(.*?\)/g, "").trim(), artist_name: c.artist });
  let text: string | null = null;
  try {
    const res = await fetch(`https://lrclib.net/api/search?${params}`, {
      headers: { "User-Agent": "score-of-you/0.1 (student project)" },
      signal: AbortSignal.timeout(10_000),
    });
    const hits = res.ok ? ((await res.json()) as LrcResult[]) : [];
    const hit = hits.find((h) => simplify(h.artistName).includes(simplify(c.artist).split(" ")[0]) && !!h.plainLyrics);
    text = hit?.plainLyrics ?? (hits.some((h) => h.instrumental) ? "" : null);
  } catch {
    text = null;
  }
  cache.set(key, text);
  return text;
}

// Collapses repeated lines (choruses) so the excerpt covers more of the song.
function excerpt(lyrics: string): string {
  const seen = new Set<string>();
  const lines = lyrics
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !seen.has(l.toLowerCase()) && seen.add(l.toLowerCase()));
  return lines.join(" / ").slice(0, EXCERPT_CHARS);
}

export async function checkLyrics(candidate: Candidate | undefined) {
  if (!candidate) return { error: "Unknown track id: only ids returned by other tools can be checked." };
  const lyrics = await lyricsFor(candidate);
  if (lyrics === null) return { title: candidate.title, artist: candidate.artist, found: false };
  if (lyrics === "") return { title: candidate.title, artist: candidate.artist, found: true, instrumental: true };
  return { title: candidate.title, artist: candidate.artist, found: true, excerpt: excerpt(lyrics) };
}
