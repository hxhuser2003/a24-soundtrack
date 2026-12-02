// Deterministic checks on the model's one-line "why" for each pick, run after
// the model returns. They catch two kinds of made-up claims without another
// model call: naming an A24 title the visitor didn't pick, and talking about
// "your repeat song" when the visitor didn't give one.
import { FILMS, type Film } from "./films";

export type WhyContext = {
  picked: Film[];
  onRepeat: string;
  // The track itself: its own title, artist or album may contain a film title
  // ("Hot Girl (Bodies Bodies Bodies)"), which is not a false claim.
  track: { title: string; artist: string; album: string };
  // Every artist in the candidate pool. A reason may name another artist
  // ("Amy Winehouse", "Lamb of God") whose name contains a one-word title.
  artists?: Iterable<string>;
};

export type WhyProblem = { kind: "film"; title: string } | { kind: "repeat" };

// "on repeat", "your repeat track", "the song you have on loop"...
// Not "looping synths", which describes the sound.
const REPEAT_CLAIM = /\b(?:repeat|on (?:a )?loop)\b/i;

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Titles this short ("X", "Pi") match too much ordinary text to check.
const MIN_TITLE_LENGTH = 3;

const FILM_TITLES = new Set(FILMS.map((f) => f.title));

// Titles that are also words always written with a capital ("a slow Tuesday
// song"). They only count right after a word that points at a film.
const ORDINARY_PROPER_WORDS = new Set(["Tuesday"]);
const FILM_CUE = /\b(?:like|from|in|than)\s+$/i;

function titlePattern(title: string): RegExp {
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escape(title)}(?![\\p{L}\\p{N}])`, "gu");
}

// Case-sensitive, whole words. A one-word title only counts when it is not the
// first word of the text or of a sentence (where any word is capitalized:
// "Waves of grief..."), and not next to another capitalized word, where it is
// part of a longer name ("Public Enemy", "Pearl Jam", "Men I Trust").
export function mentions(text: string, title: string): boolean {
  const oneWord = !/\s/.test(title.trim());
  for (const m of text.matchAll(titlePattern(title))) {
    if (!oneWord) return true;
    const start = m.index + m[1].length;
    const before = text.slice(0, start);
    const after = text.slice(start + title.length);
    if (!before.trim() || /[.!?]\s+$/.test(before)) continue;
    if (/\p{Lu}[\p{L}\p{N}'’.-]*\s+$/u.test(before)) continue;
    if (/^\s+\p{Lu}/u.test(after)) continue;
    if (ORDINARY_PROPER_WORDS.has(title) && !FILM_CUE.test(before)) continue;
    return true;
  }
  return false;
}

// The reason with every legitimate name blanked out: the picked titles, the
// track's own title, artist and album, and the pool's artists. Longest first,
// so "Under the Skin" doesn't also count as "Skin".
function blanked(why: string, ctx: WhyContext): string {
  const own = [...ctx.picked.map((f) => f.title), ctx.track.title, ctx.track.artist, ctx.track.album];
  // A pool artist named exactly like a film ("Moonlight") would hide a real
  // mention, and very short names blank too much; skip both.
  const others = [...(ctx.artists ?? [])].filter((a) => a.trim().length >= MIN_TITLE_LENGTH && !FILM_TITLES.has(a.trim()));
  const names = [...new Set([...own, ...others])].filter((s) => s.trim().length > 0).sort((a, b) => b.length - a.length);
  let text = why;
  for (const s of names) text = text.split(s).join(" ");
  return text;
}

export function whyProblems(why: string, ctx: WhyContext): WhyProblem[] {
  const problems: WhyProblem[] = [];
  const text = blanked(why, ctx);
  const pickedIds = new Set(ctx.picked.map((f) => f.id));
  const own = `${ctx.track.title} ${ctx.track.album}`;
  for (const f of FILMS) {
    if (pickedIds.has(f.id) || f.title.length < MIN_TITLE_LENGTH) continue;
    // A song really from that title's soundtrack may say so.
    if (own.includes(f.title)) continue;
    if (mentions(text, f.title)) problems.push({ kind: "film", title: f.title });
  }
  if (!ctx.onRepeat.trim() && REPEAT_CLAIM.test(why)) problems.push({ kind: "repeat" });
  return problems;
}

// Drops the clauses that carry a problem; used when there is no repair round
// left. Clauses are checked on the same blanked view the problems were found
// on, so a clause isn't dropped only because a legitimate name contains a
// title. Returns "" when nothing usable remains (the page then hides the line).
export function stripProblems(why: string, problems: WhyProblem[], ctx?: WhyContext): string {
  if (problems.length === 0) return why;
  const bad = (clause: string) => {
    const view = ctx ? blanked(clause, ctx) : clause;
    return problems.some((p) => {
      if (p.kind === "repeat") return REPEAT_CLAIM.test(clause);
      return titlePattern(p.title).test(view);
    });
  };
  const clauses = why.split(/(?<=[,;:—–])\s*|\s+(?=—|–)/);
  const kept = clauses.filter((c) => !bad(c)).join(" ").replace(/\s+/g, " ").trim();
  const cleaned = kept.replace(/^[,;:—–\s]+|[,;:—–\s]+$/g, "");
  if (!cleaned || cleaned.split(" ").length < 3) return "";
  const sentence = cleaned[0].toUpperCase() + cleaned.slice(1);
  return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
}
