import { formatListeningMoment } from "./scene-guidance";
import { PLAYLIST_TRACKS } from "./playlist";
// The music-supervisor agent: the model plans, calls catalog tools, and
// finishes by picking track ids from the pool those tools filled.
import type OpenAI from "openai";
import * as z from "zod/v4";
import type { Film } from "./films";
import { streamWithTools } from "./llm";
import { checkLyrics } from "./lyrics";
import { lyricsToolDescription, lyricsWorkflow } from "./lyrics-guidance";
import { LYRICS_ENABLED as LYRICS, LYRICS_GUIDANCE } from "./lyrics-policy";
import { stripProblems, whyProblems } from "./reasons";
import {
  artistTopTracks,
  CandidatePool,
  getSoundtrack,
  relatedArtists,
  searchTracks,
  type Candidate,
} from "./tools";

const TARGET_TRACKS = PLAYLIST_TRACKS;

// Latency experiments (docs/roadmap.md P11-P13), off by default:
// EXP_MAX_ROUNDS caps the turns of the free loop (EXP_PLAN_EXECUTE=0), EXP_SHORT_OUTPUT=1 asks for a shorter portrait
// and reasons, EXP_REASONING_EFFORT sets the model's thinking level.
const MAX_ROUNDS = Number(process.env.EXP_MAX_ROUNDS ?? 6);
const SHORT_OUTPUT = process.env.EXP_SHORT_OUTPUT === "1";
const PORTRAIT_WORDS = SHORT_OUTPUT ? "40-60" : "60-90";
const WHY_WORDS = SHORT_OUTPUT ? 12 : 20;
// Plan/execute (roadmap P14, on by default since December 3): one turn that
// requests every search at once, then the playlist (LLMCompiler / ReWOO
// style). EXP_PLAN_EXECUTE=0 restores the free multi-round loop.
const PLAN_EXECUTE = process.env.EXP_PLAN_EXECUTE !== "0";
// EXP_COMPACT_TOOLS=1: tool results as short "id | title — artist" lines
// instead of JSON, so later turns read fewer tokens (roadmap P15).
const COMPACT_TOOLS = process.env.EXP_COMPACT_TOOLS === "1";
// P17-B guided lyric checks are enabled by default (ADR-0024).
// EXP_LYRICS=0 disables them; the tool handler also honors that opt-out.

export type AgentEvent =
  | { type: "thinking"; round: number }
  | { type: "note"; text: string }
  | { type: "tool"; name: string; args: Record<string, unknown>; summary: string }
  | {
      type: "profile";
      archetype: string;
      tagline: string;
      portrait: string;
      axes: z.infer<typeof Axes>;
      films: string[];
    }
  | { type: "track"; track: Candidate & { why: string; signal: Signal } }
  | {
      type: "done";
      rounds: number;
      toolCalls: number;
      poolSize: number;
      rejected: number;
      // Wall-clock seconds: soundtrack prefetch, then each model turn (incl. fallback waits).
      prefetchSeconds: number;
      turnSeconds: number[];
    }
  // needKey: the shared key can't serve this run; the visitor may add their own.
  | { type: "error"; message: string; needKey?: boolean };

// Where a pick came from, shown on each track so the reasoning is visible:
// the films' core themes, their visual world, the visitor's answers, the films'
// own music, or a bridge between several.
export const SIGNALS = ["theme", "visual", "you", "score", "bridge"] as const;
export type Signal = (typeof SIGNALS)[number];

// A real test showed soundtrack picks rarely land; they stay as context only.
// EXP_MAX_SCORE_PICKS overrides it for evaluation experiments (docs/roadmap.md P3).
const MAX_SCORE_PICKS = Number(process.env.EXP_MAX_SCORE_PICKS ?? 2);

const Axes = z.object({
  acoustic_to_electronic: z.number(),
  warm_to_cold: z.number(),
  still_to_restless: z.number(),
  // Optional: an older cached result or a model that skips it still shows the other three.
  intimate_to_epic: z.number().optional(),
});

