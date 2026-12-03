// Owner-adopted P19-C soft scene preferences (ADR-0025).
export const SCENE_GUIDANCE_ENABLED = process.env.EXP_SCENE_GUIDANCE !== "0";
export const SCENE_CACHE_POLICY = SCENE_GUIDANCE_ENABLED ? "scene-guided-p19c-v1" : "scene-label-v1";
const scenes=Object.freeze([
 {label:'Commuting',guidance:'Favor a portable, engaging flow and moderate, steady energy. Commuting does not specify transport mode; do not assume driving or a noisy environment.'},
 {label:'3 a.m.',guidance:'Favor quiet, intimate textures, restrained energy and comfortable low-volume listening; avoid abrupt, jarring changes unless their stated preferences call for them.'},
 {label:'Running',guidance:'Favor a steady beat, pronounced rhythmic drive and sustained energy that can support running. Do not assume a particular pace or a required BPM.'},
 {label:'Working',guidance:'Favor low distraction, smooth dynamics and a consistent flow. Where otherwise equally suitable, prefer less prominent vocals; do not assume all work requires instrumentals.'},
 {label:'Driving at night',guidance:'Favor a steady, atmospheric flow and moderate energy for night driving. Avoid making sleepiness or extreme agitation a recommendation goal; do not claim a song improves driving safety.'},
 {label:'Cooking',guidance:'Favor an inviting, lively groove and an easygoing flow that can accompany an active everyday task without demanding constant attention.'},
].map(scene => Object.freeze(scene)));
export function formatListeningMoment(moment: string, enabled = SCENE_GUIDANCE_ENABLED): string {
 if (!enabled || !moment.trim()) return moment;
 const scene = scenes.find(s => s.label.toLowerCase() === moment.trim().replace(/\s+/g, " ").toLowerCase());
 if (!scene) return moment;
 return `${scene.label}\nScene-aware selection guidance: ${scene.guidance} Treat these as soft preferences, not verified audio features or a universal rule. Preserve the films' themes and atmosphere and any explicit listener preferences. Apply the guidance while searching and choosing tracks, not only when writing reasons. Do not invent BPM, audio analysis or lyric evidence.`;
}
