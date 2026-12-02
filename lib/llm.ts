// One entry point for "ask a model, get validated JSON back", whichever
// provider is configured. Claude goes through the Anthropic SDK; everything
// else goes through the OpenAI-compatible chat API that Gemini, GLM and Groq
// all expose.
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import OpenAI from "openai";
import * as z from "zod/v4";

// A visitor's own Gemini key, set for one request by withUserKey(). It is only
// held in memory for that request: never logged, cached or written anywhere.
// Its client is built per call and dropped; only a short hash of the key names
// its model fallback state.
const userKey = new AsyncLocalStorage<string>();

// Visitor keys are only used on Gemini, the provider the page asks keys for.
// On any other provider an x-gemini-key header is ignored.
export function acceptsUserKey(): boolean {
  return PROVIDER === "gemini";
}

export function withUserKey<T>(key: string | undefined, run: () => Promise<T>): Promise<T> {
  return key ? userKey.run(key, run) : run();
}

const PROVIDER = (process.env.LLM_PROVIDER ?? "gemini").toLowerCase();

// `models` is a fallback chain: when one is overloaded, the next is tried.
type Preset = { baseURL: string; models: string[]; keyEnv: string };

// Model names change often; override with LLM_MODEL (comma-separated for a
// custom fallback chain) if a default is retired.
const PRESETS: Record<string, Preset> = {
  gemini: {
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    // The free tier allows 20 requests per model per day, so a longer chain
    // also means more runs per day (an agent run makes 5-6 requests).
    models: ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash", "gemini-3-flash-preview", "gemini-3.5-flash-lite"],
    keyEnv: "GEMINI_API_KEY",
  },
  glm: {
    baseURL: "https://open.bigmodel.cn/api/paas/v4/",
    models: ["glm-4.7-flash"],
    keyEnv: "ZHIPU_API_KEY",
  },
  "glm-intl": {
    baseURL: "https://api.z.ai/api/paas/v4/",
    models: ["glm-4.7-flash"],
    keyEnv: "ZHIPU_API_KEY",
  },
  groq: {
    baseURL: "https://api.groq.com/openai/v1",
    // Free tier: 8,000 tokens per minute per model, and one agent turn can
    // use ~6,500, so a chain spreads the turns across models' separate limits.
    models: ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"],
    keyEnv: "GROQ_API_KEY",
  },
};


export class LLMError extends Error {
  constructor(
    public kind: "config" | "auth" | "rate" | "busy" | "refusal" | "invalid" | "upstream",
    message: string,
  ) {
    super(message);
  }
}

export function describeProvider(): string {
  if (PROVIDER === "claude") return `claude/${process.env.LLM_MODEL ?? "claude-opus-5-5"}`;
  return `${PROVIDER}/${lastModel ?? modelChain()[0] ?? "?"}`;
}

function modelChain(): string[] {
  const override = process.env.LLM_MODEL?.split(",").map((m) => m.trim()).filter(Boolean);
  return override?.length ? override : (PRESETS[PROVIDER]?.models ?? []);
}

export async function generateJSON<S extends z.ZodType>(opts: {
  schema: S;
  system: string;
  user: string;
  maxTokens: number;
}): Promise<z.infer<S>> {
  return PROVIDER === "claude" ? viaClaude(opts) : viaOpenAICompatible(opts);
}

// ---------- Claude ----------

let anthropic: Anthropic | null = null;

async function viaClaude<S extends z.ZodType>(opts: {
  schema: S;
  system: string;
  user: string;
  maxTokens: number;
}): Promise<z.infer<S>> {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new LLMError("config", "ANTHROPIC_API_KEY is not set.");
  }
  anthropic ??= new Anthropic();
  try {
    const res = await anthropic.beta.messages.parse({
      model: process.env.LLM_MODEL ?? "claude-opus-5-5",
      max_tokens: opts.maxTokens,
      system: opts.system,
      messages: [{ role: "user", content: opts.user }],
      output_config: { effort: "low", format: betaZodOutputFormat(opts.schema) },
      // On a safety decline, the API re-runs the request on a fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
    if (res.stop_reason === "refusal") throw new LLMError("refusal", "Model declined.");
    if (!res.parsed_output) throw new LLMError("invalid", "Model returned no parsable output.");
    return res.parsed_output as z.infer<S>;
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) throw new LLMError("auth", error.message);
    if (error instanceof Anthropic.RateLimitError) throw new LLMError("rate", error.message);
    if (error instanceof Anthropic.APIError) throw new LLMError("upstream", error.message);
    throw error;
  }
}

