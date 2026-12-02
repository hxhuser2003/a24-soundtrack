# References

Everything the design and evaluation draw on, grouped by kind. The "Used for" column says where it shows up in this project. Links were checked when cited (2026-10-26 to 2026-10-29).

## Papers: music recommendation with LLMs

| # | Reference | Used for |
|---|---|---|
| [1] | Doh, Choi, Nam. **TalkPlay-Tools: Conversational Music Recommendation with LLM Tool Calling.** NeurIPS 2025 workshop. [arXiv:2510.01698](https://arxiv.org/html/2510.01698v2) | Closest architecture (plan → retrieve → rerank with tools); Hit@K metric. evaluation.md §2.1 |
| [2] | Choi, Doh, Nam. **TalkPlayData 2: An Agentic Synthetic Data Pipeline for Multimodal Conversational Music Recommendation.** 2025. [arXiv:2509.09685](https://arxiv.org/html/2509.09685v1) | Precedent for synthetic evaluation data; candidate track catalog. evaluation.md §3.1 |
| [3] | **Text2Tracks: Prompt-based Music Recommendation via Generative Retrieval.** Spotify Research, 2025. [alphaXiv:2503.24193](https://www.alphaxiv.org/overview/2503.24193); code: [mayurbhangale/Text2Tracks](https://github.com/mayurbhangale/Text2Tracks) | Why the agent may only pick tool-returned ids (grounded generation); Hits@10 |
| [4] | **Deploying Semantic ID-based Generative Retrieval for Large-Scale Podcast Discovery at Spotify (GLIDE).** 2026. [arXiv:2603.17540](https://arxiv.org/abs/2603.17540) | Production evidence for grounded generation |
| [5] | Charolois-Pasqua et al. **A Language Model-Based Playlist Generation Recommender System.** RecSys 2025. [EURECOM](https://www.eurecom.edu/en/node/4899855) | Prompt-only LLM looked good but scored worse: don't judge by feel |
| [6] | Epure, Deldjoo, Sguerra, Schedl, Moussallam. **Music Recommendation with Large Language Models: Challenges, Opportunities, and Evaluation.** Deezer, 2025. [arXiv:2511.16478](https://arxiv.org/html/2511.16478v1) | Why accuracy alone isn't enough: metric layers 2–4 |
| [7] | **LLM-as-a-Judge for Evaluating System Responses in Conversational Music Recommendation.** 2026. [alphaXiv:2607.25640](https://alphaxiv.org/abs/2607.25640v1) | Secondary metric (roadmap.md P6) |
| [8] | **Large Language Models for Intent-Aware Music Recommendation.** JKU Linz master's thesis, 2025. [JKU](https://research.jku.at/en/publications/large-language-models-for-intent-aware-music-recommendation/) | Metric set (NDCG, coverage, artist diversity, Hit@10) with Gemini |
| [9] | Doh et al. **LP-MusicCaps: LLM-Based Pseudo Music Captioning.** ISMIR 2023. [code](https://github.com/seungheondoh/lp-music-caps) | Idea for text descriptions of tracks (future tag/mood search) |

## Papers: evaluating recommenders

| # | Reference | Used for |
|---|---|---|
| [10] | Jiang et al. **Beyond Utility: Evaluating LLM as Recommender.** 2024. [arXiv:2411.00331](https://arxiv.org/pdf/2411.00331) | Hallucination rate definition; novelty, diversity, position bias (roadmap.md P10) |
| [11] | Di Palma et al. **Evaluating ChatGPT as a Recommender System: A Rigorous Approach.** 2023. [arXiv:2309.03613](https://arxiv.org/pdf/2309.03613) | Coverage and popularity-bias measures |
| [12] | Chen et al. **Recsys Challenge 2018: Automatic Music Playlist Continuation.** 2018. [arXiv:1810.01520](https://export.arxiv.org/pdf/1810.01520) | R-precision and NDCG for playlists; Spotify Million Playlist Dataset |
| [13] | Chaganty et al. **Beyond Single Items: Exploring User Preferences in Item Sets with the Conversational Playlist Curation Dataset (CPCD).** Google, 2023. [arXiv:2303.06791](https://arxiv.org/pdf/2303.06791) | Macro-averaged Hits@k |

## Papers: cross-domain and community data

| # | Reference | Used for |
|---|---|---|
| [14] | Cao, Bogers. **"If I like BLANK, what else will I like?": Analyzing a Human Recommendation Community on Reddit.** iConference 2024. [materials](https://pure.itu.dk/en/datasets/analyzing-the-human-recommendation-community-ifyoulikeblank-on-re/) | Basis for Route A (r/ifyoulikeblank as human ground truth) |
| [15] | **LLM4CDR: LLM-based cross-domain recommendation.** 2025. [arXiv:2503.07761](https://arxiv.org/abs/2503.07761v1) | Checked for movie ↔ music data (Amazon/Douban; not usable) |
| [16] | Kusano, Abe, Takeoka. **Are Large Language Models Really Effective for Training-Free Cold-Start Recommendation?** NEC, 2025. [arXiv:2512.13001](https://arxiv.org/abs/2512.13001) | Checked for movie ↔ music data |

## Code and projects

| # | Reference | Used for |
|---|---|---|
| [17] | **talkpl-ai/talkplay-tools** (GitHub), code for [1] | Tool design reference |
| [18] | **MustafaKemalV/llm-music-recommendation**: single- vs multi-agent LLM recommender (thesis). [GitHub](https://github.com/MustafaKemalV/llm-music-recommendation) | Validation agent with bounded retries; Jaccard consistency metric |
| [19] | Owner's **CS544 Movie Recommendation Agent (LLM4Rec)**: SFT of Qwen2.5, retrieval + ranking, Recall@K / NDCG | Sibling project; reranker recipe for roadmap.md P8 |
| [20] | Owner's **EE599 document QA agent**: GRPO + LoRA on CARC | Training pipeline for roadmap.md P8 |

## Data sources and APIs

| # | Source | Used for | Terms |
|---|---|---|---|
| [21] | [Wikipedia: List of A24 films](https://en.wikipedia.org/wiki/List_of_A24_films) | The 209-film catalog (`lib/a24-catalog.ts`) | CC BY-SA |
| [22] | [Deezer API](https://developers.deezer.com/api) | Catalog tools: soundtracks, search, related artists, top tracks, previews; answer-key artist matching | Free, no key |
| [23] | [iTunes Search API](https://performance-partners.apple.com/search-api) | Baseline route's verification | Free, ~20 requests/min |
| [24] | [LRCLIB](https://lrclib.net) | Lyrics excerpts for the theme check (roadmap.md P5) | Free; excerpts only, not stored or shown |
| [25] | [Arctic Shift](https://arctic-shift.photon-reddit.com) Reddit archive | r/ifyoulikeblank posts and comments (Route A) | Public research archive; polite rate, no Reddit account |
| [26] | [TalkPlayData 2 on Hugging Face](https://huggingface.co/collections/talkpl-ai/talkplay-data-2) | Considered; not used as ground truth | CC BY-NC-ND 4.0 |
| [27] | [ListenBrainz data dumps](https://listenbrainz.readthedocs.io/en/latest/users/listenbrainz-dumps.html) | Route B option (roadmap.md P9) | CC0 |
| [28] | [Gemini API rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) | Free-tier quota (20 requests/model/day); fallback chain design | — |

## Audience and product context

| # | Source | Used for |
|---|---|---|
| [29] | YPulse, **Letterboxd's Gen Z user base**, 2024. [link](https://www.ypulse.com/newsfeed/2024/03/06/letterboxd-successfully-used-virality-to-gain-a-huge-loyal-gen-z-userbase/) | Audience calibration: half of users under 35 |
| [30] | The Mancunion, **Letterboxd student habits**, 2026. [link](https://mancunion.com/2026/05/29/letterboxd-student-habits-and-opinions/) | 18–24 is the largest group |
| [31] | Statista / Morning Consult, **Gen Z opinion of A24**, Dec 2022. [link](https://statista.com/statistics/1383375/generation-z-opinion-a24-us) | A24's young fans: small but loyal |
| [32] | Boxoffice Pro, **Civil War opening weekend**, 2024. [link](https://www.boxofficepro.com/weekend-box-office-civil-war-takes-hold-at-the-top-in-record-opening-weekend-for-a24/) | Single-film audience age mix |
| [33] | TechCrunch, **Spotify brings AI-powered Prompted Playlists to the U.S. and Canada**, 2026-01-22. [link](https://techcrunch.com/2026/01/22/spotify-brings-ai-powered-prompted-playlists-to-the-u-s-and-canada/) | Industry precedent: LLM intent + real catalog + one-line reasons |
| [34] | Canvas Business Model blog, **A24 target market**. [link](https://canvasbusinessmodel.com/blogs/target-market/a24-target-market) | **Rejected**: unsourced "65% are 18–34" claim |

## Latency

| # | Reference | Used for |
|---|---|---|
| [41] | Kim et al. **An LLM Compiler for Parallel Function Calling (LLMCompiler).** ICML 2024. [arXiv:2312.04511](https://arxiv.org/abs/2312.04511), [code](https://github.com/SqueezeAILab/LLMCompiler) | Planner-executor design for fewer sequential model calls |
| [42] | Xu et al. **ReWOO: Decoupling Reasoning from Observations.** 2023. [code](https://github.com/billxbf/ReWOO) | Same idea: plan without waiting on tool results |
| [43] | OpenAI. **Latency optimization guide.** [link](https://developers.openai.com/api/docs/guides/latency-optimization) | Seven latency principles |
| [44] | Google. **Gemini implicit caching.** [link](https://developers.googleblog.com/en/gemini-2-5-models-now-support-implicit-caching/) | Keep the prompt prefix stable |
| [45] | **GPTCache** (Zilliz). [GitHub](https://github.com/zilliztech/GPTCache) | Semantic cache idea |
| [46] | **A Comprehensive Review on Harnessing LLMs to Overcome Recommender System Challenges.** 2025. [arXiv:2507.21117](https://arxiv.org/pdf/2507.21117) | Two-stage retrieve → LLM rerank |
| [47] | **CoRanking: Collaborative Ranking with Small and Large Ranking Agents.** 2025. [arXiv:2503.23427](https://arxiv.org/pdf/2503.23427) | Small model pre-ranks before the LLM |
| [48] | **Scaling Down, Serving Fast: Compressing and Deploying Efficient LLMs for Recommendation Systems** (LinkedIn). 2025. [arXiv:2502.14305](https://arxiv.org/html/2502.14305v2) | Distillation for serving latency |

## Documentation standards this project follows

| # | Standard | Used for |
|---|---|---|
| [35] | Mitchell et al. **Model Cards for Model Reporting.** FAT* 2019. [arXiv:1810.03993](https://arxiv.org/abs/1810.03993) | [model-card.md](model-card.md) |
| [36] | Gebru et al. **Datasheets for Datasets.** CACM 2021. [arXiv:1803.09010](https://arxiv.org/abs/1803.09010) | [evals/reddit/DATASHEET.md](../evals/reddit/DATASHEET.md) |
| [37] | Michael Nygard. **Documenting Architecture Decisions** (2011), via [arc42 FAQ](https://faq.arc42.org/questions/C-9-3/) and [GDS Way](https://gds-way.digital.cabinet-office.gov.uk/standards/architecture-decisions.html) | [adr/](adr/) |
| [38] | Malte Ubl. **Design Docs at Google.** [industrialempathy.com](https://www.industrialempathy.com/posts/design-docs-at-google/) | [design.md](design.md) |
| [39] | **Keep a Changelog** 1.1.0. [keepachangelog.com](https://keepachangelog.com/en/1.1.0/) | [CHANGELOG.md](../CHANGELOG.md) |
| [40] | Daniele Procida. **Diátaxis** documentation framework, via [Canonical](https://ubuntu.com/blog/diataxis-a-new-foundation-for-canonical-documentation) | Not adopted: no end-user docs beyond the README |
