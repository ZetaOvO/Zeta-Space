#!/usr/bin/env node
// Copy the repository's Markdown docs and screenshots into docs/content/ so the
// GitHub Pages site can load them from its own origin, without external requests.
//
//   node docs/sync-content.mjs           copy files
//   node docs/sync-content.mjs --check   exit 1 if docs/content is out of date
//
// Run it after editing any *.md at the repository root or adding files to gallery/.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'docs', 'content');
const docs = [
  'README.md', 'README.en.md',
  'INSTALL.md', 'INSTALL.en.md',
  'DLSS5使用说明.md', 'DLSS5-GUIDE.en.md',
  'TECHNICAL.md', 'TECHNICAL.en.md',
  'ADAPTATION.md', 'ADAPTATION.en.md',
  'SCOPE.md', 'SCOPE.en.md'
];
const gallery = readdirSync(join(root, 'gallery')).filter(name => name.endsWith('.webp')).sort();
const files = [...docs, ...gallery.map(name => 'gallery/' + name)];
const check = process.argv.includes('--check');
let stale = 0;

for (const rel of files) {
  const src = join(root, rel);
  const dst = join(out, rel);
  const same = existsSync(dst) && readFileSync(src).equals(readFileSync(dst));
  if (same) continue;
  if (check) {
    console.log('out of date: docs/content/' + rel);
    stale++;
    continue;
  }
  mkdirSync(dirname(dst), { recursive: true });
  copyFileSync(src, dst);
  console.log('copied ' + rel);
}

if (check) {
  console.log(stale ? stale + ' file(s) out of date. Run: node docs/sync-content.mjs' : 'docs/content is up to date (' + files.length + ' files).');
  process.exit(stale ? 1 : 0);
}
console.log('docs/content synced (' + files.length + ' files).');