// ---------- OpenAI-compatible (Gemini, GLM, Groq, custom) ----------

// One cached client per server key. A visitor key's client is never cached,
// so the raw key is not kept in memory after the call.
const clients = new Map<string, OpenAI>();

// A key and the id its client and fallback state are stored under.
type KeySlot = { id: string; key: string | undefined };

// A visitor's own key is used alone. Otherwise the server's keys are tried in
// order: GEMINI_API_KEY, then GEMINI_API_KEY_2, _3 ... Free quota is per Google
// project, so a second key from another project doubles the runs per day.
// Ids never contain a key; visitor keys are identified by a hash.
function keySlots(): KeySlot[] {
  const visitor = acceptsUserKey() ? userKey.getStore() : undefined;
  if (visitor) return [{ id: `user:${createHash("sha256").update(visitor).digest("hex").slice(0, 16)}`, key: visitor }];
  const preset = PRESETS[PROVIDER];
  if (process.env.LLM_API_KEY) return [{ id: "server", key: process.env.LLM_API_KEY }];
  const primary = preset ? process.env[preset.keyEnv] : undefined;
  const slots: KeySlot[] = [{ id: "server", key: primary || undefined }];
  for (let n = 2; preset && n <= 5; n++) {
    const extra = process.env[`${preset.keyEnv}_${n}`]?.trim();
    if (extra && /^[\w.-]{20,200}$/.test(extra) && extra !== primary) slots.push({ id: `server:${n}`, key: extra });
  }
  // A missing first key with a working second one still runs on the second.
  return slots[0].key || slots.length === 1 ? slots : slots.slice(1);
}

function openaiClient(slot: KeySlot): OpenAI {
  const preset = PRESETS[PROVIDER];
  const baseURL = process.env.LLM_BASE_URL ?? preset?.baseURL;
  const apiKey = slot.key;
  if (!baseURL || modelChain().length === 0) {
    throw new LLMError(
      "config",
      `Unknown LLM_PROVIDER "${PROVIDER}". Use claude, gemini, glm, glm-intl, groq, or set LLM_BASE_URL and LLM_MODEL.`,
    );
  }
  if (!apiKey) {
    throw new LLMError("config", `${preset?.keyEnv ?? "LLM_API_KEY"} is not set.`);
  }
  // Free tiers can queue requests for minutes when overloaded; fail fast and
  // move down the fallback chain instead of leaving the page frozen.
  if (slot.id.startsWith("user:")) return new OpenAI({ baseURL, apiKey, maxRetries: 0 });
  let client = clients.get(slot.id);
  if (!client) {
    client = new OpenAI({ baseURL, apiKey, maxRetries: 0 });
    clients.set(slot.id, client);
  }
  return client;
}

// Early models in the chain get less patience: if one is queuing, the next
// one usually answers sooner. The last resort gets enough time to finish.
const TIMEOUT_MS = 30_000;
const LAST_RESORT_TIMEOUT_MS = 90_000;

// An overloaded model is skipped for a while, since spikes pass. A model out
// of its daily quota is skipped until the reset time the provider reports.
const BUSY_SKIP_MS = 10 * 60 * 1000;
// The model that answered last is tried first for a while: if 3.8 is
// overloaded, every turn and every visitor otherwise pays its timeout again.
// Sticking to one model within a run also keeps Gemini's thought signatures valid.
const STICKY_MS = 10 * 60 * 1000;
// Kept on globalThis so dev-server hot reloads don't forget it.
type FallbackState = { skippedUntil: Map<string, number>; quotaErrors: Map<string, string>; lastGood: { model: string; at: number } | null };
const states = ((globalThis as { __llmFallbackByKey?: Map<string, FallbackState> }).__llmFallbackByKey ??= new Map());
// Quota is per key, so each key gets its own fallback state.
function fallbackState(slot: KeySlot): FallbackState {
  const id = slot.id;
  let s = states.get(id);
  if (!s) {
    if (states.size > 50) for (const k of states.keys()) if (!k.startsWith("server")) states.delete(k);
    s = { skippedUntil: new Map(), quotaErrors: new Map(), lastGood: null };
    states.set(id, s);
  }
  return s;
}
let lastModel: string | null = null;

