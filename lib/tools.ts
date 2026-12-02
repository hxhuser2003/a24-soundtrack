// Catalog tools the agent can call. Every track a tool returns goes into a
// per-request candidate pool with a stable id; the agent's final playlist may
// only reference ids from that pool, so it cannot recommend a song that
// doesn't exist (the same idea as Spotify's semantic-ID generative retrieval).
//
// Backed by the Deezer API: free, no key, and a rate limit (50 requests / 5 s)
// that survives an agent firing many calls in parallel. iTunes allows only
// ~20 a minute, which starved the agent's searches.
import { FILM_BY_ID, type Film } from "./films";

export type Candidate = {
  id: string;
  title: string;
  artist: string;
  album: string;
  artwork: string;
  previewUrl: string | null;
  url: string;
};

export class CandidatePool {
  private byId = new Map<string, Candidate>();

  add(c: Candidate): Candidate {
    this.byId.set(c.id, c);
    return c;
  }

  get(id: string): Candidate | undefined {
    return this.byId.get(id);
  }

  get size(): number {
    return this.byId.size;
  }

  // Every artist name in the pool, for checking the "why" lines.
  artists(): Set<string> {
    return new Set([...this.byId.values()].map((c) => c.artist));
  }
}

const TIMEOUT = 10_000;
const API = "https://api.deezer.com";

// Catalog answers rarely change, so successful responses are cached for the
// life of the server process.
const cache = new Map<string, unknown>();

async function getJSON<T>(path: string): Promise<T | null> {
  const url = `${API}${path}`;
  if (cache.has(url)) return cache.get(url) as T;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) });
    if (!res.ok) return null;
    const data = (await res.json()) as T & { error?: unknown };
    if (data.error) return null; // Deezer reports quota errors with HTTP 200
    cache.set(url, data);
    return data;
  } catch {
    return null;
  }
}

type DeezerArtist = { id: number; name: string };
type DeezerAlbum = { id: number; title: string; cover_medium: string; nb_tracks: number; artist: { name: string } };
type DeezerTrack = {
  id: number;
  title: string;
  preview: string;
  link: string;
  artist: { name: string };
  album?: { title: string; cover_medium: string };
};

function toCandidate(t: DeezerTrack, album?: DeezerAlbum): Candidate {
  return {
    id: `dz:${t.id}`,
    title: t.title,
    artist: t.artist.name,
    album: t.album?.title ?? album?.title ?? "",
    artwork: t.album?.cover_medium ?? album?.cover_medium ?? "",
    previewUrl: t.preview || null,
    url: t.link,
  };
}

function simplify(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

// "Moonlight (Original Motion Picture Soundtrack)" yes; "Persona 3: Dancing in
// Moonlight (Soundtrack)" or "Moonlight Soundtrack - EP" by someone else, no.
const OFFICIAL = /original|motion picture|music from|official|hbo|score/i;

async function soundtrackAlbums(film: Film): Promise<DeezerAlbum[]> {
  const title = simplify(film.title);
  const seen = new Set<string>();
  const queries = [`${film.title} original motion picture soundtrack`];
  if (film.composer) queries.unshift(`${film.title} ${film.composer}`);
  for (const q of queries) {
    const data = await getJSON<{ data: DeezerAlbum[] }>(`/search/album?q=${encodeURIComponent(q)}&limit=15`);
    const albums = (data?.data ?? []).filter((a) => {
      const name = simplify(a.title);
      if (seen.has(name)) return false;
      seen.add(name);
      return (name === title || name.startsWith(`${title} `)) && OFFICIAL.test(a.title) && a.nb_tracks > 1;
    });
    if (albums.length > 0) return albums.slice(0, 2); // usually the songs album and the score album
  }
  return [];
}

export async function getSoundtrack(filmId: string, pool: CandidatePool) {
  const film = FILM_BY_ID.get(filmId);
  if (!film) return { error: `Unknown film id "${filmId}".` };
  const albums = await soundtrackAlbums(film);
  if (albums.length === 0) {
    return {
      film: film.title,
      found: false,
      note: "No soundtrack album in the catalog. Use search_tracks to look up songs you know are in this film.",
    };
  }
  const lists = await Promise.all(
    albums.map(async (a) => {
      const data = await getJSON<{ data: DeezerTrack[] }>(`/album/${a.id}/tracks?limit=40`);
      return (data?.data ?? []).map((t) => pool.add(toCandidate(t, a)));
    }),
  );
  return {
    film: film.title,
    found: true,
    albums: albums.map((a, i) => ({
      album: a.title,
      tracks: lists[i].map((c) => ({ id: c.id, title: c.title, artist: c.artist })),
    })),
  };
}

// Versions that are rarely what someone means when they name a song.
const ALT_VERSION = /\b(live|remix|mix|cover|karaoke|instrumental|acoustic|demo|sped up|slowed|reverb|tribute|edit)\b/i;

function words(s: string): Set<string> {
  return new Set(simplify(s.replace(/\(.*?\)|\[.*?\]/g, " ")).split(" ").filter(Boolean));
}

// How well a result matches the query: share of the result's title words and
// artist words that the query mentions. 1 means title and artist both appear.
function matchScore(query: string, c: Candidate): number {
  const q = words(query);
  const share = (s: string) => {
    const w = [...words(s)];
    return w.length ? w.filter((x) => q.has(x)).length / w.length : 0;
  };
  return (share(c.title) + share(c.artist)) / 2;
}

export async function searchTracks(query: string, pool: CandidatePool) {
  const data = await getJSON<{ data: DeezerTrack[] }>(`/search?q=${encodeURIComponent(query)}&limit=15`);
  const wantsAlt = ALT_VERSION.test(query);
  const ranked = (data?.data ?? [])
    .map((t) => toCandidate(t))
    .filter((c) => wantsAlt || !ALT_VERSION.test(c.title))
    .map((c) => ({ c, score: matchScore(query, c) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);
  for (const { c } of ranked) pool.add(c);
  return {
    query,
    // exact: title and artist both match what was asked for. If nothing is
    // exact, the song you meant is probably not in the catalog: don't pick a
    // near-miss as if it were that song.
    results: ranked.map(({ c, score }) => ({
      id: c.id,
      title: c.title,
      artist: c.artist,
      album: c.album,
      exact: score >= 0.99,
    })),
  };
}

async function findArtist(name: string): Promise<DeezerArtist | null> {
  const data = await getJSON<{ data: DeezerArtist[] }>(`/search/artist?q=${encodeURIComponent(name)}&limit=5`);
  const want = simplify(name);
  const hits = data?.data ?? [];
  return hits.find((a) => simplify(a.name) === want) ?? hits[0] ?? null;
}

export async function relatedArtists(artist: string) {
  const found = await findArtist(artist);
  if (!found) return { artist, error: "Artist not found." };
  const data = await getJSON<{ data: DeezerArtist[] }>(`/artist/${found.id}/related?limit=12`);
  return { artist: found.name, related: (data?.data ?? []).map((a) => a.name) };
}

export async function artistTopTracks(artist: string, pool: CandidatePool) {
  const found = await findArtist(artist);
  if (!found) return { artist, error: "Artist not found." };
  const data = await getJSON<{ data: DeezerTrack[] }>(`/artist/${found.id}/top?limit=6`);
  const tracks = (data?.data ?? []).map((t) => pool.add(toCandidate(t)));
  return { artist: found.name, tracks: tracks.map((c) => ({ id: c.id, title: c.title, album: c.album })) };
}
