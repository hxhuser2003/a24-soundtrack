// What each curated title is about at its core. The agent weighs this signal
// highest: in a real test the one non-obvious hit (Paris Paloma's "Labour" for
// Pearl) matched on theme, not on score or look. No artist names here.
export const THEMES: Record<string, string> = {
  moonlight: "masculinity as armor, queer longing, a tenderness that survives neglect, becoming who you were afraid to be",
  midsommar: "grief after a breakup, being swallowed by a group, cathartic rage, rebirth through ritual and pain",
  euphoria: "addiction, wanting to be seen, girlhood and performance, love as a drug, self-destruction dressed up as glamour",
  "tv-glow": "gender dysphoria, a fiction that feels truer than life, the terror of a life not lived, suburban numbness",
  "lady-bird": "a mother and daughter who love each other badly, leaving home, class shame, wanting a bigger life",
  eeaao: "a mother and daughter across the multiverse, nihilism answered with kindness, regret, immigrant exhaustion",
  hereditary: "inherited trauma, grief that rots a family, a mother's resentment, having no control over your fate",
  "uncut-gems": "compulsion and the next big score, self-sabotage, anxiety as a lifestyle",
  "good-time": "a brother's doomed devotion, chaos and desperation, the night spiraling out of control",
  aftersun: "a father's hidden depression, memory as reconstruction, love you only understand years later",
  "past-lives": "the road not taken, first love, immigrant selves left behind, grown-up restraint",
  "the-witch": "religious repression, a girl's sexual and spiritual awakening, a family's decay, choosing freedom as damnation",
  "spring-breakers": "hedonism and emptiness, girls chasing a fantasy, violence as aesthetic, American nihilism",
  "ex-machina": "control and seduction, a woman escaping her makers, being watched, consciousness as a trap",
  "under-the-skin": "alienation, learning to have a body, predation turned to empathy, loneliness",
  mid90s: "a lonely kid finding a crew, growing up too fast, chosen family, masculinity in miniature",
  waves: "a father's pressure, rage and its aftermath, grief and forgiveness, a family split in two",
  "green-knight": "fear of your own destiny, honor versus cowardice, death and decay, growing up",
  minari: "immigrant hope, stubborn roots, a grandmother's love, family holding together through failure",
  "eighth-grade": "social anxiety, performing a self online, the cringe and tenderness of being thirteen",
  "zone-of-interest": "the banality of evil, comfort built on atrocity, looking away, complicity",
  priscilla: "a girl swallowed by a famous man, control dressed as love, loneliness in a gilded cage, leaving",
  "civil-war": "numbness to violence, the cost of bearing witness, a country tearing itself apart",
  pearl: "female rage, repressed ambition, the hunger to be seen and loved, a dream curdling into violence",

  // Uncurated catalog titles (experiment 2: does a themes line lift titles
  // that otherwise rely on the model's memory alone?).
  x: "desire and aging, envy of youth, sex and repression in the rural South, wanting to be watched",
  maxxxine: "ambition at any cost, surviving Hollywood, fame as a weapon, a woman refusing to be a victim",
  "talk-to-me": "grief and the high of escape, teenage peer pressure, possession as addiction, a mother's absence",
  heretic: "faith versus doubt, control dressed as reason, two young women outwitting a man who wants to own the truth",
  "the-brutalist": "the immigrant artist's ambition, trauma and survival, art bent by money and power, the cost of the American dream",
  "a-ghost-story": "grief and time, a love that can't let go, impermanence, haunting as waiting",
  "the-lighthouse": "isolation turning into madness, two men fighting for power, repressed desire, guilt over a buried past, myth and forbidden knowledge",
  "c-mon-c-mon": "an adult and a child learning to listen to each other, the tiring work of care, a family strained by mental illness, facing an unknown future",
};
