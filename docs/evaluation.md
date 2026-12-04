# Evaluation Design

## December 3 — final P7 result

The current combined product at `0f9a544` completed **9/9 ten-track playlists** and **9/9 valid judge outputs** on the final held-out film inputs. Mean exploratory film fit is **3.86/5**, scene fit **3.21/5**; generation mean/median/P90 is **37.91/33.80/114.18 seconds**. Two playlists fail the original per-item 60% post-2015 floor, despite 66.67% overall recency. This is not an all-guardrails pass or a matched baseline improvement. The same-family lite judge is uncalibrated for this task and does not inherit P6 Gemma's AUC. Scenes were assigned synthetically; each has only one or two cases. The owner skipped the proposed new twelve-item integrated development baseline. The held-out set is now consumed; preserve this final result without tuning or selective reruns. See the [aggregate P7 report](evaluations/2026-12-03-p7-final.md) for timing scope, scene breakdown, request accounting and limitations. Earlier dated sections below are historical snapshots.

How Afterimage is measured: why automatic metrics, what similar projects do, where ground-truth data comes from, and the metric framework. This is a design reference.

- System architecture: [design.md](design.md)
- What's decided but not done: [roadmap.md](roadmap.md)
- What's finished: [CHANGELOG](../CHANGELOG.md); why: [ADRs](adr/)
- What happened, in order, with numbers: [experiment-log.md](experiment-log.md)
- Full citations: [references.md](references.md)

Written 2026-10-27; split out of the original plan.md on 2026-10-29.

---

## 1. Why automatic evaluation

A real test by the project owner (Pearl, The Witch, Midsommar, Hereditary, Ex Machina; on repeat: Ethel Cain) liked **2 of 15** tracks:

- Another Ethel Cain song. Not a real win: they named her.
- Paris Paloma "Labour". A real win, and it matched on **theme** (female rage, exploited labor), not on the score.

Two conclusions:

1. **The soundtrack signal matters less than expected.** What draws this viewer is a film's aesthetic and its core: Pearl's feminism, The Witch's sense of decay. Recommendations should follow that.
2. **"Do I like it?" doesn't scale.** A demo can't depend on someone labelling every playlist. We need metrics that run automatically, so every engineering change can be measured against the same yardstick.

---

## 2. Research: how similar projects are engineered

