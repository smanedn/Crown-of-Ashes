import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TESTS } from './suite.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sharedDir = path.resolve(__dirname, '..', 'shared');

for (const t of TESTS) {
  test(t.name, () => {
    t.fn();
  });
}

test('shared/ purity guard: no Math.random, Date.now, timers, or DOM globals', () => {
  const forbidden = [
    /\bMath\.random\b/,
    /\bDate\.now\b/,
    /\bperformance\.now\b/,
    /\bsetTimeout\b/,
    /\bsetInterval\b/,
    /\brequestAnimationFrame\b/,
    /\bdocument\b/,
    /\bwindow\b/,
    /\blocalStorage\b/,
    /\bsessionStorage\b/,
  ];

  const files = fs.readdirSync(sharedDir).filter(f => f.endsWith('.js'));
  assert.ok(files.length > 0, 'shared/ must contain JS modules');

  for (const file of files) {
    const src = fs.readFileSync(path.join(sharedDir, file), 'utf8');
    for (const pattern of forbidden) {
      assert.equal(
        pattern.test(src),
        false,
        `Forbidden non-deterministic/browser reference ${pattern} found in shared/${file}`
      );
    }
  }
});
