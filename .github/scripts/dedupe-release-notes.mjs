// Collapses repeated bumps of one dependency in release-please output, which
// has no option for it: ten "update dependency hono to vX" lines become the
// one that merged last. Reads a release PR body or CHANGELOG.md on stdin and
// writes it to stdout with only the newest version section changed.
//
// "Last" is decided by commit order, so this needs a full-history checkout of
// main. The list itself is sorted as text (v2.1.6 lands after v2.1.13), and PR
// numbers mislead when an old major-bump PR merges after newer minor ones.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const VERSION_HEADING = /^#{2,3} \[?\d+\.\d+\.\d+/;
// * **deps:** update dependency hono to v5.0.4 ([#414](…)) ([e4816cf](…/commit/<sha>))
const BUMP =
  /^\* (?:\*\*[^*]+:\*\* )?(update .+?) to \S+(?: \[security\])? \(.*\/commit\/([0-9a-f]{40})\)/;

const age = new Map(
  execFileSync('git', ['rev-list', 'HEAD'], { encoding: 'utf8', maxBuffer: 2 ** 28 })
    .trim()
    .split('\n')
    .map((sha, index) => [sha, index]),
);

const lines = readFileSync(0, 'utf8').split('\n');
const start = lines.findIndex((line) => VERSION_HEADING.test(line));
const next = lines.findIndex((line, i) => i > start && VERSION_HEADING.test(line));
const end = next === -1 ? lines.length : next;

const newest = new Map();
const drop = new Set();
let section = '';
for (let i = start; start !== -1 && i < end; i++) {
  if (lines[i].startsWith('### ')) section = lines[i];
  const [, dependency, sha] = BUMP.exec(lines[i]) ?? [];
  // A commit missing from history cannot be ordered, so its line is kept.
  if (!age.has(sha)) continue;
  const key = `${section}\n${dependency}`;
  const best = newest.get(key);
  if (best === undefined || age.get(sha) < best.age) {
    if (best) drop.add(best.line);
    newest.set(key, { age: age.get(sha), line: i });
  } else {
    drop.add(i);
  }
}

process.stdout.write(lines.filter((_, i) => !drop.has(i)).join('\n'));
