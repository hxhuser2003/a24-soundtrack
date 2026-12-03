import { guidanceMode } from "./lyrics-guidance";

// Owner-adopted P17-B defaults; explicit opt-out remains available locally.
export const LYRICS_ENABLED = process.env.EXP_LYRICS !== "0";
export const LYRICS_GUIDANCE = guidanceMode({
  EXP_LYRICS: LYRICS_ENABLED ? "1" : "0",
  EXP_LYRICS_GUIDANCE: LYRICS_ENABLED ? (process.env.EXP_LYRICS_GUIDANCE ?? "guided") : "optional",
});
export const LYRICS_CACHE_POLICY = `lyrics-r2-${LYRICS_ENABLED ? LYRICS_GUIDANCE : "off"}`;
