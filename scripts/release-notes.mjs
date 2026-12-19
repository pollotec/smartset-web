// Print the CHANGELOG.md entry for a version, for the GitHub release notes.
// Fails if the version doesn't match package.json or has no entry, so a
// release can't go out with the wrong number or empty notes.
//
// Usage: node scripts/release-notes.mjs 1.0.0

import { readFileSync } from 'node:fs';

export function changelogEntry(changelog, version) {
  const lines = changelog.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## [${version}]`));
  if (start < 0) return null;
  let end = lines.findIndex((l, i) => i > start && (l.startsWith('## [') || /^\[[^\]]+\]: /.test(l)));
  if (end < 0) end = lines.length;
  const body = lines.slice(start + 1, end).join('\n').trim();
  return body || null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const version = process.argv[2];
  const root = new URL('..', import.meta.url);
  const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
  if (version !== pkg.version) {
    console.error(`Tag version ${version} doesn't match package.json (${pkg.version}).`);
    process.exit(1);
  }
  const notes = changelogEntry(readFileSync(new URL('CHANGELOG.md', root), 'utf8'), version);
  if (!notes) {
    console.error(`CHANGELOG.md has no entry for ${version}.`);
    process.exit(1);
  }
  console.log(notes);
}
