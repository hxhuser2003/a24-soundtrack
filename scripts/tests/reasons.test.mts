import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

// lib/reasons.ts imports without file extensions, so it runs under tsx in a
// child process; each case comes back as JSON.
type Case = { why: string; artists?: string[]; artist?: string; title?: string; onRepeat?: string; strip?: boolean };
type Result = { problems: { kind: string; title?: string }[]; stripped?: string };

function check(cases: Case[]): Result[] {
  const dir = mkdtempSync(join(tmpdir(), 'a24-reasons-'));
  const main = join(dir, 'main.mts');
  writeFileSync(main, `
    import { whyProblems, stripProblems } from ${JSON.stringify(pathToFileURL(resolve('lib/reasons.ts')).href)};
    const picked = [{id: 'moonlight', title: 'Moonlight', year: 2016}];
    const out = ${JSON.stringify(cases)}.map((c) => {
      const ctx = {picked, onRepeat: c.onRepeat ?? '', artists: c.artists ?? [],
        track: {title: c.title ?? 'Fixture Song', artist: c.artist ?? 'Fixture Artist', album: 'Fixture Album'}};
      const problems = whyProblems(c.why, ctx);
      return c.strip ? {problems, stripped: stripProblems(c.why, problems, ctx)} : {problems};
    });
    console.log(JSON.stringify(out));
  `);
  try {
    const run = spawnSync(process.execPath, ['--import', resolve('node_modules/tsx/dist/loader.mjs'), main], {encoding: 'utf8', timeout: 15000});
    assert.equal(run.status, 0, run.stderr);
    return JSON.parse(run.stdout);
  } finally { rmSync(dir, {recursive: true, force: true}); }
}

const films = (r: Result) => r.problems.filter(p => p.kind === 'film').map(p => p.title);

test('one-word titles inside band names or ordinary phrases are not flagged', () => {
  const results = check([
    {why: 'Smoky soul in the spirit of Amy Winehouse.'},
    {why: 'Soft synths that recall Men I Trust.'},
    {why: 'Heavy riffs that recall Lamb of God.', artists: ['Lamb of God']},
    {why: 'Loud and political, close to Public Enemy.'},
    {why: 'Grunge guitars, close to Pearl Jam.'},
    {why: 'A slow Tuesday song for the drive home.'},
    {why: 'Looping synth arpeggios under a soft voice.'},
  ]);
  for (const r of results) assert.deepEqual(r.problems, []);
});

test('real mentions of unpicked titles are still caught', () => {
  const results = check([
    {why: "It sounds like Pearl's porch at dusk."},
    {why: 'Bright and eerie, like Midsommar.'},
    {why: 'It plays like the Lady Bird kitchen.'},
    {why: 'The kind of song you hear in "Pearl" at the end.'},
    {why: 'A slow burn (Pearl, mostly) with strings.'},
    {why: 'Dark and sad, like Tuesday.'},
  ]);
  assert.deepEqual(results.map(films), [['Pearl'], ['Midsommar'], ['Lady Bird'], ['Pearl'], ['Pearl'], ['Tuesday']]);
});

test('a one-word title at the start of the text or of a sentence is not flagged', () => {
  const results = check([
    {why: 'Waves of grief under a bright beat.'},
    {why: 'Quiet guitar. Room tone and tape hiss.'},
  ]);
  for (const r of results) assert.deepEqual(r.problems, []);
});

test('repeat claims need "repeat" or "on loop", not "looping"', () => {
  const results = check([
    {why: 'Close to the song you have on repeat.'},
    {why: 'Like the song you keep on loop.'},
    {why: 'Looping synth arpeggios under a soft voice.'},
    {why: 'Close to the song you have on repeat.', onRepeat: 'Pink + White'},
  ]);
  assert.deepEqual(results.map(r => r.problems.map(p => p.kind)), [['repeat'], ['repeat'], [], []]);
});

test('stripping uses the blanked view: a clause is not dropped for a legitimate name', () => {
  const [r] = check([{
    why: 'Pearl Jam-style guitars, slow and heavy, like the porch in Pearl.',
    artists: ['Pearl Jam'],
    strip: true,
  }]);
  assert.deepEqual(films(r), ['Pearl']);
  assert.equal(r.stripped, 'Pearl Jam-style guitars, slow and heavy.');
});

test('stripping that leaves under three words gives an empty reason', () => {
  const [r] = check([{why: 'Just like Midsommar.', strip: true}]);
  assert.deepEqual(films(r), ['Midsommar']);
  assert.equal(r.stripped, '');
});
