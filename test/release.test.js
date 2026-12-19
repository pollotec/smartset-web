import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { changelogEntry } from '../scripts/release-notes.mjs';

test('CHANGELOG.md has notes for the version in package.json', () => {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  const notes = changelogEntry(readFileSync('CHANGELOG.md', 'utf8'), version);
  assert.ok(notes && notes.length > 200, `no changelog entry for ${version}`);
  assert.doesNotMatch(notes, /^## \[|^\[\d/m, 'entry ran into the next section');
});

test('release-notes script refuses a version that does not match package.json', () => {
  assert.throws(() => execFileSync(process.execPath, ['scripts/release-notes.mjs', '9.9.9'], { stdio: 'pipe' }));
});
