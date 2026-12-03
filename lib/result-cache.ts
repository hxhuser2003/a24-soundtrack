// Finished agent runs, keyed by the visitor's input. A repeat of the same picks
// and answers replays the saved events instantly instead of spending a minute
// and part of the free quota. Kept in memory and mirrored to a local file so
// results survive a server restart (and can be pre-warmed before a demo).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { AgentEvent } from "./agent";
import { PLAYLIST_TRACKS } from "./playlist";
import { LYRICS_CACHE_POLICY } from "./lyrics-policy";

import { SCENE_CACHE_POLICY } from "./scene-guidance";

const TTL_MS = 24 * 60 * 60 * 1000;
const FILE = path.join(process.cwd(), ".cache", "agent-results.json");

type Entry = { at: number; events: AgentEvent[] };

const cache = ((globalThis as { __resultCache?: Map<string, Entry> }).__resultCache ??= load());

function load(): Map<string, Entry> {
  try {
    if (existsSync(FILE)) return new Map(Object.entries(JSON.parse(readFileSync(FILE, "utf8"))));
  } catch {
    // A corrupt cache file is just an empty cache.
  }
  return new Map();
}

function persist() {
  try {
    mkdirSync(path.dirname(FILE), { recursive: true });
    writeFileSync(FILE, JSON.stringify(Object.fromEntries(cache)));
  } catch {
    // Read-only filesystems (some hosts) keep the in-memory cache only.
  }
}

export function cacheKey(input: { filmIds: string[]; moment: string; onRepeat: string }): string {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  return JSON.stringify([`playlist-${PLAYLIST_TRACKS}`, LYRICS_CACHE_POLICY, SCENE_CACHE_POLICY, [...input.filmIds].sort(), norm(input.moment), norm(input.onRepeat)]);
}

export function getCached(key: string): AgentEvent[] | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.at > TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry.events;
}

// Only complete runs are cached: they must end in a "done" event.
export function putCached(key: string, events: AgentEvent[]) {
  if (!events.some((e) => e.type === "done")) return;
  cache.set(key, { at: Date.now(), events });
  persist();
}