// Gemini says e.g. "Please retry in 1h15m7.3s"; other providers send nothing.
function quotaResetMs(message: string): number | null {
  // Gemini says "retry in 1m30s"; Groq says "try again in 10.7s".
  const m = message.match(/(?:retry|try again) in ((?:\d+h)?(?:\d+m)?(?:[\d.]+s)?)/i);
  if (!m || !m[1]) return null;
  const part = (unit: string) => Number(m[1].match(new RegExp(`([\\d.]+)${unit}`))?.[1] ?? 0);
  const ms = (part("h") * 3600 + part("m") * 60 + part("s")) * 1000;
  return ms > 0 ? ms : null;
}

export type ModelNote = (text: string) => void;

// Per-minute limits (Groq's free tier: 8,000 tokens per minute) clear within
// seconds; waiting beats failing the run. Daily quotas are not waited out.
const SHORT_WAIT_MS = 60_000;
const MAX_SHORT_WAITS = 6;

async function withFallback<T>(
  call: (client: OpenAI, model: string, timeout: number) => Promise<T>,
  note?: ModelNote,
): Promise<T> {
  for (let waits = 0; ; waits++) {
    try {
      return await tryKeys(call, note);
    } catch (error) {
      const soonest =
        Math.min(...keySlots().flatMap((slot) => modelChain().map((m) => fallbackState(slot).skippedUntil.get(m) ?? 0))) - Date.now();
      if (!(error instanceof LLMError) || error.kind !== "rate" || waits >= MAX_SHORT_WAITS || soonest <= 0 || soonest > SHORT_WAIT_MS) {
        throw error;
      }
      // Console only: scripts/eval.mts counts every note as a model call.
      console.warn(`[llm] per-minute limit, waiting ${Math.ceil(soonest / 1000)}s`);
      await new Promise((r) => setTimeout(r, soonest + 250));
    }
  }
}

// The next server key is used only once every model on the current one is out
// of quota. A busy model is a passing spike, not a reason to spend another
// key's quota; auth and other errors are not retried on another key either.
async function tryKeys<T>(
  call: (client: OpenAI, model: string, timeout: number) => Promise<T>,
  note?: ModelNote,
): Promise<T> {
  // Always use the key whose best available model ranks highest, so a second
  // key's 3.5-flash is used before the first key drops to a weaker model.
  // After a quota error the keys are ranked again.
  const all = keySlots();
  let lastError: unknown = null;
  for (let attempt = 0; attempt < all.length * modelChain().length + 1; attempt++) {
    const now = Date.now();
    const ranked = all
      .map((slot, i) => ({ slot, i, rank: bestRank(slot, now) }))
      .filter((x) => Number.isFinite(x.rank))
      .sort((a, b) => a.rank - b.rank || a.i - b.i);
    // Nothing left: let the first key report why (quota message or busy).
    const slot = ranked[0]?.slot ?? (lastError ? null : all[0]);
    if (!slot) throw lastError;
    try {
      return await tryChain(slot, call, note, all.length > 1);
    } catch (error) {
      const exhausted = error instanceof LLMError && error.kind === "rate";
      if (!exhausted || all.length === 1) throw error;
      lastError = error;
      console.warn("[llm] quota reached on one key, re-ranking keys");
    }
  }
  throw lastError ?? new LLMError("config", "No API key is set.");
}

// "Busy" means the model itself is overloaded, whichever key asks, so a busy
// cooldown on one server key applies to all of them. Quota stays per key.
function busyOnServer(model: string, now: number): boolean {
  return keySlots().some((slot) => {
    if (!slot.id.startsWith("server")) return false;
    const s = fallbackState(slot);
    return (s.skippedUntil.get(model) ?? 0) > now && !s.quotaErrors.has(model);
  });
}

function available(slot: KeySlot, model: string, now: number): boolean {
  if ((fallbackState(slot).skippedUntil.get(model) ?? 0) > now) return false;
  return !(slot.id.startsWith("server") && busyOnServer(model, now));
}

function bestRank(slot: KeySlot, now: number): number {
  const i = modelChain().findIndex((m) => available(slot, m, now));
  return i < 0 ? Number.POSITIVE_INFINITY : i;
}

