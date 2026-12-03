import { formatListeningMoment } from "../../../lib/scene-guidance";
import { PLAYLIST_TRACKS } from "../../../lib/playlist";
import * as z from "zod/v4";
import { FILM_BY_ID, type Film } from "../../../lib/films";
import { verifyTrack, type VerifiedTrack } from "../../../lib/itunes";
import { describeProvider, generateJSON, LLMError } from "../../../lib/llm";
import { rateLimited } from "../../../lib/ratelimit";

export const maxDuration = 120;

const TARGET_TRACKS = PLAYLIST_TRACKS;

const Profile = z.object({
  archetype: z.string().describe("A 2-6 word evocative name for this listener"),
  tagline: z.string().describe("One punchy line under the name"),
  portrait: z.string().describe("60-90 words, second person, specific and a little uncanny"),
  axes: z
    .object({
      acoustic_to_electronic: z.number().describe("0 = fully acoustic, 100 = fully electronic"),
      warm_to_cold: z.number().describe("0 = warm, 100 = cold"),
      still_to_restless: z.number().describe("0 = still, 100 = restless"),
      intimate_to_epic: z.number().describe("0 = intimate, close-up sound, 100 = epic, cinematic sound"),
    })
    .describe("Each value is an integer from 0 to 100"),
  tracks: z.array(
    z.object({
      title: z.string(),
      artist: z.string().describe("Primary artist only, exactly as credited on streaming services"),
      from_film: z.string().describe("The film id this pick is rooted in, or 'between' if it bridges several"),
      why: z.string().describe("One sentence, addressed to the listener"),
    }),
  ),
});

const MoreTracks = Profile.pick({ tracks: true });

type Body = {
  films?: string[];
  moment?: string;
  onRepeat?: string;
};

function systemPrompt(): string {
  return `You are a music supervisor with deep knowledge of A24's catalog and of music across every era and genre.
A visitor picks five A24 titles they love and answers two small questions. You read their taste through the music of those titles and build them a personal playlist.

How to choose songs:
- Only recommend songs you are confident exist, with the artist credited exactly as on Spotify or Apple Music. Every song is checked against a real catalog and invented ones are thrown away.
- Mix roughly a third songs or score cues from the chosen titles with two thirds songs that are not in those films but share their emotional or sonic DNA. The second group is where the playlist earns its keep: surprise them.
- Use the combination, not each film separately. Five films that pull in different directions describe a specific person; find the thread.
- Let the free-text answers change the result: the song they have on repeat says a lot.
- No artist more than twice.

Write archetype, tagline, portrait and every "why" in English; each why at most 20 words. Tone: perceptive, warm, a little uncanny, never generic horoscope filler.`;
}

function userPrompt(films: Film[], moment: string, onRepeat: string): string {
  const list = films
    .map((f) => `- ${f.title} (${f.year}${f.kind === "series" ? ", TV series" : ""}) [id: ${f.id}]\n  Music: ${f.music}`)
    .join("\n");
  return `Their five picks:
${list}

When they usually listen: ${formatListeningMoment(moment) || "(not answered)"}
A song they have on repeat lately: ${onRepeat || "(not answered)"}

Return a profile with 18 candidate tracks.`;
}

async function verifyAll(
  tracks: z.infer<typeof Profile>["tracks"],
  seen: Set<string>,
) {
  const results = await Promise.all(
    tracks.map(async (t) => ({ pick: t, hit: await verifyTrack(t.title, t.artist) })),
  );
  const kept: (VerifiedTrack & { why: string; fromFilm: string })[] = [];
  const perArtist = new Map<string, number>();
  for (const { pick, hit } of results) {
    if (!hit) continue;
    const key = `${hit.title}|${hit.artist}`.toLowerCase();
    const artistKey = hit.artist.toLowerCase();
    if (seen.has(key) || (perArtist.get(artistKey) ?? 0) >= 2) continue;
    seen.add(key);
    perArtist.set(artistKey, (perArtist.get(artistKey) ?? 0) + 1);
    kept.push({ ...hit, why: pick.why, fromFilm: pick.from_film });
  }
  return { kept, rejected: results.filter((r) => !r.hit).map((r) => r.pick) };
}

// Baseline: one model call plus after-the-fact verification. The page uses
// /api/agent; this route stays for side-by-side comparison (?mode=baseline).
export async function POST(req: Request) {
  if (rateLimited(req)) {
    return Response.json({ error: "Daily limit reached. Come back tomorrow." }, { status: 429 });
  }

  const body = (await req.json()) as Body;
  const films = (body.films ?? []).map((id) => FILM_BY_ID.get(id)).filter((f): f is Film => !!f);
  if (films.length !== 5) {
    return Response.json({ error: "Pick exactly five titles." }, { status: 400 });
  }
  const moment = (body.moment ?? "").slice(0, 80);
  const onRepeat = (body.onRepeat ?? "").slice(0, 120);

  try {
    const profile = await generateJSON({
      schema: Profile,
      system: systemPrompt(),
      user: userPrompt(films, moment, onRepeat),
      maxTokens: 16000,
    });

    const seen = new Set<string>();
    const round1 = await verifyAll(profile.tracks, seen);
    let tracks = round1.kept;

    // Top up once if too many picks failed verification.
    if (tracks.length < TARGET_TRACKS) {
      const missing = round1.rejected.map((t) => `${t.title} — ${t.artist}`).join("\n");
      const kept = tracks.map((t) => `${t.title} — ${t.artist}`).join("\n");
      try {
        const more = await generateJSON({
          schema: MoreTracks,
          system: systemPrompt(),
          user: `${userPrompt(films, moment, onRepeat)}\n\nYou already read this listener as "${profile.archetype}": ${profile.portrait}\n\nThese suggestions could not be found in the catalog, so they were dropped:\n${missing || "(none)"}\n\nAlready on the playlist:\n${kept}\n\nGive 10 more real tracks in the same spirit, none repeated.`,
          maxTokens: 8000,
        });
        tracks = tracks.concat((await verifyAll(more.tracks, seen)).kept);
      } catch (error) {
        // The top-up is best effort: a short playlist beats an error page.
        console.error("Top-up failed", error);
      }
    }

    const { tracks: _candidates, ...rest } = profile;
    return Response.json({
      ...rest,
      films: films.map((f) => f.id),
      tracks: tracks.slice(0, TARGET_TRACKS),
    });
  } catch (error) {
    if (!(error instanceof LLMError)) throw error;
    console.error(`[${describeProvider()}] ${error.kind}: ${error.message}`);
    const [status, message] = {
      config: [500, `Server isn't set up yet: ${error.message} Add it to .env.local.`],
      auth: [500, "The server's API key was rejected."],
      rate: [503, "The free model quota is used up for now. Try again in a minute."],
      busy: [503, "The model is overloaded right now. Try again in a minute."],
      refusal: [502, "Couldn't read your taste this time. Try again."],
      invalid: [502, "Couldn't read your taste this time. Try again."],
      upstream: [502, "The model call failed. Try again."],
    }[error.kind] as [number, string];
    return Response.json({ error: message }, { status });
  }
}
