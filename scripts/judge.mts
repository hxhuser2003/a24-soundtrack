// M6 (roadmap P6): an LLM judge that scores how well an artist fits a film's
// vibe, 1-5. It must come from a different model family than the recommender
// (Gemini), so it can't simply agree with itself: Gemma by default, through the
// same free key; JUDGE_PRESET=glm|groq switches to those providers.
//
//   npx tsx --env-file=.env.local scripts/judge.mts --calibrate
//       Score each vibe-dev item's real answer artists against artists taken
//       from other items' answers, and report AUC. Keep the judge only if
//       AUC >= 0.7 (bar set before looking; docs/evaluation.md).
//   npx tsx --env-file=.env.local scripts/judge.mts --score evals/results/<run>.json
//       Mean judge score of each run's picks; writes it back as metrics.judgeScore.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import OpenAI from "openai";
import { FILM_BY_ID } from "../lib/films";

const PRESETS: Record<string, { baseURL: string; model: string; keyEnv: string }> = {
  gemma: { baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/", model: "gemma-4-31b-it", keyEnv: "GEMINI_API_KEY" },
  glm: { baseURL: "https://open.bigmodel.cn/api/paas/v4/", model: "glm-4.7-flash", keyEnv: "GLM_API_KEY" },
  groq: { baseURL: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-120b", keyEnv: "GROQ_API_KEY" },
};
const preset = PRESETS[process.env.JUDGE_PRESET ?? "gemma"];
const client = new OpenAI({ baseURL: preset.baseURL, apiKey: process.env[preset.keyEnv] ?? "", maxRetries: 0, timeout: 90_000 });
const AUC_BAR = 0.7;

type Item = { id: string; film_ids: string[]; request?: string; artists: string[]; split: string };
type External = { id: string; title: string; year: number };
const vibe = JSON.parse(readFileSync("evals/vibe/vibe_set.json", "utf8")) as { items: Item[]; external_films: External[] };
const external = new Map(vibe.external_films.map((f) => [f.id, f]));

function filmLine(id: string): string {
  const f = FILM_BY_ID.get(id);
  if (!f) {
    const e = external.get(id);
    return e ? `${e.title} (${e.year})` : id;
  }
  return `${f.title} (${f.year})${f.themes ? `: ${f.themes}` : ""}`;
}

// One call per item: the judge scores a shuffled list of artists, so the
// real answers and the decoys are judged side by side under the same prompt.
async function judge(filmIds: string[], artists: string[]): Promise<Map<string, number>> {
  const prompt = `You judge music recommendations for film fans. The films:
${filmIds.map((id) => `- ${filmLine(id)}`).join("\n")}

For each artist below, rate 1-5 how well their music fits these films' vibe: the mood, themes and look, and the taste of the films' young fans. Not whether they appear on the soundtrack.
5 = a fan of these films would say "exactly this", 3 = plausible, 1 = wrong mood.
Artists:
${artists.map((a) => `- ${a}`).join("\n")}

Reply with JSON only: {"scores": {"<artist>": <1-5>, ...}} covering every artist, names exactly as given.`;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await client.chat.completions.create({
        model: preset.model,
        messages: [{ role: "user", content: prompt }],
        temperature: 0,
      });
      const text = (res.choices[0]?.message?.content ?? "").replace(/<thought>[\s\S]*?<\/thought>/g, "");
      const json = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as { scores: Record<string, unknown> };
      return new Map(Object.entries(json.scores)
        .filter((entry): entry is [string, number] => typeof entry[1] === "number" && Number.isFinite(entry[1]) && entry[1] >= 1 && entry[1] <= 5)
        .map(([a, s]) => [a.toLowerCase(), s]));
    } catch (e) {
      if (e instanceof OpenAI.RateLimitError) throw e;
      console.error(`  judge retry ${attempt + 1}: ${e instanceof Error ? e.message.slice(0, 120) : e}`);
      await new Promise((r) => setTimeout(r, 15_000 * (attempt + 1)));
    }
  }
  return new Map();
}

// Seeded shuffle so a calibration run can be repeated exactly.
function shuffle<T>(xs: T[], seed: number): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    const j = seed % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// AUC: chance a random real answer outscores a random decoy (ties count half).
function auc(pos: number[], neg: number[]): number {
  let wins = 0;
  for (const p of pos) for (const n of neg) wins += p > n ? 1 : p === n ? 0.5 : 0;
  return pos.length && neg.length ? wins / (pos.length * neg.length) : NaN;
}

