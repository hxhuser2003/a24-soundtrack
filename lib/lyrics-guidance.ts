export type Guidance = 'optional' | 'guided';
export function guidanceMode(env: Record<string,string|undefined>): Guidance {
 const mode=env.EXP_LYRICS_GUIDANCE??'optional';
 if(mode!=='optional'&&mode!=='guided')throw Error('Unknown lyrics guidance mode');
 if(mode==='guided'&&env.EXP_LYRICS!=='1')throw Error('Guided lyrics requires the enabled tool');
 return mode;
}
export function lyricsToolDescription(mode: Guidance): string {
 return mode==='optional'
  ? "A short lyrics excerpt for a track id from the pool, to check that a theme pick is really about what the films are about. Use it on theme picks you are unsure of, in parallel."
  : "Get a short lyrics excerpt for a candidate pool track ID. Follow the explicit before-writing lyrics workflow for up to three vocal theme candidates; issue those checks in parallel. A missing result is not evidence about lyrical meaning.";
}
export function lyricsWorkflow(mode: Guidance): string {
 return mode==='optional'
  ? "Before writing, check_lyrics on theme picks whose lyrics you are not sure of; drop a pick whose lyrics are about something else.\n"
  : `Before writing the final playlist, complete this lyrics workflow, even if you think you know the songs:
- From your shortlisted tracks, select up to three distinct vocal candidates whose selection depends most on lyrical themes. If there are one or two, check all of them; if there are none, do not invent a candidate just to make a call.
- Call check_lyrics for their pool IDs, in parallel in one turn, before writing. Across the entire run, request no more than three distinct lyric checks and do not recheck the same ID.
- Read the returned excerpt (at most 400 characters). Keep, replace, or reclassify the candidate according to the evidence. A short excerpt supports only what it actually says, not an assertion about the complete song.
- If the result is missing, an error, or instrumental, do not invent lyrical meaning. You may retain a track for its sound and mood under an appropriate non-lyrical signal; do not claim its lyrics were verified.
- Keep the existing round budget, exact playlist length, artist cap, score cap and output format. This workflow takes precedence over the general suggestion to stop searching as soon as you have enough candidates.
`;
}