async function tryChain<T>(
  slot: KeySlot,
  call: (client: OpenAI, model: string, timeout: number) => Promise<T>,
  note?: ModelNote,
  // With several keys, stop at the first quota error so the keys are ranked again.
  stopOnQuota = false,
): Promise<T> {
  const client = openaiClient(slot);
  const state = fallbackState(slot);
  const { skippedUntil, quotaErrors } = state;
  const chain = modelChain();
  const now = Date.now();
  const healthy = chain.filter((m) => available(slot, m, now));
  const sticky = state.lastGood && now - state.lastGood.at < STICKY_MS ? state.lastGood.model : null;
  const order = [
    ...(sticky && healthy.includes(sticky) ? [sticky] : []),
    ...healthy.filter((m) => m !== sticky),
  ];
  let lastError: LLMError | null = null;
  for (const [i, model] of order.entries()) {
    const timeout = i === order.length - 1 ? LAST_RESORT_TIMEOUT_MS : TIMEOUT_MS;
    try {
      const result = await call(client, model, timeout);
      lastModel = model;
      state.lastGood = { model, at: Date.now() };
      return result;
    } catch (error) {
      try {
        mapOpenAIError(error);
      } catch (mapped) {
        if (mapped instanceof LLMError && (mapped.kind === "busy" || mapped.kind === "rate")) {
          const reset = mapped.kind === "rate" ? quotaResetMs(mapped.message) : null;
          const until = Date.now() + (reset ?? BUSY_SKIP_MS);
          // Older in-flight requests must not erase or shorten a newer block.
          if (until >= (skippedUntil.get(model) ?? 0)) {
            skippedUntil.set(model, until);
            if (mapped.kind === "rate") quotaErrors.set(model, mapped.message);
            else quotaErrors.delete(model);
          }
          const why = reset ? "out of free quota" : mapped.kind === "rate" ? "rate limited" : "busy";
          console.warn(`[llm] ${model} ${why}, trying next model`);
          if (i < order.length - 1) note?.(`${model} is ${why}, switching to ${order[i + 1]}`);
          lastError = mapped;
          if (stopOnQuota && mapped.kind === "rate") throw mapped;
          continue;
        }
        throw mapped;
      }
    }
  }
  // A request must not bypass a cooldown by retrying blocked models as a last resort.
  const quotaMessage = chain.map((model) => (skippedUntil.get(model) ?? 0) > Date.now() ? quotaErrors.get(model) : undefined).find(Boolean);
  if (quotaMessage) throw new LLMError("rate", quotaMessage);
  throw lastError ?? new LLMError("busy", "All models are temporarily unavailable.");
}

function mapOpenAIError(error: unknown): never {
  if (error instanceof LLMError) throw error;
  if (error instanceof OpenAI.AuthenticationError || error instanceof OpenAI.PermissionDeniedError) {
    throw new LLMError("auth", error.message);
  }
  // Gemini answers a bad or expired key with 400 INVALID_ARGUMENT, not 401.
  if (error instanceof OpenAI.BadRequestError && /valid API key|API key not valid|API key expired/i.test(error.message)) {
    throw new LLMError("auth", error.message);
  }
  if (error instanceof OpenAI.RateLimitError) throw new LLMError("rate", error.message);
  // Timeouts, dropped connections and 5xx all mean "try the next model".
  if (error instanceof OpenAI.APIConnectionError || error instanceof OpenAI.InternalServerError) {
    throw new LLMError("busy", error.message);
  }
  if (error instanceof OpenAI.APIError) throw new LLMError("upstream", `${error.status} ${error.message}`);
  throw error;
}

// Latency experiment (docs/roadmap.md P11): lower the model's thinking level.
const REASONING_EFFORT = process.env.EXP_REASONING_EFFORT as "low" | "medium" | "high" | undefined;

// One turn of a tool-calling conversation. The agent loop lives in lib/agent.ts.
export async function chatWithTools(
  messages: OpenAI.ChatCompletionMessageParam[],
  tools: OpenAI.ChatCompletionTool[],
  note?: ModelNote,
): Promise<OpenAI.ChatCompletionMessage> {
  if (PROVIDER === "claude") {
    throw new LLMError("config", "Agent mode currently runs on OpenAI-compatible providers (gemini, glm, groq).");
  }
  return withFallback(async (client, model, timeout) => {
    const res = await client.chat.completions.create(
      { model, messages, tools, tool_choice: "auto", ...(REASONING_EFFORT ? { reasoning_effort: REASONING_EFFORT } : {}) },
      { timeout },
    );
    const message = res.choices[0]?.message;
    if (!message) throw new LLMError("invalid", "Empty response.");
    return message;
  }, note);
}

