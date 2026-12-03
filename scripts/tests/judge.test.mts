import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

// Exercise the real CLI, replacing only the external model API.
function calibration(partial = false, quota = false, invalidTypes = false, scoreArtists?: string[], targetTracks?: number) {
  const dir = mkdtempSync(join(tmpdir(), 'a24-judge-'));
  mkdirSync(join(dir, 'evals/vibe'), { recursive: true });
  mkdirSync(join(dir, 'evals/results'), { recursive: true });
  writeFileSync(join(dir, 'evals/vibe/vibe_set.json'), JSON.stringify({ external_films: [], items: [
    { id: 'dev-a', split: 'dev', film_ids: ['moonlight'], artists: ['Alpha'] },
    { id: 'dev-b', split: 'dev', film_ids: ['pearl'], artists: ['Beta'] },
    { id: 'test-only', split: 'test', film_ids: ['x'], artists: ['Heldout'] },
  ] }));
  writeFileSync(join(dir, 'mock.mjs'), `
    import { appendFileSync } from 'node:fs';
    let calls = 0;
    globalThis.fetch = async (_url, init) => {
      const body = JSON.parse(init.body);
      const prompt = body.messages[0].content;
      appendFileSync(${JSON.stringify(join(dir, 'requests.jsonl'))}, JSON.stringify(body) + '\\n');
      if (${quota} && ++calls >= 2) return new Response(JSON.stringify({ error: { message: 'Free quota exhausted', code: 429 } }), { status: 429, headers: { 'content-type': 'application/json' } });
      const artists = prompt.split('Artists:\\n')[1].split('\\n\\n')[0].split('\\n').map(a => a.slice(2));
      const real = prompt.includes('Moonlight (') ? 'Alpha' : 'Beta';
      const scores = Object.fromEntries(artists.filter(a => !(${partial} && prompt.includes('Moonlight (') && a !== real)).map(a => [a, ${invalidTypes} ? (a === real ? '5' : true) : (a === real ? 5 : 1)]));
      return new Response(JSON.stringify({ id: 'fixture', object: 'chat.completion', choices: [{ index: 0, message: { role: 'assistant', content: JSON.stringify({ scores }) }, finish_reason: 'stop' }] }), { headers: { 'content-type': 'application/json' } });
    };
  `);
  try {
    const result = spawnSync(process.execPath, ['--import', join(dir, 'mock.mjs'), '--import', resolve('node_modules/tsx/dist/loader.mjs'), resolve('scripts/judge.mts'), '--calibrate'], {
      cwd: dir, encoding: 'utf8', timeout: quota ? 4000 : 15000,
      env: { ...process.env, GEMINI_API_KEY: 'test-placeholder', JUDGE_PRESET: 'gemma' },
    });
    assert.equal(result.status, 0, result.stderr);
    const date = new Date().toISOString().slice(0, 10);
    let scored: { results: { metrics: { judgeScore: number | null } }[]; judge: { complete: boolean; meanScore: number | null } } | undefined;
    if (scoreArtists) {
      const scorePath = join(dir, 'run.json');
      writeFileSync(scorePath, JSON.stringify({ ...(targetTracks ? { summary: { targetTracks } } : {}), results: [{ id: 'dev-a', picks: scoreArtists.map(artist => ({artist})), metrics: {} }] }));
      const scoring = spawnSync(process.execPath, ['--import', join(dir, 'mock.mjs'), '--import', resolve('node_modules/tsx/dist/loader.mjs'), resolve('scripts/judge.mts'), '--score', scorePath], { cwd: dir, encoding: 'utf8', timeout: 15000, env: {...process.env, GEMINI_API_KEY: 'test-placeholder', JUDGE_PRESET: 'gemma'} });
      assert.equal(scoring.status, 0, scoring.stderr);
      scored = JSON.parse(readFileSync(scorePath, 'utf8'));
    }
    return { scored, requests: readFileSync(join(dir, 'requests.jsonl'), 'utf8'), result: JSON.parse(readFileSync(join(dir, `evals/results/${date}-judge-calibration.json`), 'utf8')) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('calibration never sends held-out answer artists to the judge', () => {
  const run = calibration();
  assert.equal(run.requests.includes('Heldout'), false);
  assert.equal(run.result.keep, true);
});

test('incomplete judge responses cannot qualify a judge for adoption', () => {
  assert.equal(calibration(true).result.keep, false);
});

// A quota failure must preserve earlier scores instead of sleeping/retrying.
test('calibration stops on quota exhaustion and preserves completed items', () => {
  const run = calibration(false, true);
  assert.equal(run.result.complete, false);
  assert.equal(run.result.keep, false);
  assert.equal(run.result.perItem.length, 1);
  assert.equal(run.requests.trim().split('\n').length, 2);
});

test('string and boolean scores cannot qualify the judge', () => {
  assert.equal(calibration(false, false, true).result.keep, false);
});

test('run scoring cannot average an incomplete artist response into a valid score', () => {
  const run = calibration(true, false, false, [...Array(14).fill('Alpha'), 'Beta']).scored!;
  assert.equal(run.results[0].metrics.judgeScore, null);
  assert.equal(run.judge.complete, false);
});

test('short playlists are excluded from completed-playlist judge scoring', () => {
  const run = calibration(false, false, false, Array(14).fill('Alpha')).scored!;
  assert.equal(run.judge.meanScore, null);
  assert.equal(run.judge.complete, false);
});

test('a run scores playlists of the length it was generated for', () => {
  const run = calibration(false, false, false, Array(10).fill('Alpha'), 10).scored!;
  assert.equal(run.results[0].metrics.judgeScore, 5);
  assert.equal(run.judge.complete, true);
});

test('a fifteen-track playlist does not count as complete in a ten-track run', () => {
  const run = calibration(false, false, false, Array(15).fill('Alpha'), 10).scored!;
  assert.equal(run.judge.meanScore, null);
  assert.equal(run.judge.complete, false);
});