async function calibrate() {
  const dev = vibe.items.filter((i) => i.split === "dev");
  const pos: number[] = [];
  const neg: number[] = [];
  const perItem: { id: string; auc: number; expected: number; received: number }[] = [];
  let complete = dev.length > 0;
  let stoppedReason: string | null = null;
  const date = new Date().toISOString().slice(0, 10);
  const path = `evals/results/${date}-judge-calibration.json`;
  mkdirSync("evals/results", { recursive: true });
  function save(final = false) {
    const ready = final && complete && perItem.length === dev.length;
    const overall = auc(pos, neg);
    writeFileSync(`${path}.tmp`, JSON.stringify({ model: preset.model, auc: overall, bar: AUC_BAR, keep: ready && overall >= AUC_BAR, complete: ready, stoppedReason, pos, neg, perItem }, null, 1));
    renameSync(`${path}.tmp`, path);
  }
  for (const [n, item] of dev.entries()) {
    const own = new Set(item.artists.map((a) => a.toLowerCase()));
    const real = shuffle(item.artists, n + 1).slice(0, 8);
    // Decoys: real answers for *other* films, so they are plausible artists, just for a different vibe.
    const pool = [...new Set(dev.filter((o) => o.id !== item.id).flatMap((o) => o.artists))].filter(
      (a) => !own.has(a.toLowerCase()),
    );
    const decoys = shuffle(pool, n + 101).slice(0, real.length);
    let scores: Map<string, number>;
    try {
      scores = await judge(item.film_ids, shuffle([...real, ...decoys], n + 7));
    } catch (e) {
      complete = false;
      stoppedReason = e instanceof Error ? e.message : String(e);
      console.log("Stopping calibration after quota exhaustion; completed items are saved locally.");
      save();
      break;
    }
    const p = real.map((a) => scores.get(a.toLowerCase())).filter((s): s is number => Number.isFinite(s) && s! >= 1 && s! <= 5);
    const q = decoys.map((a) => scores.get(a.toLowerCase())).filter((s): s is number => Number.isFinite(s) && s! >= 1 && s! <= 5);
    pos.push(...p);
    neg.push(...q);
    const expected = real.length + decoys.length;
    const received = p.length + q.length;
    complete &&= real.length > 0 && decoys.length > 0 && received === expected;
    perItem.push({ id: item.id, auc: auc(p, q), expected, received });
    save();
    console.log(`${item.id.padEnd(40)} real ${mean(p).toFixed(2)}  decoy ${mean(q).toFixed(2)}  AUC ${auc(p, q).toFixed(2)}`);
  }
  const overall = auc(pos, neg);
  console.log(`\nJudge ${preset.model}: AUC ${overall.toFixed(3)} on ${pos.length} real vs ${neg.length} decoy scores`);
  const keep = complete && overall >= AUC_BAR;
  console.log(!complete ? "INCOMPLETE: calibration cannot qualify the judge" : keep ? `KEEP (>= ${AUC_BAR})` : `DROP (< ${AUC_BAR}): the judge can't tell real answers from decoys well enough`);
  save(true);
}

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
}

async function score(path: string) {
  const run = JSON.parse(readFileSync(path, "utf8")) as {
    summary?: { targetTracks?: number };
    results: { id: string; error?: string | null; picks: { artist: string }[]; metrics: Record<string, unknown> | null }[];
    judge?: { model: string; meanScore: number | null; complete: boolean; expectedItems: number; scoredItems: number };
  };
  const byId = new Map(vibe.items.map((i) => [i.id, i]));
  // A run records the playlist length it was generated for. Older runs predate
  // the field and were all fifteen-track runs.
  const target = run.summary?.targetTracks ?? 15;
  const eligible = run.results.filter((r) => byId.has(r.id) && !r.error && r.metrics && r.picks.length === target);
  const all: number[] = [];
  for (const r of run.results) if (r.metrics) r.metrics.judgeScore = null;
  function save() {
    run.judge = { model: preset.model, meanScore: all.length ? mean(all) : null, complete: eligible.length > 0 && all.length === eligible.length, expectedItems: eligible.length, scoredItems: all.length };
    writeFileSync(`${path}.tmp`, JSON.stringify(run, null, 1));
    renameSync(`${path}.tmp`, path);
  }
  save();
  for (const r of eligible) {
    const item = byId.get(r.id)!;
    const artists = [...new Set(r.picks.map((p) => p.artist))];
    const scores = await judge(item.film_ids, artists);
    const values = r.picks.map((p) => scores.get(p.artist.toLowerCase()));
    const complete = values.every((v): v is number => typeof v === "number" && Number.isFinite(v) && v >= 1 && v <= 5);
    r.metrics!.judgeScore = complete ? mean(values as number[]) : null;
    if (complete) all.push(mean(values as number[]));
    save();
    console.log(`${r.id.padEnd(40)} judge ${complete ? mean(values as number[]).toFixed(2) : "INCOMPLETE"}`);
  }
  console.log(`\nMean judge score ${all.length ? mean(all).toFixed(2) : "unavailable"} / 5 (${preset.model}; ${all.length}/${eligible.length} complete items)`);
}

const args = process.argv.slice(2);
if (args[0] === "--calibrate") await calibrate();
else if (args[0] === "--score" && args[1]) await score(args[1]);
else console.log("Usage: judge.mts --calibrate | --score evals/results/<run>.json");