| Project | What it does | Engineering pattern | How it's evaluated |
|---|---|---|---|
| **TalkPlay-Tools** (KAIST, NeurIPS 2025 workshop) [paper](https://arxiv.org/html/2510.01698v2) | Conversational music recommendation with LLM tool calling | LLM plans tool calls in three stages, **plan → retrieve → rerank**, over SQL filters, BM25, dense embeddings (text/audio/CF) and semantic IDs | **Hit@K** on TalkPlayData 2. Generated **synthetic** conversations because real data (CPCD, 917 conversations) was too small |
| **Text2Tracks** (Spotify, 2025) [paper](https://www.alphaxiv.org/overview/2503.24193), [code](https://github.com/mayurbhangale/Text2Tracks) | Prompt → tracks via generative retrieval | Model outputs semantic IDs, never free-text titles | Hits@10; CF-based IDs beat content-based by 48% |
| **LM-based playlist generation** (RecSys 2025) [paper](https://www.eurecom.edu/en/node/4899855) | Playlist title → tracks | Embedding clusters + fine-tuned transformer + voting | Beat RecSys 2018 baselines. **Prompt-only GPT-4o looked strong qualitatively but scored weaker quantitatively**, a warning against judging by feel |
| **CPCD** (Google, 2023) [paper](https://arxiv.org/pdf/2303.06791) | Conversational playlist curation dataset | Retrieval baselines (BM25, Contriever) | **Macro-averaged Hits@k, k = 10/20/100**; larger k is more discriminative offline |
| **Beyond Utility** (2024) [paper](https://arxiv.org/pdf/2411.00331) | Evaluating LLMs as recommenders | n/a | Defines **hallucination rate** = share of recommended items not in the catalog (normalized string match) |
| **RecSys Challenge 2018** [paper](https://export.arxiv.org/pdf/1810.01520) | Playlist continuation on Spotify's Million Playlist Dataset | n/a | **R-precision**, NDCG, clicks; best team R-precision 0.224 |
| **LLM single vs multi-agent recommender** (thesis) [repo](https://github.com/MustafaKemalV/llm-music-recommendation) | Natural-language request → playlist | RAG over pgvector; Intent → Retrieval + Personalization → Generation → **Validation agent with ≤ 2 retries** | **Jaccard consistency** of song ids between two runs of the same prompt |
| **LLM-as-a-Judge for conversational music rec** (2026) [paper](https://alphaxiv.org/abs/2607.25640v1) | Judge model scores system responses | n/a | LLM judge, a complement to ranking metrics, not a replacement |
| **LP-MusicCaps** (ISMIR 2023) [code](https://github.com/seungheondoh/lp-music-caps) | LLM-written text descriptions of music | Captions make tracks searchable by mood/theme | Caption quality metrics |

### 2.1 Deep dive: TalkPlay-Tools, the closest match

Paper: [Doh, Choi, Nam, *TalkPlay-Tools: Conversational Music Recommendation with LLM Tool Calling*](https://arxiv.org/html/2510.01698v2) (NeurIPS 2025 workshop). Code: `talkpl-ai/talkplay-tools` on GitHub.

**What it is.** One LLM (Qwen3, 4B parameters) acts as the whole recommender: it reads the conversation, decides which retrieval tools to call, in what order and with what arguments, then reranks what comes back.

**The tools** (all over one music catalog):

| Tool | What it does | When it's useful |
|---|---|---|
| SQL | Boolean filters over metadata (`sql_query`, `topk`), e.g. year, genre, artist | Hard constraints: "released after 2015", "by female artists" |
| BM25 | Keyword retrieval (`query`, `corpus_type`, `topk`) | Exact names; robust to typos |
| Dense embeddings | Text→item, item→item, user→item; embeddings from text, audio, album art and collaborative filtering | "Sounds like", mood and vibe queries |
| Semantic IDs | Generative retrieval: the model emits item codes (the Text2Tracks idea) | Grounded generation without free-text titles |

**The prompt has three stages:**
1. **Planning:** read the request, choose the tools and their arguments.
2. **Retrieval:** run the tools and merge the candidates.
3. **Reranking:** the LLM orders the candidates and writes the reply.

**Data.** Real conversational data was too thin (Google's CPCD has 917 conversations), so they built **TalkPlayData 2**, synthetic conversations generated by an LLM from real listening data.

**Results.** On zero-shot conversational recommendation, LLM + tools beat BM25 and LLM + BM25 alone (Hit@1 0.022 vs 0.018). The absolute numbers are low, because Hit@1 over a large catalog is a hard metric.

**Engineering details worth copying:**
- Cache-first tools: every tool result is cached. We already do this for Deezer.
- Separate warm-start and cold-start paths: users with history vs without. Ours is all cold-start, with five films in place of history.
- Small test indices for quick demos and development.

**How we differ, and what to take:**
- We use public catalog APIs instead of our own index, so we have no SQL filter or dense retrieval. **The gap this leaves:** we can't query "songs whose lyrics are about X" or "released after 2015". M5 (lyrics) and the release-year guardrail start to close it.
- Their stages map onto our turns: our first turn is planning plus search, the middle turns are retrieval, `finish` is rerank. Making planning an **explicit step** (state the themes and the search plan before calling tools) is a cheap prompt change worth testing.
- Their use of synthetic data justifies our synthetic personas, with the same caveat: real data stays the headline.

**Patterns worth copying:**
1. **Retrieve, then let the LLM plan and rerank.** We already do this (TalkPlay-Tools is the closest match to our architecture).
2. **A frozen offline benchmark with Hit@K / Recall@K**, rerun after every change.
3. **Hallucination rate as a guardrail**, defined against the catalog.
4. **A validation step with bounded retries.** We have this in `finish`.
5. **Synthetic data when real data is too thin** (TalkPlay), anchored by a little real data.
6. **Don't trust "it looks good."** The RecSys 2025 paper is a direct example.

---

## 3. Research: ground-truth data for "film taste → music taste"

| Candidate | Result | Usable? |
|---|---|---|
| Deezer playlists named after each film | Name collisions dominate: "Pearl" → Pearl Jam, "The Witch" → The Witcher, "Moonlight" → unrelated vibes playlists | ❌ |
| Deezer aesthetic playlists ("southern gothic", "folk horror") | Skews old and European (Johnny Cash, 16 Horsepower); Ethel Cain absent | ❌ |
| Douban cross-domain (same users rate films *and* music) | Right shape, but public research versions use anonymized ids; title-level data only via paid scrapers with unclear terms | ❌ |
| Amazon Movies & TV + CDs & Vinyl | Few shared users, older demographic | ❌ weak fit |
| Spotify Million Playlist Dataset (2010–2017) | Standard benchmark, but predates most A24 titles and needs accepting terms to download | ⚠️ only for generic "description → playlist" checks |

**Conclusion: no public dataset links A24 film taste to music taste.** The evaluation therefore layers automatic metrics with a small, frozen, partly synthetic persona set, the approach TalkPlay took for the same reason.

### 3.1 What the reference projects actually train and test on (checked 2026-10-29)

| Project | Data | Film side? | Usable for us? |
|---|---|---|---|
| TalkPlay-Tools | [TalkPlayData 2](https://huggingface.co/collections/talkpl-ai/talkplay-data-2) (Hugging Face): ~8.6k train / 371 warm-test / 129 cold-test synthetic listeners, with age, gender and country, LLM-generated conversations, and a track catalog of ~50k tracks with tags, popularity and release dates. License CC BY-NC-ND 4.0 | ❌ music only | ⚠️ Not as ground truth. Its **track catalog** (tags, popularity, release date) could back a local tag/year filter tool like TalkPlay's SQL tool. Non-commercial and no derivatives: local use only, never redistributed |
| Text2Tracks | Spotify-internal prompts and playlists | ❌ | ❌ not public |
| CPCD | 917 conversations, 22k ratings ([paper](https://arxiv.org/pdf/2303.06791)); also mirrored in a [talkpl-ai collection](https://huggingface.co/collections/talkpl-ai/cpcd) | ❌ | ⚠️ "Description → playlist" checks only |
| RecSys 2018 (MPD) | 1M Spotify playlists, 2010–2017 | ❌ | ⚠️ Predates most A24 titles |
| Cross-domain LLM papers ([LLM4CDR](https://arxiv.org/abs/2503.07761v1), [training-free cold start](https://arxiv.org/abs/2512.13001)) | Amazon reviews (Movies & TV ↔ CDs & Vinyl), Douban | ✅ but few shared users / anonymized ids | ❌ for our audience |

### 3.2 The two realistic routes to real data

**Route A: r/ifyoulikeblank (real people, the exact task).** A Reddit community where users post "If I like [X], what [music] should I try?" and others answer. Threads asking for music from A24 films are, in effect, human ground truth for our task, written by a young online audience. Research on it exists: [Cao & Bogers, iConference 2024](https://pure.itu.dk/en/datasets/analyzing-the-human-recommendation-community-ifyoulikeblank-on-re/) (annotated sample + Spotify genre data on Zenodo).
- **Benchmark design:** input = the films named in a request; ground truth = artists recommended in the top-voted answers; metric = Hit@15 / Recall@15 against them.
- **Access:** Reddit's own API rejects unauthenticated requests, and the PullPush archive refuses automated clients, so neither is used. The [Arctic Shift](https://arctic-shift.photon-reddit.com) research archive serves public posts without an account. Its title search times out, but time-ordered paging is fast: about 250k posts since 2013, read at one request every 2 s with a descriptive User-Agent. No Reddit account is involved.
- **Unknown until counted:** how many threads mention A24 titles. Under ~30 is too thin alone; pool it with Route B.

**Route B: real music taste, synthetic film side (TalkPlay-style).** Take real listeners from [ListenBrainz](https://listenbrainz.readthedocs.io/en/latest/users/listenbrainz-dumps.html) (public listening data, CC0) and use their real top artists as `liked_artists`. A different model family then writes each listener's plausible 5 A24 picks from their age and taste.
- **Better than today:** the ground truth (what they listen to) is real; only the film side is synthetic.
- **Caveat:** the film picks are still inferred. Report Route B separately from Route A.

**Plan:** keep the 12 synthetic personas as a fast regression check; build Route A as the headline benchmark if the thread count allows; add Route B to reach ~50 personas.

### 3.3 Route A split: develop on all films, test on A24 only (owner's proposal)

Use **every** r/ifyoulikeblank thread that names films and asks for music, but keep the A24 threads apart:

| Split | Threads | Used for |
|---|---|---|
| **dev (general)** | Film → music threads where **no** named film is an A24 title | Tuning prompts, signal weights, rules; also the source for a "fans of this film also like…" retrieval tool |
| **dev (A24)** | Half of the A24 threads, chosen at random by thread | Tuning on the demo's own domain, so the system does see A24 taste while being tuned |
| **test (A24)** | The other half of the A24 threads | Frozen. Reported numbers only; never looked at while tuning |

The owner's concern: the app is built for A24 fans, so never tuning on A24 data would be odd. Hence the A24 threads are split in half rather than all held out. Two more points:
- The system already "knows" A24: Gemini learned about these films in pretraining, and the curated `themes`/`look` notes are hand-made A24 knowledge. The split only decides which **threads** guide our tuning.
- If there are too few A24 threads to halve (say under ~60), split **by film** instead: tune on threads about some A24 titles, test on threads about others. That also tests the 186 titles without curated notes, which is the realistic case in the demo.

Why this matters:
- **Avoids overfitting the demo:** if we tune on the same A24 threads we report, the score measures memorization, not quality. The A24 test set stays a fair judge of the demo.
- **Much more data to learn from:** non-A24 threads (Wes Anderson, Lynch, Studio Ghibli, horror in general…) are far more numerous than A24-only ones.
- **"Training" here means tuning the system, not the model weights.** Gemini can't be fine-tuned on the free tier. The dev set drives prompt and rule changes and a retrieval tool. If we ever fine-tune an open model on the school's A40s, the same split applies.
- **Leakage rule:** any tool built from thread data (e.g. film → artist co-occurrence) must be built from **dev threads only**.

All posts are read in time order from the Arctic Shift archive (`evals/reddit/fetch_posts.py`); per-title search was too slow. Film matching, answer extraction and the split happen locally in `evals/reddit/build_testset.py`.

---

## 4. The evaluation framework

### 4.0 How the metrics fit together

Four layers, each answering a different question. A change ships only if it moves the first layer up without breaking the fourth.

| Layer | Question | Metrics | Role |
|---|---|---|---|
| **1. Primary** | Did we recommend what real people recommend? | **Hit@15** (headline), Recall@15, NDCG@15 | Decides whether a change is better |
| **2. Secondary** | Is it a good fit even when the answer key is silent? | LLM judge score (calibrated on vibe-dev) | Catches good picks the few commenters didn't happen to name |
| **3. Diagnostic** | *Why* did the score move? | Per-signal hit rate, seed-echo rate, novelty (Deezer rank), artist coverage, theme alignment (M5), consistency | Points to the next experiment; never a goal in itself |
| **4. Guardrails** | Did anything break? | Hallucination 0%, wrong version ≤ 5%, post-2015 ≥ 60%, ≤ 2 per artist, ≤ 2 score picks, p50 ≤ 90 s, ≤ 6 model calls | Hard pass/fail |

How they check each other:
- **Hit@15 alone can be gamed** by recommending only the most popular artists, who appear in many answer keys. **Novelty and artist coverage** catch that: if Hit@15 rises while coverage falls, the gain is popularity bias, not taste.
- **The answer key is incomplete** (commenters name a few artists each). **The judge** covers that gap. It only counts if it agrees with humans on vibe-dev, otherwise it's dropped.
- **Seed echo** catches easy wins: repeating artists the user named. Those are excluded from Hit@15 and tracked separately.
- **Per-signal hit rate** turns a score change into a cause, e.g. "score picks hit 8%, so drop them".
- **Guardrails** stop a quality gain from hiding a regression: hallucinations, covers instead of originals, old songs for a young audience, a slow demo.

**Targets are set on vibe-dev before any experiment runs**, from the baseline: a change counts if Hit@15 improves by ≥ 3 points with no guardrail failure and no drop in coverage greater than 5 points. Numbers move by chance at this sample size, so a smaller gap is treated as no change.

### 4.1 Primary metric: Hit@15

> Since December 3, 2026 the live harness uses K = the product's playlist length (`lib/playlist.ts`, currently 10), so new runs report Hit@10, Recall@10 and NDCG@10. The definitions below are unchanged apart from K. Earlier results are @15 and are not compared with @10 results.

**Headline set: vibe-test** (9 held-out items), after configuration freeze. Use vibe-dev (12 items) for experiments. Inputs are film identities and any original request; labels are fan-associated artists with soundtrack artists removed. The general Reddit benchmark is paused; the curated A24 slice remains secondary. See [ADR-0018](adr/0018-vibe-benchmark-and-test-isolation.md). The synthetic personas below are kept as a 1–2 persona smoke test after code changes.

Hit@15 = share of the 15 picks whose artist is in the answer key, **excluding artists the user named themselves** (in "on repeat" or in their Reddit post). Recall@15 = share of the answer key covered. NDCG@15 = Hit@15 weighted toward the top of the list. All three are averaged per thread or persona (macro average).

**Synthetic persona set** (smoke tests). Each persona:

```json
{
  "id": "p01-owner",
  "films": ["pearl", "the-witch", "midsommar", "hereditary", "ex-machina"],
  "onRepeat": "Ethel Cain",
  "liked_artists": ["Ethel Cain", "Paris Paloma", "..."],
  "source": "real"
}
```

- **Persona 1 is real:** the owner lists 20–40 artists they love, once (about 5 minutes; a Spotify Wrapped or "top artists" screenshot is enough). Friends can add more.
- **The rest are synthetic:** written by Claude, a *different* model family from the Gemini recommender, then **frozen** in `evals/personas.json`. 12 personas cover gothic folk, sad indie, R&B, hyperpop, electronic, 90s, slasher pop, diaspora, punk, ambient, whimsical and folk horror, and many use films without curated notes.
- **Consequence:** the recommender under test must never be Claude, or it would be grading a test its own family wrote. Evals run on Gemini (the production model) or on a self-hosted open model (section 4.6).
- **Prompt hygiene:** prompts must not name artists as examples. An early prompt quoted Paris Paloma's "Labour" (the owner's one real hit), which would have inflated their score; it was removed.
- **Metric:** artist-level **Hit@15** = share of the 15 picks whose artist is in `liked_artists`, **excluding artists the persona named in its input** (seed echo doesn't count). Also report **Recall@15** = share of liked artists covered.
- Artist-level rather than track-level, because exact track overlap is too sparse to measure (the same reason CPCD and TalkPlay report at larger k).

**Baseline today:** the owner's real run scored 1 non-seed hit in 14 ≈ **7%**.

### 4.2 Secondary metric: Judge Score

Gemma, a different model family from the Gemini recommender, assigns a single 1-5 artist-fit score considering theme, aesthetic and audience. Calibration compares real answers with shuffled answers from other development items. All scores must be present and valid, and AUC must be >= 0.7; otherwise no judge score is used for decisions.
- **Calibrated on vibe-dev** (see roadmap.md P6, [ADR-0013](adr/0013-judge-calibrated-on-reddit.md)): agreement between judge scores and "a human recommended this artist". If agreement is poor, the judge is reported but not trusted.

### 4.3 Diagnostic metrics (explain *why* the score moved)

| Metric | Definition |
|---|---|
| **Per-signal hit rate** | Hit@15 split by the pick's signal: score / visual / theme / you / bridge |
| **Theme alignment** | Embedding similarity between a film's `themes` and the song's lyrics (fetched from LRCLIB, used for scoring only, never displayed) |
| **Novelty** | Mean Deezer `rank` (popularity) of picks; lower means less obvious |
| **Seed-echo rate** | Share of picks by artists the visitor named |
| **Consistency** | Jaccard overlap of artists between two runs of the same input (from the thesis repo); reported, not optimized |

### 4.4 Guardrails (must not regress)

| Guardrail | Threshold |
|---|---|
| Hallucination rate (pick not in catalog) | **0%** (enforced by the id whitelist) |
| Wrong-version rate (cover/remix/live picked for the intended song) | ≤ 5% |
| Share of tracks released 2015 or later (Deezer `release_date`) | ≥ 60% |
| Picks per artist | ≤ 2 |
| Soundtrack picks | ≤ 2 of 15 |
| Latency p50 / p90 | ≤ 90 s / ≤ 150 s |
| Model requests per run | ≤ 6 |

### 4.5 How iteration works

1. `scripts/eval.mts` runs the agent on every persona and writes `evals/results/<date>-<label>.json`.
2. It prints one table: primary, secondary, diagnostics, guardrails (pass/fail).
3. **One change per iteration.** Rerun, and add a row to the results table in the engineering notes.
4. **Budget:** the Gemini free tier is 20 requests per model per day across a 5-model chain, about 15 agent runs a day. A full 12-persona eval uses most of one day's quota. Claude can't be the eval runner (section 4.1), so for heavier iteration see 4.6.

### 4.5b Metrics used by similar work, and what we adopted

| Source | Metrics they report | Adopted? |
|---|---|---|
| TalkPlay-Tools ([paper](https://arxiv.org/html/2510.01698v2)) | Hit@K (Hit@1 headline) | ✅ Hit@K; our K = 15 because we return 15 tracks |
| Text2Tracks ([paper](https://www.alphaxiv.org/overview/2503.24193)) | Hits@10 | ✅ same family |
| CPCD ([paper](https://arxiv.org/pdf/2303.06791)) | Macro-averaged Hits@10/20/100 | ✅ macro average: mean over threads, so long threads don't dominate |
| RecSys Challenge 2018 ([paper](https://export.arxiv.org/pdf/1810.01520)) | R-precision, NDCG, clicks | ✅ NDCG@15 added; R-precision optional later, since our answer keys vary in length |
| Beyond Utility ([paper](https://arxiv.org/pdf/2411.00331)) | Accuracy + novelty, popularity bias, diversity, fairness + LLM-specific: hallucination, history-length sensitivity, candidate-position bias | ✅ hallucination (same definition), novelty, diversity/coverage. ⚠️ position bias: worth one check later (does the agent favor the first results a tool returns?) |
| Evaluating ChatGPT as a RecSys ([paper](https://arxiv.org/pdf/2309.03613)), on Last.fm | nDCG, Recall + Gini, item coverage, EPC, EFD, APLT, ARP (beyond-accuracy and popularity) | ✅ coverage and a popularity measure (mean Deezer rank ≈ ARP); Gini/EPC/EFD skipped as too fine-grained for ~100 threads |
| Intent-aware LLM music rec (JKU thesis, [link](https://research.jku.at/en/publications/large-language-models-for-intent-aware-music-recommendation/)), Gemini 1.5 Flash | NDCG, MRR, coverage, artist diversity, Hit@10, P/R/F1, fuzzy name matching | ✅ artist diversity, normalized name matching; MRR skipped (one "first hit" says little about a 15-song list) |
| LLM single vs multi-agent (thesis [repo](https://github.com/MustafaKemalV/llm-music-recommendation)) | Jaccard consistency across runs | ⏳ report later; not optimized |
| LLM-as-judge for music rec ([paper](https://alphaxiv.org/abs/2607.25640v1)) | Judge scores | ✅ M6, calibrated on vibe-dev |
| Music rec with LLMs: challenges & evaluation (Deezer, 2025, [paper](https://arxiv.org/html/2511.16478v1)) | Position paper: argues accuracy metrics alone are questionable for generative recommenders; proposes success and risk dimensions | ✅ justifies layers 2–4 next to Hit@15 |

### 4.6 Compute: the school's GPUs

The owner has access to USC CARC Discovery GPUs (A40 48 GB on the `gpu` and `debug` partitions; L40S and A100 also listed; avoid P100, whose sm_60 architecture current PyTorch/vLLM builds no longer support).

**What they're for:**
- **Unlimited dev-loop evals:** serve an open model (e.g. Qwen3 8B/14B instruct with tool calling) via vLLM's OpenAI-compatible server, then point the app at it with `LLM_BASE_URL` + `LLM_MODEL`. No code change needed. Use it for fast iteration, and confirm final numbers on Gemini.
- **LLM judge (M6):** a second open model family as the judge, so neither recommender nor persona author grades itself.
- **Lyrics embeddings (M5):** embed lyrics and film themes locally for the theme-alignment metric.

**How:** run a smoke test on `debug` first (it queues faster), then use `gpu` for long runs. Confirm per-job GPU limits and debug time limits with carc-support@usc.edu.

---


## Metric and judge clarification — November 26, 2026

The historical name Hit@15 denotes the fraction of recommended tracks whose credited artist matches the finite reference-artist list, using name normalization and excluding user-supplied seed artists from hits. The denominator remains all recommended tracks. It is not an exact song-title match. Repeated tracks by the same matched artist can each contribute a hit. Recall measures unique reference artists covered. Report full-output eligibility and failed/short outputs separately; conditional means cannot establish a complete paired win. Unlisted artists are unobserved preferences, not confirmed dislikes.

Reference lists come from public fan film-vibe playlists and recommendation sources. They are not produced by the LLM judge. Gemma4-31b-it separately scores each recommended artist from1to5 against film mood, themes, visual atmosphere and the taste of young fans, explicitly not soundtrack membership. Rubric anchors:5=strong fit,3=plausible,1=wrong mood. It sees film title/year and available manual theme notes; it does not listen to the audio or evaluate individual lyrics/recording versions. Its young-fan fit is a model judgment, not actual audience research. Development calibration used86real and86other-film decoy artist scores, pooled AUC0.773 against the unchanged0.7 bar; AUC is not classification accuracy. All required scores must be finite numeric1–5; use the same frozen rubric in comparisons and retain per-item score progress.

P15's title-keyword detector flagged `Live Room` by Tim Hecker because of `live`. This is an unverified version flag, not a confirmed incorrect live recording. Keep the archived metric, annotate the limitation, and review metadata-aware detection under a new metric identity before future comparisons.

P16 is the newly approved10-vs-15-track study. Use two fresh same-source 12-item dev cohorts with only K varying. Compare first-ten artist-match and unique-reference Recall@10 in BOTH arms plus full-list metrics labeled with their own K, completion, latency, diversity and judge scores. Do not compare raw Hit@10 directly with historical Hit@15 as a causal gain. Preserve the old latency-adoption thresholds for the predeclared decision; relative savings are secondary. No final-test tuning. Implementation/tests and frozen manifests precede API calls. The historical archived P16 answer-key label is separate.
