import { runAgent, type AgentEvent } from "../../../lib/agent";
import { FILM_BY_ID, type Film } from "../../../lib/films";
import { describeProvider, LLMError } from "../../../lib/llm";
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
  // Cached replays are free, so only real runs count against the rate limit.
  if (!cached && rateLimited(req)) {
    return Response.json({ error: "Daily limit reached. Come back tomorrow." }, { status: 429 });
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
        await runAgent(input, emit);
        putCached(key, events);
      } catch (error) {
        if (error instanceof LLMError) {
          console.error(`[${describeProvider()}] ${error.kind}: ${error.message}`);
          emit({ type: "error", message: MESSAGES[error.kind] });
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
