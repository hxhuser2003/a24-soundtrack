import { runAgent, type AgentEvent } from "../../../lib/agent";
import { FILM_BY_ID, type Film } from "../../../lib/films";
import { acceptsUserKey, describeProvider, LLMError, withUserKey } from "../../../lib/llm";
import { rateLimited } from "../../../lib/ratelimit";
import { cacheKey, getCached, putCached } from "../../../lib/result-cache";

export const maxDuration = 300;

const MESSAGES: Record<LLMError["kind"], string> = {
  config: "Server isn't set up yet: check the API key in .env.local.",
  auth: "The server's API key was rejected.",
  rate: "The free model quota is used up for now. Try again in a minute.",
  busy: "The model is overloaded right now. Try again in a minute.",
  refusal: "Couldn't read your taste this time. Try again.",
  invalid: "Couldn't read your taste this time. Try again.",
  upstream: "The model call failed. Try again.",
};

// When the visitor brought their own key, these replace the messages above.
const USER_KEY_MESSAGES: Partial<Record<LLMError["kind"], string>> = {
  auth: "That Gemini API key was rejected. Check it and try again.",
  rate: "Your key's free Gemini quota is used up for now. Try again later.",
};

// When the shared key fails for these reasons, the visitor's own key would help.
const NEEDS_KEY: LLMError["kind"][] = ["config", "auth", "rate"];

// A Gemini key from the page, or undefined. Only its shape is checked here.
// Ignored when the server doesn't run on Gemini: such a header must not skip
// the rate limit for a key that is never used.
function visitorKey(req: Request): string | undefined {
  if (!acceptsUserKey()) return undefined;
  const key = req.headers.get("x-gemini-key")?.trim();
  return key && /^[\w.-]{20,200}$/.test(key) ? key : undefined;
}

// Streams the agent's progress as newline-delimited JSON, one AgentEvent per line.
export async function POST(req: Request) {
  // fresh: skip the cache and generate a new playlist for the same picks.
  const body = (await req.json()) as { films?: string[]; moment?: string; onRepeat?: string; fresh?: boolean };
  const films = (body.films ?? []).map((id) => FILM_BY_ID.get(id)).filter((f): f is Film => !!f);
  if (films.length !== 5) {
    return Response.json({ error: "Pick exactly five titles." }, { status: 400 });
  }
  const input = {
    films,
    moment: (body.moment ?? "").slice(0, 80),
    onRepeat: (body.onRepeat ?? "").slice(0, 120),
  };
  const key = cacheKey({ filmIds: films.map((f) => f.id), moment: input.moment, onRepeat: input.onRepeat });
  const cached = body.fresh ? null : getCached(key);
  const ownKey = visitorKey(req);
  // Cached replays are free, and visitors on their own key spend their own
  // quota, so only real runs on the shared key count against the rate limit.
  if (!cached && !ownKey && rateLimited(req)) {
    return Response.json(
      acceptsUserKey()
        ? { error: "The free demo limit for today is used up. Add your own Gemini API key to keep going.", needKey: true }
        : { error: "The free demo limit for today is used up. Try again tomorrow." },
      { status: 429 },
    );
  }

  const encoder = new TextEncoder();
  // Set when the visitor leaves mid-run; later events are dropped, not thrown.
  let closed = false;
  const stream = new ReadableStream({
    cancel() {
      closed = true;
    },
    async start(controller) {
      const events: AgentEvent[] = [];
      const send = (e: AgentEvent) => {
        if (!closed) controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      };
      const emit = (e: AgentEvent) => {
        events.push(e);
        send(e);
      };
      if (cached) {
        send({ type: "note", text: "Same picks and answers as an earlier run today: showing that playlist" });
        for (const e of cached) send(e);
        controller.close();
        return;
      }
      const started = Date.now();
      try {
        await withUserKey(ownKey, () => runAgent(input, emit));
        putCached(key, events);
      } catch (error) {
        if (error instanceof LLMError) {
          console.error(`[${describeProvider()}${ownKey ? ", visitor key" : ""}] ${error.kind}: ${error.message}`);
          const needKey = acceptsUserKey() && NEEDS_KEY.includes(error.kind);
          if (ownKey) {
            emit({ type: "error", message: USER_KEY_MESSAGES[error.kind] ?? MESSAGES[error.kind], needKey: error.kind === "auth" });
          } else if (needKey) {
            emit({
              type: "error",
              message:
                error.kind === "rate"
                  ? "The demo's free Gemini quota is used up for now. Add your own free Gemini API key to keep going."
                  : "The demo can't reach the model right now. Add your own free Gemini API key to keep going.",
              needKey: true,
            });
          } else {
            emit({ type: "error", message: MESSAGES[error.kind] });
          }
        } else {
          console.error(error);
          emit({ type: "error", message: "Something went wrong. Try again." });
        }
      } finally {
        console.log(`[agent] ${describeProvider()} finished in ${((Date.now() - started) / 1000).toFixed(1)}s`);
        if (!closed) controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache" },
  });
}
