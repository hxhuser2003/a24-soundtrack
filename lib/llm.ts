// One entry point for "ask a model, get validated JSON back", whichever
// provider is configured. Claude goes through the Anthropic SDK; everything
// else goes through the OpenAI-compatible chat API that Gemini, GLM and Groq
// all expose.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import OpenAI from "openai";
import * as z from "zod/v4";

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
    models: ["openai/gpt-oss-120b"],
    keyEnv: "GROQ_API_KEY",
  },
};

const PROVIDER = (process.env.LLM_PROVIDER ?? "gemini").toLowerCase();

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

let openai: OpenAI | null = null;

function openaiClient(): OpenAI {
  const preset = PRESETS[PROVIDER];
  const baseURL = process.env.LLM_BASE_URL ?? preset?.baseURL;
  const apiKey = process.env.LLM_API_KEY ?? (preset ? process.env[preset.keyEnv] : undefined);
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
  openai ??= new OpenAI({ baseURL, apiKey, maxRetries: 0 });
  return openai;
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
type FallbackState = { skippedUntil: Map<string, number>; lastGood: { model: string; at: number } | null };
const state = ((globalThis as { __llmFallback?: FallbackState }).__llmFallback ??= {
  skippedUntil: new Map(),
  lastGood: null,
});
state.lastGood ??= null; // state created by an older version of this module
const skippedUntil = state.skippedUntil;
let lastModel: string | null = null;

// Gemini says e.g. "Please retry in 1h15m7.3s"; other providers send nothing.
function quotaResetMs(message: string): number | null {
  const m = message.match(/retry in ((?:\d+h)?(?:\d+m)?(?:[\d.]+s)?)/i);
  if (!m || !m[1]) return null;
  const part = (unit: string) => Number(m[1].match(new RegExp(`([\\d.]+)${unit}`))?.[1] ?? 0);
  const ms = (part("h") * 3600 + part("m") * 60 + part("s")) * 1000;
  return ms > 0 ? ms : null;
}

export type ModelNote = (text: string) => void;

async function withFallback<T>(
  call: (client: OpenAI, model: string, timeout: number) => Promise<T>,
  note?: ModelNote,
): Promise<T> {
  const client = openaiClient();
  const chain = modelChain();
  const now = Date.now();
  const healthy = chain.filter((m) => (skippedUntil.get(m) ?? 0) <= now);
  const sticky = state.lastGood && now - state.lastGood.at < STICKY_MS ? state.lastGood.model : null;
  const order = [
    ...(sticky && healthy.includes(sticky) ? [sticky] : []),
    ...healthy.filter((m) => m !== sticky),
    ...chain.filter((m) => (skippedUntil.get(m) ?? 0) > now), // last resort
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
          skippedUntil.set(model, Date.now() + (reset ?? BUSY_SKIP_MS));
          const why = reset ? "out of free quota today" : mapped.kind === "rate" ? "rate limited" : "busy";
          console.warn(`[llm] ${model} ${why}, trying next model`);
          if (i < order.length - 1) note?.(`${model} is ${why}, switching to ${order[i + 1]}`);
          lastError = mapped;
          continue;
        }
        throw mapped;
      }
    }
  }
  throw lastError ?? new LLMError("busy", "All models are busy.");
}

function mapOpenAIError(error: unknown): never {
  if (error instanceof LLMError) throw error;
  if (error instanceof OpenAI.AuthenticationError) throw new LLMError("auth", error.message);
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
