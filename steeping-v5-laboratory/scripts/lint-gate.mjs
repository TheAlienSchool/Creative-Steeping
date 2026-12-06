// Lint gate (Build Plan §11.4).
// The portal carries older lint problems that predate the Steeping Arc. This gate holds the line:
// it fails only when a file has MORE errors than it had in the saved baseline, or when a file
// that was clean gains an error. Old problems are recorded, not forgiven: as files are cleaned,
// run with --update so the baseline steps down and can never quietly climb back.
//
// Usage:
//   node scripts/lint-gate.mjs            check against scripts/lint-baseline.json (exit 1 on new errors)
//   node scripts/lint-gate.mjs --update   write today's counts as the new baseline

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const baselinePath = join(root, 'scripts', 'lint-baseline.json');

let out;
try {
  out = execFileSync(process.execPath, [join(root, 'node_modules', 'eslint', 'bin', 'eslint.js'), '.', '-f', 'json'],
    { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
} catch (err) {
  out = err.stdout; // eslint exits 1 when it finds problems; the report is still on stdout
}

const counts = {};
for (const f of JSON.parse(out)) {
  if (f.errorCount > 0) counts[relative(root, f.filePath).replace(/\\/g, '/')] = f.errorCount;
}
const total = Object.values(counts).reduce((a, b) => a + b, 0);

if (process.argv.includes('--update') || !existsSync(baselinePath)) {
  writeFileSync(baselinePath, JSON.stringify({ total, files: counts }, null, 2) + '\n');
  console.log(`Lint baseline saved: ${total} errors in ${Object.keys(counts).length} files.`);
  process.exit(0);
}

const base = JSON.parse(readFileSync(baselinePath, 'utf8')).files;
const grew = Object.entries(counts)
  .filter(([file, n]) => n > (base[file] || 0))
  .map(([file, n]) => `  ${file}: ${base[file] || 0} → ${n}`);

if (grew.length) {
  console.log('New lint errors since the baseline. Run `npx eslint <file>` to see them:\n' + grew.join('\n'));
  process.exit(1);
}
const cleaned = Object.entries(base).filter(([file, n]) => (counts[file] || 0) < n).length;
console.log(`Lint gate holds: ${total} older errors, none new.` +
  (cleaned ? ` ${cleaned} file(s) improved; run with --update to lower the baseline.` : ''));