// The playlist is written as text, one JSON object per line, so it can be
// streamed: a profile line first, then one line per pick.
const ProfileLine = z.object({
  profile: z.object({ archetype: z.string(), tagline: z.string(), portrait: z.string(), axes: Axes }),
});
const PickLine = z.object({ id: z.string(), signal: z.enum(SIGNALS).catch("bridge"), why: z.string() });

// get_soundtrack isn't a tool any more: the server fetches every title's
// soundtrack before the first model turn, which saves a whole turn.
function tools(): OpenAI.ChatCompletionTool[] {
  const fn = (name: string, description: string, parameters: Record<string, unknown>) => ({
    type: "function" as const,
    function: { name, description, parameters },
  });
  return [
    fn(
      "search_tracks",
      "Search the music catalog for a specific song using its title and artist. Results flag exact: true when both match; if none is exact, the song you meant isn't in the catalog, so don't pick a near-miss in its place.",
      { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
    ),
    fn(
      "related_artists",
      "Artists that listeners of this artist also play (collaborative filtering). Good for leaving the soundtracks behind.",
      { type: "object", properties: { artist: { type: "string" } }, required: ["artist"] },
    ),
    fn("artist_top_tracks", "An artist's most-played tracks.", {
      type: "object",
      properties: { artist: { type: "string" } },
      required: ["artist"],
    }),
    ...(LYRICS
      ? [
          fn(
            "check_lyrics",
            lyricsToolDescription(LYRICS_GUIDANCE),
            { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
          ),
        ]
      : []),
  ];
}

function systemPrompt(): string {
  return `You are a music supervisor agent with deep knowledge of A24's catalog and of music across eras and genres.
A visitor picked A24 titles (usually five) and answered a couple of small questions. Read their taste through what those titles are about and how they look, and build them a ${TARGET_TRACKS}-track playlist using the catalog tools.

Signals, strongest first:
- Theme: what each title is about at its core (its themes). People love a film for what it says about them. Find songs whose lyrics and mood are about the same thing. Pearl is about female rage and the hunger to be seen, so a recent song about women's anger at being used and overlooked fits better than anything on its soundtrack. Look for the thread that runs through all of them: decay, repression, grief, longing, becoming.
- Visual: each title's look (palette, era, setting, mood) and the internet culture around it: the mood boards, edits and playlists its fans make. Someone who loves Pearl and The Witch may never play 1918 parlor songs or 1630s hymns, yet love today's Southern Gothic and dark folk. Translate the look into the music its fans actually listen to.
- You: their two answers, especially the song on repeat, which tells you their era and genre comfort zone. Don't fill the list with the artist they named; one song by them at most.
- Score: each title's composer, score and needle drops. Background context only: ${MAX_SCORE_PICKS ? `at most ${MAX_SCORE_PICKS} picks, and only songs, not short cues` : "never pick from the soundtracks; use them only to understand the films"}.

Who you are scoring for: A24's audience skews young. Half of Letterboxd's users are under 35 and 18-24 is the biggest group. So by default most picks should be by artists active since 2015 that this audience actually plays. Use older songs when they are iconic needle drops from the chosen titles, or when the song on repeat shows they love older music. Never pick a song only because it matches a film's historical period.

How to work:
1. Their titles' soundtracks are already listed in the message, with ids: context, and the only source for score picks. First turn: name the shared themes and look to yourself, then search_tracks for 8-10 specific songs you have in mind, all in parallel.
2. Then explore: related_artists / artist_top_tracks around artists that fit the themes and look, and more search_tracks for songs you have in mind.
${
    PLAN_EXECUTE
      ? (LYRICS && LYRICS_GUIDANCE === "guided"
          ? "In your first turn, request every catalog search you will need at once (15-25 calls, in parallel). After the results come back, use the next tool turn for the lyrics workflow, then write the playlist."
          : "You get exactly one turn of searching: in your first turn, request every search you will need at once (15-25 calls, in parallel). After the results come back, write the playlist.")
      : "3. Make several tool calls per turn, in parallel. Aim to write the playlist by your third or fourth turn."
  }
${LYRICS ? lyricsWorkflow(LYRICS_GUIDANCE) : ""}4. The playlist mixes theme and visual picks first, then you and bridge; at most ${MAX_SCORE_PICKS} score picks. No artist more than twice.

When you have enough candidates, stop calling tools and write the playlist as plain text: one JSON object per line, nothing else, no code fences.
First line: {"profile": {"archetype": "2-6 word evocative name", "tagline": "one punchy line", "portrait": "${PORTRAIT_WORDS} words, second person, specific and a little uncanny", "axes": {"acoustic_to_electronic": 0-100, "warm_to_cold": 0-100, "still_to_restless": 0-100, "intimate_to_epic": 0-100}}}
On each axis, 0 = the first word and 100 = the second Judge the sound of the playlist: intimate_to_epic 0 = whispered and close-up, 100 = huge and cinematic.
Then exactly ${TARGET_TRACKS} lines, best first: {"id": "a track id", "signal": "theme|visual|you|score|bridge", "why": "one short sentence to the listener"}
Signals: theme = its lyrics and mood are about what the films are about; visual = matches the films' look and the culture around them; you = driven by their answers; score = from the films' own music; bridge = connects several.

Only track ids from the soundtracks list or returned by a tool are valid; anything else is thrown away.
Write archetype, tagline, portrait and every "why" in English; each why at most ${WHY_WORDS} words. Tone: perceptive, warm, a little uncanny, never generic.
A "why" says what the listener will hear and feel (sound, mood, texture) and which of their titles it connects to. Don't retell a song's lyrics or story, and don't state facts about it (what it is about, its year or era, who sings on it). Name only titles they picked.`;
}

function userPrompt(films: Film[], moment: string, onRepeat: string, request?: string, soundtracks = ""): string {
  const list = films
    .map(
      (f) =>
        `- ${f.title} (${f.year}${f.kind === "series" ? ", TV series" : ""}) [id: ${f.id}]\n` +
        (f.themes || f.look || f.music
          ? [
              f.themes && `  Themes: ${f.themes}`,
              f.look && `  Look: ${f.look}`,
              f.music && `  Music: ${f.music}`,
            ]
              .filter(Boolean)
              .join("\n")
          : "  (No notes: use what you know about this title's themes, look and music.)"),
    )
    .join("\n");
  const picks = films.length === 5 ? "Their five picks" : `Their pick${films.length === 1 ? "" : "s"}`;
  const asked = request ? `\n\nIn their own words:\n${request}` : "";
  return `${picks}:\n${list}\n\nWhen they usually listen: ${formatListeningMoment(moment) || "(not answered)"}\nA song they have on repeat lately: ${onRepeat || "(not answered)"}${asked}${soundtracks}`;
}

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

// One line of the streamed playlist; tolerates code fences and stray text.
function parseLine(line: string): unknown {
  const t = line.trim().replace(/^```(?:json)?|```$/g, "").trim();
  if (!t.startsWith("{")) return null;
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
}

// Enforces the whitelist and diversity rules in code, pick by pick, as the
// playlist streams in (ADR-0002, ADR-0006). It also checks each "why": a
// reason that names a title the visitor didn't pick, or a repeat song they
// didn't give, is rejected while a repair round is left (strict), and has
// that clause stripped on the last turn.
class PickCollector {
  private perArtist = new Map<string, number>();
  private seenTitles = new Set<string>();
  private scorePicks = 0;
  private seedPicks = 0;
  count = 0;
  rejected = 0;
  badReasons = 0;

  constructor(
    private pool: CandidatePool,
    private seed: string,
    private visitor: { films: Film[]; moment: string; onRepeat: string },
    private strict: boolean,
  ) {}

  add(p: z.infer<typeof PickLine>): (Candidate & { why: string; signal: Signal }) | null {
    if (this.count >= TARGET_TRACKS) return null;
    const c = this.pool.get(p.id);
    if (!c) {
      this.rejected++;
      return null;
    }
    const ctx = { picked: this.visitor.films, onRepeat: this.visitor.onRepeat, track: c, artists: this.pool.artists() };
    const problems = whyProblems(p.why, ctx);
    if (problems.length > 0 && this.strict) {
      this.badReasons++;
      return null;
    }
    const why = stripProblems(p.why, problems, ctx);
    // With both questions skipped, nothing can come "from your answers".
    const answered = !!(this.visitor.moment.trim() || this.visitor.onRepeat.trim());
    const signal: Signal = p.signal === "you" && !answered ? "bridge" : p.signal;
    const artistKey = c.artist.toLowerCase();
    const titleKey = `${c.title}|${c.artist}`.toLowerCase();
    if (this.seenTitles.has(titleKey) || (this.perArtist.get(artistKey) ?? 0) >= 2) return null;
    if (signal === "score" && ++this.scorePicks > MAX_SCORE_PICKS) return null;
    // Echoing the artist they named is free; allow it once, not as filler.
    if (this.seed && this.seed.includes(artistKey) && ++this.seedPicks > 1) return null;
    this.seenTitles.add(titleKey);
    this.perArtist.set(artistKey, (this.perArtist.get(artistKey) ?? 0) + 1);
    this.count++;
    return { ...c, why, signal };
  }
}

export async function runAgent(
  // request: free text in the visitor's own words (used by the Reddit eval set).
  input: { films: Film[]; moment: string; onRepeat: string; request?: string },
  emit: (e: AgentEvent) => void,
): Promise<void> {
  const pool = new CandidatePool();
  const toolDefs = tools();

  // Fetch every title's soundtrack up front, in parallel, without the model.
  const prefetchStart = Date.now();
  const soundtracks = await Promise.all(input.films.map((f) => getSoundtrack(f.id, pool)));
  const lines: string[] = [];
  soundtracks.forEach((r, i) => {
    const n = "albums" in r && r.albums ? r.albums.reduce((s, a) => s + a.tracks.length, 0) : 0;
    emit({ type: "tool", name: "get_soundtrack", args: { film_id: input.films[i].id }, summary: n ? `${n} tracks` : "no full soundtrack found" });
    if (!("albums" in r) || !r.albums) return;
    for (const a of r.albums) {
      lines.push(`${input.films[i].title}: ${a.album}`);
      for (const t of a.tracks) lines.push(`  ${t.id} | ${t.title} — ${t.artist}`);
    }
  });
  const soundtrackBlock = lines.length
    ? `\n\nTheir titles' soundtracks (already fetched; id | title — artist):\n${lines.join("\n")}`
    : "";
  const prefetchSeconds = (Date.now() - prefetchStart) / 1000;

  const messages: OpenAI.ChatCompletionMessageParam[] = [
    { role: "system", content: systemPrompt() },
    { role: "user", content: userPrompt(input.films, input.moment, input.onRepeat, input.request, soundtrackBlock) },
  ];
  let toolCalls = 0;
  const turnSeconds: number[] = [];
  // Plan-execute: search once, then write (guided lyrics gets a tool turn first).
  // If the playlist comes up short (small models often search too little), one
  // more search turn and a final write turn repair it instead of failing the run:
  // 4 rounds, or 5 with guided lyrics. EXP_MAX_ROUNDS applies only to the free
  // loop (EXP_PLAN_EXECUTE=0).
  const firstWriteRound = LYRICS && LYRICS_GUIDANCE === "guided" ? 3 : 2;
  const maxRounds = PLAN_EXECUTE ? firstWriteRound + 2 : MAX_ROUNDS;
  const seed = input.onRepeat.toLowerCase();
  // Bad reasons get one repair round at most; after that they are stripped.
  let reasonRepairUsed = false;

  for (let round = 1; round <= maxRounds; round++) {
    const last = round === maxRounds;
    const writeOnly = last || (PLAN_EXECUTE && round === firstWriteRound);
    if (writeOnly && round > 1) {
      messages.push({ role: "user", content: "That's all the searching. Write the playlist now, in the line format." });
    }
    emit({ type: "thinking", round });

    // Picks are validated and shown as each line of the playlist arrives.
    // The last turn has no repair round after it, so bad reasons are stripped there.
    const picks = new PickCollector(pool, seed, input, !last && !reasonRepairUsed);
    let profileSent = false;
    let buffer = "";
    const onLine = (line: string) => {
      const json = parseLine(line);
      if (!json) return;
      const profile = ProfileLine.safeParse(json);
      if (profile.success) {
        // A retry after too few valid picks resends the profile; the page then starts the list over.
        emit({ type: "profile", ...profile.data.profile, films: input.films.map((f) => f.id) });
        profileSent = true;
        return;
      }
      const pick = PickLine.safeParse(json);
      if (pick.success && profileSent) {
        const track = picks.add(pick.data);
        if (track) emit({ type: "track", track });
      }
    };

    const turnStart = Date.now();
    const reply = await streamWithTools(messages, toolDefs, {
      toolChoice: writeOnly ? "none" : "auto",
      note: (text) => emit({ type: "note", text }),
      onText: (chunk) => {
        buffer += chunk;
        let nl: number;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          onLine(buffer.slice(0, nl));
          buffer = buffer.slice(nl + 1);
        }
      },
    });
    if (buffer.trim()) onLine(buffer);
    turnSeconds.push((Date.now() - turnStart) / 1000);
    // Pushed back verbatim: Gemini needs its thought signatures returned unchanged.
    messages.push(reply as OpenAI.ChatCompletionMessageParam);

    const calls = (reply.tool_calls ?? []).filter((c) => c.type === "function");
    if (calls.length === 0) {
      if (profileSent && picks.count === TARGET_TRACKS) {
        emit({ type: "done", rounds: round, toolCalls, poolSize: pool.size, rejected: picks.rejected, prefetchSeconds, turnSeconds });
        return;
      }
      if (picks.badReasons > 0) reasonRepairUsed = true;
      messages.push({
        role: "user",
        content: profileSent
          ? `Only ${picks.count} picks were usable (${picks.rejected} ids weren't from the soundtracks list or a tool${picks.badReasons ? `; ${picks.badReasons} "why" lines named a title they didn't pick or a repeat song they didn't give` : ""}; others broke the two-per-artist or ${MAX_SCORE_PICKS}-score-pick rule). Search for more, then write the whole playlist again.`
          : "Use the tools, then write the playlist in the line format.",
      });
      continue;
    }

    const results = await Promise.all(
      calls.map(async (call) => {
        const args = parseArgs(call.function.arguments);
        toolCalls++;
        const str = (k: string) => String(args[k] ?? "");
        let result: unknown;
        let summary = "";
        switch (call.function.name) {
          case "search_tracks": {
            const r = await searchTracks(str("query"), pool);
            const top = r.results[0];
            summary = top ? `${top.title} — ${top.artist}${top.exact ? "" : " (closest match)"}` : "no match";
            result = COMPACT_TOOLS
              ? r.results.map((t) => `${t.id} | ${t.title} — ${t.artist}${t.exact ? " (exact)" : ""}`).join("\n") || "no match"
              : r;
            break;
          }
          case "related_artists": {
            const r = await relatedArtists(str("artist"));
            summary = "related" in r && r.related ? r.related.slice(0, 4).join(", ") : "not found";
            result = COMPACT_TOOLS && "related" in r && r.related ? r.related.join(", ") : r;
            break;
          }
          case "artist_top_tracks": {
            const r = await artistTopTracks(str("artist"), pool);
            summary = "tracks" in r && r.tracks ? `${r.tracks.length} tracks` : "not found";
            result = COMPACT_TOOLS && "tracks" in r && r.tracks ? r.tracks.map((t) => `${t.id} | ${t.title}`).join("\n") : r;
            break;
          }
          case "check_lyrics": {
            const r = await checkLyrics(pool.get(str("id")), undefined, LYRICS);
            summary = "error" in r ? "unknown id" : !r.found ? "no lyrics found" : "instrumental" in r ? "instrumental" : `${r.title} — ${r.artist}`;
            result = r;
            break;
          }
          default:
            result = { error: `Unknown tool ${call.function.name}` };
        }
        emit({ type: "tool", name: call.function.name, args, summary });
        return { call, result };
      }),
    );
    for (const { call, result } of results) {
      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: typeof result === "string" ? result : JSON.stringify(result),
      });
    }
  }
  emit({ type: "error", message: "The agent ran out of turns before finishing. Try again." });
}