// Streaming variant: text arrives through onText as it's generated, so the
// final playlist can be shown song by song. Gemini doesn't stream tool-call
// arguments (a whole call arrives in one chunk), which is why the playlist is
// written as text rather than as a tool call. The assembled message keeps every
// field of each tool call, including Gemini's thought signatures.
export async function streamWithTools(
  messages: OpenAI.ChatCompletionMessageParam[],
  tools: OpenAI.ChatCompletionTool[],
  opts: { onText: (chunk: string) => void; toolChoice?: "auto" | "none"; note?: ModelNote },
): Promise<OpenAI.ChatCompletionMessage> {
  if (PROVIDER === "claude") {
    throw new LLMError("config", "Agent mode currently runs on OpenAI-compatible providers (gemini, glm, groq).");
  }
  return withFallback(async (client, model, timeout) => {
    const stream = await client.chat.completions.create(
      {
        model,
        messages,
        tools,
        tool_choice: opts.toolChoice ?? "auto",
        stream: true,
        ...(REASONING_EFFORT ? { reasoning_effort: REASONING_EFFORT } : {}),
      },
      { timeout },
    );
    let content = "";
    const calls: Record<string, unknown>[] = [];
    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta as
        | (OpenAI.ChatCompletionChunk.Choice.Delta & { tool_calls?: (Record<string, unknown> & { index?: number })[] })
        | undefined;
      if (!delta) continue;
      if (delta.content) {
        content += delta.content;
        opts.onText(delta.content);
      }
      for (const part of delta.tool_calls ?? []) {
        // Gemini sends each parallel call whole, in its own chunk, without an
        // `index`; OpenAI streams one call in pieces under the same index.
        // So: match by index, else by id; a chunk with neither continues the last call.
        let at = typeof part.index === "number" ? part.index : calls.findIndex((c) => c.id === part.id);
        if (at < 0) at = part.id ? calls.length : Math.max(0, calls.length - 1);
        const prev = (calls[at] ??= {}) as Record<string, unknown> & { function?: { name?: string; arguments?: string } };
        const fn = part.function as { name?: string; arguments?: string } | undefined;
        Object.assign(prev, part, {
          function: {
            name: fn?.name ?? prev.function?.name,
            arguments: (prev.function?.arguments ?? "") + (fn?.arguments ?? ""),
          },
        });
        delete prev.index;
      }
    }
    // Only fields Gemini accepts on the way back: a null `refusal` is rejected.
    return {
      role: "assistant",
      content: content || (calls.length ? null : ""),
      ...(calls.length ? { tool_calls: calls as unknown as OpenAI.ChatCompletionMessageToolCall[] } : {}),
    } as OpenAI.ChatCompletionMessage;
  }, opts.note);
}

// Free-tier models don't all support strict JSON schemas, so we ask for a JSON
// object, show the schema in the prompt, and validate with zod ourselves.
function extractJSON(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("no JSON object found");
  return JSON.parse(body.slice(start, end + 1));
}

async function viaOpenAICompatible<S extends z.ZodType>(opts: {
  schema: S;
  system: string;
  user: string;
  maxTokens: number;
}): Promise<z.infer<S>> {
  const schemaText = JSON.stringify(z.toJSONSchema(opts.schema));
  const messages: OpenAI.ChatCompletionMessageParam[] = [
    {
      role: "system",
      content: `${opts.system}\n\nRespond with a single JSON object that matches this JSON Schema, and nothing else:\n${schemaText}`,
    },
    { role: "user", content: opts.user },
  ];

  // One retry: feed the validation error back so the model can fix its output.
  for (let attempt = 0; attempt < 2; attempt++) {
    // One long JSON answer, so every model gets the full timeout here.
    const text = await withFallback(async (client, model) => {
      const res = await client.chat.completions.create(
        { model, max_tokens: opts.maxTokens, response_format: { type: "json_object" }, messages },
        { timeout: LAST_RESORT_TIMEOUT_MS },
      );
      return res.choices[0]?.message?.content ?? "";
    });

    let problem: string;
    try {
      const parsed = opts.schema.safeParse(extractJSON(text));
      if (parsed.success) return parsed.data;
      problem = z.prettifyError(parsed.error);
    } catch (e) {
      problem = e instanceof Error ? e.message : "invalid JSON";
    }
    messages.push(
      { role: "assistant", content: text },
      { role: "user", content: `That output was invalid:\n${problem}\nReturn the corrected JSON object only.` },
    );
  }
  throw new LLMError("invalid", "Model output didn't match the schema after a retry.");
}
