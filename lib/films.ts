// Every released A24 film is pickable. Curated titles carry short notes:
// `themes` (what it's about at its core), `look` (its visual world) and
// `music` (its real sonic identity). Titles without notes rely on the model's
// own knowledge of the film. The model still picks every song.
import { A24_CATALOG } from "./a24-catalog";
import { THEMES } from "./themes";

export type Film = {
  id: string;
  title: string;
  year: number;
  kind: "film" | "series";
  color: string; // card background
  ink: string; // card text color
  composer?: string; // used to find the official soundtrack album
  music?: string;
  look?: string; // visual world and mood, no artist names: the model maps it to music itself
  themes?: string;
};

const CURATED: Film[] = [
  {
    id: "moonlight",
    title: "Moonlight",
    year: 2016,
    kind: "film",
    composer: "Nicholas Britell",
    color: "#1b3a6b",
    ink: "#f2c9d6",
    music:
      "Nicholas Britell's string score, re-pitched in a chopped-and-screwed style; Jidenna 'Classic Man', Barbara Lewis 'Hello Stranger', Goodie Mob, Caetano Veloso.",
    look:
      "Miami in saturated blues, pinks and teal; intimate close-ups; three chapters of a quiet Black boy becoming a man; tenderness hidden under armor.",
  },
  {
    id: "midsommar",
    title: "Midsommar",
    year: 2019,
    kind: "film",
    composer: "Bobby Krlic",
    color: "#f4ecd2",
    ink: "#2d5a27",
    music:
      "Bobby Krlic (The Haxan Cloak): swelling folk-horror strings, choral chanting, dread in broad daylight.",
    look:
      "Blinding Swedish midsummer daylight, flower crowns, white linen, pastel folk murals; a breakup told as pagan ritual; beauty that is the horror.",
  },
  {
    id: "euphoria",
    title: "Euphoria",
    year: 2019,
    kind: "series",
    composer: "Labrinth",
    color: "#2a0f3d",
    ink: "#d9a6ff",
    music:
      "Labrinth's gospel-meets-electronic score ('All for Us', 'Still Don't Know My Name'), plus heavy hip-hop and R&B needle drops.",
    look:
      "Glitter tears, neon bathroom light, rotating camera, Gen Z suburbia; makeup as armor, addiction and longing, maximalist teen melodrama.",
  },
  {
    id: "tv-glow",
    title: "I Saw the TV Glow",
    year: 2024,
    kind: "film",
    composer: "Alex G",
    color: "#120a2e",
    ink: "#ff5fa2",
    music:
      "Alex G's score; original songs from Caroline Polachek, Phoebe Bridgers, Snail Mail, yeule, Sloppy Jane: dreamy 90s-TV indie rock and shoegaze.",
    look:
      "Pink-and-purple CRT glow, 90s suburban basements, late-night TV, VHS fuzz; dysphoria and a show that feels more real than life.",
  },
  {
    id: "lady-bird",
    title: "Lady Bird",
    year: 2017,
    kind: "film",
    composer: "Jon Brion",
    color: "#f6d6c9",
    ink: "#8a2b2b",
    music:
      "Jon Brion's tender chamber score; early-2000s radio: Dave Matthews Band 'Crash Into Me', Justin Timberlake 'Cry Me a River', Alanis Morissette.",
    look:
      "Early-2000s Sacramento in warm washed-out light, Catholic school uniforms, thrift-store prom; a mother and daughter who love each other badly.",
  },
  {
    id: "eeaao",
    title: "Everything Everywhere All at Once",
    year: 2022,
    kind: "film",
    composer: "Son Lux",
    color: "#111111",
    ink: "#ffd23f",
    music:
      "Son Lux's maximalist genre-hopping score; 'This Is a Life' with Mitski and David Byrne; Debussy 'Clair de Lune' played straight and absurd.",
    look:
      "Laundromat to multiverse: googly eyes, hot-dog fingers, kung fu, bagel nihilism; chaotic maximalism that lands on kindness.",
  },
  {
    id: "hereditary",
    title: "Hereditary",
    year: 2018,
    kind: "film",
    composer: "Colin Stetson",
    color: "#2b2118",
    ink: "#c9b79c",
    music:
      "Colin Stetson's circular-breathing saxophone and clarinet drones: low, physical, suffocating.",
    look:
      "Dollhouse miniatures, dim wood-paneled rooms, slow zooms; grief curdling into family occult dread.",
  },
  {
    id: "uncut-gems",
    title: "Uncut Gems",
    year: 2019,
    kind: "film",
    composer: "Daniel Lopatin",
    color: "#0b1f2a",
    ink: "#5ef2c4",
    music:
      "Daniel Lopatin (Oneohtrix Point Never): cosmic arpeggiated synths, new-age kitsch turned anxious; The Weeknd cameo era.",
    look:
      "Diamond District sweat, neon jewelry cases, opal galaxies; nonstop panic, hustle and gambling compulsion.",
  },
  {
    id: "good-time",
    title: "Good Time",
    year: 2017,
    kind: "film",
    composer: "Oneohtrix Point Never",
    color: "#ff2d55",
    ink: "#0a0a0a",
    music:
      "Oneohtrix Point Never's pulsing synth score; 'The Pure and the Damned' with Iggy Pop.",
    look:
      "Queens at night in sodium-orange and neon, handheld chase, dye-pack red; a doomed brother's frantic all-nighter.",
  },
  {
    id: "aftersun",
    title: "Aftersun",
    year: 2022,
    kind: "film",
    composer: "Oliver Coates",
    color: "#7fb7c9",
    ink: "#fff7e6",
    music:
      "Oliver Coates' cello-and-electronics score; 90s holiday memories: Queen & David Bowie 'Under Pressure', Blur 'Tender', Catatonia, Los del Río 'Macarena'.",
    look:
      "Late-90s Turkish package holiday, camcorder footage, sun-bleached pool, strobe-lit memory; a daughter re-watching a father's hidden sadness.",
  },
  {
    id: "past-lives",
    title: "Past Lives",
    year: 2023,
    kind: "film",
    composer: "Christopher Bear",
    color: "#e9e4dc",
    ink: "#3b4a5a",
    music:
      "Christopher Bear and Daniel Rossen (Grizzly Bear): restrained, aching piano and strings.",
    look:
      "Seoul and New York in soft natural light, long two-shots, bar conversations at 4 a.m.; inyeon, the road not taken, grown-up restraint.",
  },
  {
    id: "the-witch",
    title: "The Witch",
    year: 2015,
    kind: "film",
    composer: "Mark Korven",
    color: "#1c1f1a",
    ink: "#b8b39a",
    music:
      "Mark Korven's dissonant nyckelharpa, waterphone and choir: 17th-century dread.",
    look:
      "1630s New England in candlelight and grey forest, Puritan linen, a black goat; isolation, piety and a girl's dark awakening.",
  },
  {
    id: "spring-breakers",
    title: "Spring Breakers",
    year: 2012,
    kind: "film",
    composer: "Cliff Martinez",
    color: "#ff7ad9",
    ink: "#13f1fc",
    music:
      "Cliff Martinez and Skrillex; Gucci Mane, and a piano-ballad singalong of Britney Spears 'Everytime': neon pop nihilism.",
    look:
      "Neon bikinis, ski masks, Florida motel pools, candy-colored violence; a fever dream of hedonism and emptiness.",
  },
  {
    id: "ex-machina",
    title: "Ex Machina",
    year: 2014,
    kind: "film",
    composer: "Geoff Barrow",
    color: "#e8eef2",
    ink: "#b3122e",
    music:
      "Geoff Barrow and Ben Salisbury: cold analog synths; Oliver Isaac's 'Get Down Saturday Night' dance scene.",
    look:
      "Sleek glass-and-concrete lab in Norwegian wilderness, red alert lights, a beautiful machine; seduction, control and escape.",
  },
  {
    id: "under-the-skin",
    title: "Under the Skin",
    year: 2014,
    kind: "film",
    composer: "Mica Levi",
    color: "#050505",
    ink: "#e6e6e6",
    music:
      "Mica Levi's alien microtonal strings: seductive, sliding, inhuman.",
    look:
      "Grey Glasgow streets, hidden-camera realism, a pitch-black void; an alien in a fur coat learning what a body is.",
  },
  {
    id: "mid90s",
    title: "Mid90s",
    year: 2018,
    kind: "film",
    composer: "Trent Reznor",
    color: "#d9c27a",
    ink: "#1d1d1d",
    music:
      "Trent Reznor and Atticus Ross; 90s skate-tape hip-hop and grunge: Wu-Tang Clan, The Pharcyde, A Tribe Called Quest, Nirvana, The Mamas & the Papas.",
    look:
      "4:3 16mm grain, LA skate spots, VHS skate videos, thrift tees; a lonely kid finding a crew.",
  },
  {
    id: "waves",
    title: "Waves",
    year: 2019,
    kind: "film",
    composer: "Trent Reznor",
    color: "#ff6b35",
    ink: "#1a2a6c",
    music:
      "Trent Reznor and Atticus Ross; a wall-to-wall playlist of Frank Ocean, Kendrick Lamar, Tyler, The Creator, Animal Collective, Kanye West.",
    look:
      "Florida in neon color and shifting aspect ratios; one family's tragedy split in two halves, rage then grace.",
  },
  {
    id: "green-knight",
    title: "The Green Knight",
    year: 2021,
    kind: "film",
    composer: "Daniel Hart",
    color: "#2f4a2a",
    ink: "#e3c46b",
    music:
      "Daniel Hart: medieval-inspired choral and string score, psychedelic and devotional.",
    look:
      "Mossy greens and golds, Arthurian myth, foxes and giants, candlelit chapels; a young man afraid of his own destiny.",
  },
  {
    id: "minari",
    title: "Minari",
    year: 2020,
    kind: "film",
    composer: "Emile Mosseri",
    color: "#cfe0b4",
    ink: "#3a5a2a",
    music:
      "Emile Mosseri's warm, wordless vocal and piano score; Han Ye-ri sings 'Rain Song'.",
    look:
      "1980s Arkansas farmland in warm greens, a trailer home, a Korean grandmother; immigrant hope and stubborn roots.",
  },
  {
    id: "eighth-grade",
    title: "Eighth Grade",
    year: 2018,
    kind: "film",
    composer: "Anna Meredith",
    color: "#a6e3ff",
    ink: "#ff2e88",
    music:
      "Anna Meredith's euphoric electronic score; Enya 'Orinoco Flow' as a crush-montage anthem.",
    look:
      "Ring-light YouTube confessionals, pool parties, phone glow; social anxiety at thirteen, painfully awkward and sweet.",
  },
  {
    id: "zone-of-interest",
    title: "The Zone of Interest",
    year: 2023,
    kind: "film",
    composer: "Mica Levi",
    color: "#0e0e0e",
    ink: "#7a7a7a",
    music:
      "Mica Levi: almost no score, only sound design and a few minutes of screaming, abstract choral drones.",
    look:
      "Cold, clinical static shots of a sunny garden next to Auschwitz; horror kept entirely off-screen, in the sound.",
  },
  {
    id: "priscilla",
    title: "Priscilla",
    year: 2023,
    kind: "film",
    composer: "Phoenix",
    color: "#f7d9e3",
    ink: "#6b2a3a",
    music:
      "Score by Phoenix; 60s girl-group pop, Ramones, Dan Deacon, Alice Coltrane: dreamy, pastel, lonely.",
    look:
      "Pastel 60s Graceland, beehive hair, false lashes, silk nightgowns; a teenage girl kept in a gilded cage.",
  },
  {
    id: "civil-war",
    title: "Civil War",
    year: 2024,
    kind: "film",
    composer: "Ben Salisbury",
    color: "#3d3d2e",
    ink: "#e05a2b",
    music:
      "Geoff Barrow and Ben Salisbury; jarring needle drops from Suicide, De La Soul, Silver Apples over violent images.",
    look:
      "Near-future American highways, smoke and Christmas lights, press vests, a war photographer's lens; numbness and spectacle.",
  },
  {
    id: "pearl",
    title: "Pearl",
    year: 2022,
    kind: "film",
    composer: "Tyler Bates",
    color: "#c41e3a",
    ink: "#fff3c4",
    music:
      "Tyler Bates and Tim Williams: lush Technicolor Hollywood-melodrama orchestra, curdled.",
    look:
      "1918 Texas farm in Technicolor reds and blues, a scarecrow, a dance audition; a farm girl's repressed dream of stardom turning violent.",
  },
];

