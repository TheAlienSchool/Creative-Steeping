// Bracket grammar check (Build Plan §6.5).
// On Creative Steeping, square brackets mean "you can press this": [ LOCATE YOUR SELF ].
// Headings, states and names carry no brackets. This script finds bracketed text in JSX
// that does not sit inside a control (a <button>, an <a>, role="button", or an onClick).
//
// Phase 0 checks the threshold, the portal and the Hexagong. Add files to CHECKED as each
// surface is brought into the grammar.
//
// Usage: node scripts/check-brackets.mjs   (exits 1 when it finds a label in brackets)

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const CHECKED = ['App.jsx', 'Hexagong.jsx'];

// Bracketed text on its own in JSX: "[ WORDS ]" with spaces inside the brackets.
const BRACKETED = /(^|>)\s*(?:<b>)?\[ [^\]{}]+ \](?:<\/b>)?\s*(<|$)/;
const OPEN_TAG = /<([A-Za-z][\w.]*)\b/g;

// Inline wrappers that sit inside a control and carry no meaning of their own.
const INLINE_WRAPPERS = new Set(['b', 'OrientationTerm']);

const findings = [];

for (const file of CHECKED) {
  const lines = readFileSync(join(root, file), 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (!BRACKETED.test(line) || /console\.|\/\//.test(line.split('[')[0])) return;

    // Walk back to the nearest enclosing element that is not <b>, and read its opening tag.
    let tagText = '';
    for (let j = i; j >= Math.max(0, i - 30); j--) {
      const before = j === i ? line.slice(0, line.indexOf('[')) : lines[j];
      const tags = [...before.matchAll(OPEN_TAG)].map((m) => m[1]).filter((t) => !INLINE_WRAPPERS.has(t));
      if (tags.length) {
        tagText = lines.slice(j, i + 1).join('\n');
        tagText = tagText.slice(tagText.lastIndexOf('<' + tags[tags.length - 1]));
        break;
      }
    }
    const isControl = /^<(button|a|motion\.button)\b/.test(tagText) || /role=["']button["']|onClick=/.test(tagText);
    if (!isControl) findings.push(`${file}:${i + 1}  ${line.trim()}`);
  });
}

if (findings.length) {
  console.log('Bracketed labels found. Brackets mean an action; remove them from headings, states and names:\n');
  findings.forEach((f) => console.log('  ' + f));
  process.exit(1);
}
console.log(`Bracket grammar holds in ${CHECKED.join(', ')}.`);
