import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { PLAYLIST_TRACKS as K } from '../../lib/playlist';

test('quota exhaustion saves the current item and stops before the next persona', () => {
  const dir = mkdtempSync(join(tmpdir(), 'a24-eval-'));
  mkdirSync(join(dir, 'evals/vibe'), { recursive: true });
  writeFileSync(join(dir, 'evals/vibe/vibe_set.json'), JSON.stringify({ external_films: [], items: [
    { id: 'dev-a', split: 'dev', film_ids: ['moonlight'], artists: ['Alpha'] },
    { id: 'dev-b', split: 'dev', film_ids: ['pearl'], artists: ['Beta'] },
  ] }));
  writeFileSync(join(dir, 'mock.mjs'), `
    globalThis.fetch = async (url) => String(url).includes('generativelanguage')
      ? new Response(JSON.stringify({ error: { message: 'Free tier quota exhausted; retry in 1h', code: 429 } }), { status: 429, headers: { 'content-type': 'application/json' } })
      : new Response(JSON.stringify({ data: [] }), { headers: { 'content-type': 'application/json' } });
  `);
  try {
    const cli = ['--import', join(dir, 'mock.mjs'), '--import', resolve('node_modules/tsx/dist/loader.mjs'), resolve('scripts/eval.mts'), '--set', 'vibe-dev', '--label', 'fixture'];
    const options = { cwd: dir, encoding: 'utf8' as const, timeout: 15000, env: { ...process.env, GEMINI_API_KEY: 'test-placeholder', LLM_PROVIDER: 'gemini', LLM_MODEL: 'fixture-model' } };
    const child = spawnSync(process.execPath, cli, options);
    assert.equal(child.status, 0, child.stderr);
    const files = readdirSync(join(dir, 'evals/results'));
    const checkpoint = files.find(f => f.endsWith('.partial.json'))!;
    const saved = JSON.parse(readFileSync(join(dir, 'evals/results', checkpoint), 'utf8'));
    assert.equal(saved.results.length, 1);
    assert.equal(saved.results[0].id, 'dev-a');
    const final = JSON.parse(readFileSync(join(dir, 'evals/results', files.find(f => !f.endsWith('.partial.json'))!), 'utf8'));
    assert.equal(final.summary.complete, false);
    assert.equal(final.summary.personasPlanned, 2);
    assert.equal(final.summary.personasCompleted, 0);
    const lastQuota = spawnSync(process.execPath, [...cli, '--limit', '1', '--label', 'last-quota'], options);
    assert.equal(lastQuota.status, 0, lastQuota.stderr);
    const lastFile = readdirSync(join(dir, 'evals/results')).find(f => f.endsWith('-last-quota.json'))!;
    const lastRun = JSON.parse(readFileSync(join(dir, 'evals/results', lastFile), 'utf8'));
    assert.equal(lastRun.summary.personasRun, 1);
    assert.equal(lastRun.summary.runFinished, false);
    const resumed = spawnSync(process.execPath, [...cli, '--resume', join(dir, 'evals/results', checkpoint)], options);
    assert.equal(resumed.status, 0, resumed.stderr);
    assert.match(resumed.stdout, /dev-a\s+FAILED/);
    const retried = JSON.parse(readFileSync(join(dir, 'evals/results', checkpoint), 'utf8'));
    assert.equal(Array.isArray(retried.priorQuotaAttempts), true);
    assert.equal(retried.priorQuotaAttempts.length, 1);
    assert.match(retried.priorQuotaAttempts[0].error, /quota/i);
    const endpointChanged = spawnSync(process.execPath, [...cli, '--resume', join(dir, 'evals/results', checkpoint)], { ...options, env: { ...options.env, LLM_BASE_URL: 'https://different.example/v1' } });
    assert.notEqual(endpointChanged.status, 0);
    assert.match(endpointChanged.stderr, /inputs\/configuration do not match/);
    const changed = spawnSync(process.execPath, [...cli, '--resume', join(dir, 'evals/results', checkpoint)], { ...options, env: { ...options.env, EXP_MAX_SCORE_PICKS: '0' } });
    assert.notEqual(changed.status, 0);
    assert.match(changed.stderr, /inputs\/configuration do not match/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('resume preserves observed non-quota failures without selective reruns and rejects edited inputs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'a24-resume-'));
  mkdirSync(join(dir, 'evals/vibe'), { recursive: true });
  const data = { external_films: [], items: [
    { id: 'dev-a', split: 'dev', film_ids: ['moonlight'], artists: ['Alpha'] },
    { id: 'dev-b', split: 'dev', film_ids: ['pearl'], artists: ['Beta'] },
  ] };
  const dataPath = join(dir, 'evals/vibe/vibe_set.json');
  writeFileSync(dataPath, JSON.stringify(data));
  const log = join(dir, 'calls.jsonl');
  const fixture = join(dir, 'agent.mjs');
  writeFileSync(fixture, `
    import { appendFileSync, existsSync, readFileSync } from 'node:fs';
    export async function runAgent(input, emit) {
      const id = input.films[0].id;
      const prior = existsSync(${JSON.stringify(log)}) ? readFileSync(${JSON.stringify(log)}, 'utf8').trim().split('\\n').filter(x => x === id).length : 0;
      appendFileSync(${JSON.stringify(log)}, id + '\\n');
      for (let round = 1; round <= (id === 'moonlight' ? 7 : 1); round++) emit({ type: 'thinking', round });
      const profile = { type: 'profile', archetype: 'Fixture', tagline: 'Fixture', portrait: 'Fixture', axes: {}, films: [id] };
      const track = n => ({ type: 'track', track: { id: 'fixture:' + n, title: 'Track ' + n, artist: n === 0 ? (id === 'moonlight' ? 'Alpha' : 'Beta') : 'Artist ' + n, signal: 'theme', why: 'Fixture' } });
      emit(profile);
      emit(track(100));
      emit(track(101));
      emit(profile); // The replacement playlist must clear the first attempt.
      const count = id === 'pearl' && prior === 0 ? ${K - 1} : ${K};
      for (let n = 0; n < count; n++) emit(track(n));
      if (count === ${K - 1}) emit({ type: 'error', message: 'Generation token budget exhausted' });
      else emit({ type: 'done', rounds: 1, toolCalls: 0, poolSize: 30, rejected: 0, prefetchSeconds: 0, turnSeconds: [0.01] });
    }
  `);
  const preload = join(dir, 'preload.mjs');
  writeFileSync(preload, `
    import { registerHooks } from 'node:module';
    import { pathToFileURL } from 'node:url';
    registerHooks({ resolve(specifier, context, next) {
      const resolved = next(specifier, context);
      if (resolved.url.endsWith('/lib/agent.ts')) return { url: pathToFileURL(${JSON.stringify(fixture)}).href, shortCircuit: true };
      return resolved;
    } });
  `);
  const args = ['--import', preload, '--import', resolve('node_modules/tsx/dist/loader.mjs'), resolve('scripts/eval.mts'), '--set', 'vibe-dev', '--label', 'fixture'];
  const options = { cwd: dir, encoding: 'utf8' as const, timeout: 15000, env: { ...process.env, LLM_PROVIDER: 'gemini' } };
  try {
    const initial = spawnSync(process.execPath, args, options);
    assert.equal(initial.status, 0, initial.stderr);
    const files = readdirSync(join(dir, 'evals/results'));
    const finalPath = join(dir, 'evals/results', files.find(f => !f.endsWith('.partial.json'))!);
    const checkpoint = join(dir, 'evals/results', files.find(f => f.endsWith('.partial.json'))!);
    let run = JSON.parse(readFileSync(finalPath, 'utf8'));
    assert.equal(run.summary.personasCompleted, 1, initial.stdout + JSON.stringify(run.results));
    assert.equal(run.summary.targetTracks, K);
    assert.match(initial.stdout, new RegExp(`exact-${K} playlists`));
    assert.equal(run.results[0].picks.length, K);
    assert.equal(run.results[0].picks.some((p: { title: string }) => p.title === 'Track 100'), false);
    assert.equal(run.results[1].picks.length, K - 1);
    const resumed = spawnSync(process.execPath, [...args, '--resume', checkpoint], options);
    assert.equal(resumed.status, 0, resumed.stderr);
    assert.deepEqual(readFileSync(log, 'utf8').trim().split('\n'), ['moonlight', 'pearl']);
    run = JSON.parse(readFileSync(finalPath, 'utf8'));
    assert.equal(run.summary.complete, false);
    assert.equal(run.summary.personasCompleted, 1);
    assert.equal(run.summary.runFinished, true);
    assert.equal(run.results[1].picks.length, K - 1);
    assert.match(run.results[1].error, /token budget exhausted/);
    assert.equal(run.summary.guardrails.modelCallsMax, 7);
    assert.match(resumed.stdout, /model calls .*max 7 \[FAIL\]/);
    data.items[0].artists = ['Changed'];
    writeFileSync(dataPath, JSON.stringify(data));
    const changed = spawnSync(process.execPath, [...args, '--resume', checkpoint], options);
    assert.notEqual(changed.status, 0);
    assert.match(changed.stderr, /inputs\/configuration do not match/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