// Card colors for titles without a curated palette, picked by a stable hash.
const PALETTE: [string, string][] = [
  ["#1c1f1a", "#d8d2bf"],
  ["#e9e4dc", "#3b2f2a"],
  ["#2b2118", "#e0b98a"],
  ["#13294b", "#f2c9a0"],
  ["#5b1a1a", "#f4e3d0"],
  ["#cfd8c4", "#2f3b2a"],
  ["#0e0e0e", "#c9c9c9"],
  ["#f2d7c9", "#6b2a1f"],
  ["#3d3d2e", "#e8d36b"],
  ["#2a0f3d", "#e6c3ff"],
];

function paletteFor(id: string): [string, string] {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

function normalize(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

const curatedTitles = new Set(CURATED.map((f) => normalize(f.title)));

// Curated titles first (the ones most visitors reach for), then the rest of
// the catalog, newest first.
export const FILMS: Film[] = [
  ...CURATED.map((f) => ({ ...f, themes: THEMES[f.id] })),
  ...A24_CATALOG.filter((f) => !curatedTitles.has(normalize(f.title)))
    .sort((a, b) => b.year - a.year)
    .map((f) => {
      const [color, ink] = paletteFor(f.id);
      // EXP_THEMES_ALL=1: catalog titles get their written themes too (roadmap P4).
      const themes = process.env.EXP_THEMES_ALL === "1" ? THEMES[f.id] : undefined;
      return { ...f, kind: "film" as const, color, ink, ...(themes ? { themes } : {}) };
    }),
];

export const FILM_BY_ID = new Map(FILMS.map((f) => [f.id, f]));

// Search key: no accents, apostrophes or punctuation, so "cmon cmon" finds
// "C'mon C'mon" and "andre" finds "André Is an Idiot".
function searchKey(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Titles matching a search, best first: exact title, then titles that start
// with the query, then the rest in catalog order. A year matches too.
export function searchFilms(query: string): Film[] {
  const q = searchKey(query);
  if (!q) return FILMS;
  const rank = (f: Film): number => {
    const t = searchKey(f.title);
    if (t === q || String(f.year) === q) return 0;
    if (t.startsWith(q)) return 1;
    if (` ${t} `.includes(` ${q}`)) return 2;
    if (t.includes(q) || t.replace(/ /g, "").includes(q.replace(/ /g, ""))) return 3;
    return -1;
  };
  return FILMS.map((f) => ({ f, r: rank(f) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r)
    .map((x) => x.f);
}
