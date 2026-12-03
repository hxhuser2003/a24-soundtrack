# Afterimage

Pick five A24 titles and hear the music they leave behind: a 10-song playlist built from what the films are about and how they look, not just from their soundtracks. Every song is a real track from the Deezer catalog, each comes with a one-line reason, and you can watch the agent work while it builds the list. Unofficial fan project.

This guide takes you from nothing to your first playlist in about 10 minutes. You don't need to know the codebase.

## 1. What you need

| Thing | Why | How to check |
|---|---|---|
| **Git** | To download the code | `git --version` |
| **Node.js 20 or newer** (18.18+ also works) | Runs the website | `node -v` |
| **A free Gemini API key** | The recommender is a Gemini model | Get one in step 4 |

If `node -v` fails or shows an old version, install the LTS version from [nodejs.org](https://nodejs.org). npm comes with it.

No paid account is needed. The Gemini key is free, and the music catalog (Deezer) needs no key at all.

## 2. Download the code

```bash
git clone https://github.com/hxhuser2003/a24-soundtrack.git
cd a24-soundtrack
```

## 3. Install the packages

```bash
npm install
```

This takes a minute or two and creates a `node_modules` folder.

## 4. Add a Gemini API key

API keys are never committed to this repository, so the server needs one in a local file.

**If the project owner sent you a key** (privately, not through GitHub), use it here. When its free quota runs out, the page shows a **Use your own Gemini API key** box: paste your own key there and the run starts again on your quota (see step 7). You don't need your own key until then.

**Otherwise, use your own key.** Any Gemini API key works. A free-tier key is enough, and it's what we recommend.

To get a free key: go to [Google AI Studio](https://aistudio.google.com/apikey), sign in with a Google account, and click **Create API key**. Copy the key (it usually starts with `AIza` or `AQ.`).

Then:

1. Make your own settings file from the example:

   ```bash
   cp .env.example .env.local
   ```

   On Windows (Command Prompt), use `copy .env.example .env.local`.
2. Open `.env.local` in any text editor and paste the key after the equals sign:

   ```
   GEMINI_API_KEY=...your key...
   ```

`.env.local` is ignored by Git, so your key never gets committed. Don't put the key in any other file.

## 5. Start the website

```bash
npm run dev
```

When the terminal shows `Ready`, open <http://localhost:3000> in your browser.

To stop it, press `Ctrl + C` in the terminal.

## 6. Use it

1. **Pick five A24 titles.** Use the search box to find them. Click a picked title again to unpick it. Then click **Next**.
2. **Answer two optional questions:** when you usually listen, and a song you've had on repeat. You can skip both.
3. Click **Develop**. The agent's steps show up live ("Pulling the Moonlight soundtrack", "Looking up ..."). A run usually takes 20 to 90 seconds.
4. **Your playlist:** 10 songs, each with a short reason and a label for where it came from (themes, look, your answers, score, or bridge).
   - The round play button plays a 30-second preview.
   - **Save card** downloads a 9:16 image of your result.
   - **New playlist, same picks** runs the agent again.
   - **How the agent built this** shows every step it took.

The same picks and answers within 24 hours replay the saved result instantly, without using your quota.

## 7. Free quota

The free Gemini tier allows about 20 requests per model per day. One run uses 2 to 4 requests, and the app tries five Gemini models in turn, so one key gives a few dozen runs a day. Quota resets at midnight Pacific time.

**More runs per day:** create a second free key in a *different* Google Cloud project (quota is counted per project) and add it to `.env.local` as `GEMINI_API_KEY_2=`. When a model runs out of quota on one key, the server uses the key that still has the better model. Up to `GEMINI_API_KEY_5` is read.

**Visitors' own keys:** when the server's keys run out (or one visitor makes more than 30 runs in a day), the page shows a **Use your own Gemini API key** box. A visitor can paste their own free key and the run starts again on their quota. That key is saved only in their browser, with a **Forget my key** button. It is sent to the server only to call Gemini for that run, and is never stored or logged; the server keeps only a short hash of it to track which models are out of quota. Anyone can also open this box at any time from the **Use your own Gemini key** link at the top right of every page; a key saved there is used from the next run on.

## 8. If something goes wrong

| What you see | What to do |
|---|---|
| `command not found: npm` or `node` | Install Node.js (step 1), then open a new terminal. |
| "Server isn't set up yet" or the own-key box appears on the first run | `GEMINI_API_KEY` is missing in `.env.local`. Add it, then stop and restart `npm run dev`. The server only reads `.env.local` when it starts. |
| "That Gemini API key was rejected" | The key was copied wrong or deleted. Make a new one in AI Studio. |
| "Free quota is used up" | Wait for the daily reset (midnight Pacific time), or add another key. |
| "The model is overloaded" or a run is slow | Free models get busy at peak times. The app falls back to smaller models; try again in a minute. |
| Calls fail with a 404 | Google retired a model name. Set `LLM_MODEL` in `.env.local` to current names from AI Studio, comma-separated. |
| `Port 3000 is in use, trying 3001 instead` | Another program uses that port. Open the address the terminal prints. |
| Every model shows as busy, or "Connection error" | Node can't verify HTTPS certificates on this machine or network. On macOS with Homebrew, start with `NODE_EXTRA_CA_CERTS=/opt/homebrew/etc/openssl@3/cert.pem npm run dev`, or try another network. Never turn off certificate checks. |

## How it works

The page talks to a tool-calling agent (`app/api/agent/route.ts` → `lib/agent.ts`) and streams its progress live.

These screenshots come from one real run on November 25, 2026, not from a cached result. They show the earlier 15-song version; screenshots of the current 10-song version will replace them. The picks were Aftersun, Eighth Grade, Lady Bird, Minari and Past Lives.

**Pick five titles.**

![Picking five A24 titles from the grid](docs/screenshots/1-pick.jpg)

**Watch the agent work.** Soundtracks load first, then each catalog lookup shows up live. When a model is busy, the switch to the next one shows up too.

![The agent's live steps: soundtrack pulls, catalog lookups and model switches](docs/screenshots/2-agent-steps.jpg)

**Get the playlist.** On the left is the taste card. On the right, each song has a reason and a label for where it came from. The fourth slider on the card was "Nostalgic ↔ Now" at the time; it is now "Intimate ↔ Epic".

![The result: taste card on the left, songs with reasons and source labels on the right](docs/screenshots/3-playlist.jpg)

1. **Soundtracks first.** The five titles' soundtracks are fetched before the first model call.
2. **Search.** The model asks the Deezer catalog (`lib/tools.ts`) for the songs it has in mind:
   - `search_tracks` confirms a specific song;
   - `related_artists` finds "fans of X also play Y" neighbours;
   - `artist_top_tracks` returns an artist's most-played songs.

   By default it requests all its catalog searches together in one turn, then writes (plan/execute; set `EXP_PLAN_EXECUTE=0` to turn this off). Guided lyrics gets a tool turn before writing, within the existing four-round budget.
3. **Check lyrical themes.** By default the model is asked to query up to three vocal theme candidates in parallel. Full title/artist matches return short excerpts; missing results never establish lyrical meaning. Set `EXP_LYRICS=0` to opt out.
4. **Listening moment.** If you pick one of the six moments (commuting, 3 a.m., running, working, driving at night, cooking), the model gets soft guidance for it, such as a steady beat for running. It is a preference, not a measured BPM. Set `EXP_SCENE_GUIDANCE=0` to send the label alone.
5. **Grounded choice.** Every track a tool returns gets an id, and the final picks may only use those ids. The code enforces this, so the app can't recommend a song that doesn't exist.
6. **Rules in code.** At most two songs per artist, no duplicates. A reason that names a film you didn't pick, or invents your answers, is sent back for a fix or removed (`lib/reasons.ts`).
7. **Streaming UI.** The page shows each step live. The result has 10 tracks with previews, a 9:16 card you can save, and the full trace.

`/?mode=baseline` is a comparison mode: one model call names songs from memory, then each is checked against the iTunes catalog.

### Model providers

`lib/llm.ts` picks the provider from `LLM_PROVIDER`. Each provider has a fallback chain: when a model is overloaded or out of quota, the next one is tried.

| `LLM_PROVIDER` | Key env var | Model chain |
|---|---|---|
| `gemini` (default) | `GEMINI_API_KEY` (+ optional `_2` to `_5`) | `gemini-3.8-flash` → `3.6-flash` → `3.5-flash` → `3-flash-preview` → `3.5-flash-lite` |
| `glm` / `glm-intl` | `ZHIPU_API_KEY` | `glm-4.7-flash` |
| `groq` | `GROQ_API_KEY` | `openai/gpt-oss-120b` |
| `claude` | `ANTHROPIC_API_KEY` | `claude-opus-5-5` (baseline route only) |

The "use your own key" box only works with Gemini.

## Evaluation

Quality is measured against a frozen set of real fan playlists for A24 titles (12 development / 9 held-out items): does the playlist name artists real fans picked (Hit@K, where K is the playlist length: 10 since December 3; earlier runs used 15)? Latency, artist coverage and hallucination are tracked as guardrails. The fan data stays local and is not in this repository, so a fresh clone can run the website but not the benchmark. See [evaluation.md](docs/evaluation.md) for the design and [the experiment log](docs/experiment-log.md) for results.

## Documentation

| Document | What it's for |
|---|---|
| [docs/system-card.md](docs/system-card.md) | One-page overview: what it does, how well, limitations. **Start here** |
| [docs/design.md](docs/design.md) | System design: goals, architecture, alternatives |
| [docs/model-card.md](docs/model-card.md) | The recommender: models, prompt and rules, intended use, caveats |
| [docs/evaluation.md](docs/evaluation.md) | Evaluation design: metrics, related work, ground-truth data |
| [docs/experiment-log.md](docs/experiment-log.md) | Lab notebook: what was tried and measured, in order |
| [docs/dev-status.md](docs/dev-status.md) | Detailed development snapshots and eval commands |
| [docs/adr/](docs/adr/) | Architecture decision records |
| [docs/roadmap.md](docs/roadmap.md) | Decided but not yet done |
| [CHANGELOG.md](CHANGELOG.md) | What changed |
| [docs/references.md](docs/references.md) | Papers, projects and data sources |

## Before putting it online

- The rate limiter and result cache live in server memory (30 runs per day per IP). On serverless hosting they reset often; use a shared store such as Upstash for a public deployment.
- To deploy on [Vercel](https://vercel.com), import the repository and add `GEMINI_API_KEY` and optionally `GEMINI_API_KEY_2` under *Environment Variables*.
