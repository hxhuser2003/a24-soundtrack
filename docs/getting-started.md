# Getting started

This guide takes you from nothing to a running copy of Afterimage on your own computer. It takes about 10 minutes. You don't need to know the codebase.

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

## 4. Add your Gemini API key

1. Go to [Google AI Studio](https://aistudio.google.com/apikey), sign in with a Google account, and click **Create API key**. Copy the key (it usually starts with `AIza` or `AQ.`).
2. Make your own settings file from the example:

   ```bash
   cp .env.example .env.local
   ```

   On Windows (Command Prompt), use `copy .env.example .env.local`.
3. Open `.env.local` in any text editor and paste your key after the equals sign:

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
4. **Your playlist:** 15 songs, each with a short reason and a label for where it came from (themes, look, your answers, score, or bridge).
   - The round play button plays a 30-second preview.
   - **Save card** downloads a 9:16 image of your result.
   - **New playlist, same picks** runs the agent again.
   - **How the agent built this** shows every step it took.

The same picks and answers within 24 hours replay the saved result instantly, without using your quota.

## 7. Free quota and your own key

The free Gemini tier allows about 20 requests per model per day, and one run uses 5 to 6. The app tries five Gemini models in turn, so one key gives roughly 15 to 20 runs a day.

**More runs per day:** create a second free key in a different Google Cloud project (quota is counted per project, so a second key in the same project doesn't help) and add it as `GEMINI_API_KEY_2=` in `.env.local`. The server switches to it only when every model on the first key is out of quota. Up to `GEMINI_API_KEY_5` is read.

When the server's key runs out (or one visitor makes more than 30 runs in a day), the page shows a **Use your own Gemini API key** box. A visitor can paste their own free key there and the run starts again on their quota. That key:

- is saved only in the visitor's browser (localStorage), with a **Forget my key** button;
- is sent to the server only to call Gemini for that run, and is never stored or logged (the server keeps only a short hash of it, to remember which models are out of quota for that key).

Anyone can also open this box from the small **Use your own Gemini key** link on the questions page.

## 8. If something goes wrong

| What you see | What to do |
|---|---|
| `command not found: npm` or `node` | Install Node.js (step 1), then open a new terminal. |
| "Server isn't set up yet" or the own-key box appears on the first run | `GEMINI_API_KEY` is missing in `.env.local`. Add it, then stop and restart `npm run dev`. The server only reads `.env.local` when it starts. |
| "That Gemini API key was rejected" | The key was copied wrong or deleted. Make a new one in AI Studio. |
| "Free quota is used up" | Wait for the daily reset (midnight Pacific time), or use another key. |
| "The model is overloaded" | Free models get busy at peak times. Try again in a minute. |
| Calls fail with a 404 | Google retired a model name. Set `LLM_MODEL` in `.env.local` to current names from AI Studio, comma-separated. |
| `Port 3000 is in use, trying 3001 instead` | Another program uses that port. Open the address the terminal prints (for example <http://localhost:3001>). |
| Network or certificate errors on a school or company network | The network may block or inspect HTTPS. Try another network. |

## 9. Optional extras

**Use a different model provider.** Set `LLM_PROVIDER` in `.env.local` to `glm`, `glm-intl` or `groq` and add that provider's key (see `.env.example` and the Providers table in the [README](../README.md)). The "use your own key" box only works with Gemini.

**Compare with the no-tools baseline.** Open <http://localhost:3000/?mode=baseline>. It asks the model for songs from memory in one call, then checks them against the iTunes catalog.

**Run the production build.**

```bash
npm run build
npm start
```

**Put it online.** The simplest route is [Vercel](https://vercel.com): import the GitHub repository, add `GEMINI_API_KEY` under *Environment Variables*, and deploy. Note that the rate limiter and result cache live in server memory, so on serverless hosting they reset often; see "Before going public" in the [README](../README.md).

**Evaluation scripts.** `scripts/eval.mts` and `scripts/judge.mts` need the collected fan-playlist data in `evals/`, which stays local and is not in the repository (see the datasheets). A fresh clone can run the website but not the vibe benchmark.

## Where to read next

- [System card](system-card.md): what it does, how well, and its limits.
- [Design](design.md): how the pieces fit together.
- [Evaluation](evaluation.md): how quality is measured.
