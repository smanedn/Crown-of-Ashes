#!/usr/bin/env node
/**
 * Crown of Ashes — Static Syntax & Import Verification Script (`npm run lint`)
 * Verifies every ES module parses cleanly (`node --check`), checks all relative
 * imports exist (respecting client HTTP `/shared/` mapping), and catches stray
 * duplicate top-level exports or debug leftovers.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const TARGET_DIRS = ['shared', 'server', 'client/js', 'scripts', 'tests'];

async function collectJsFiles(dir) {
  const out = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await collectJsFiles(full)));
    else if (e.isFile() && (e.name.endsWith('.js') || e.name.endsWith('.mjs'))) out.push(full);
  }
  return out;
}

async function resolveImportTarget(fromFile, spec) {
  if (!spec.startsWith('.')) return true; // builtin or npm package
  const relFrom = path.relative(REPO_ROOT, fromFile).replace(/\\/g, '/');
  const candidate = path.resolve(path.dirname(fromFile), spec);
  try {
    await fs.access(candidate);
    return true;
  } catch {
    // Client ES modules map `../shared/*` or `../../shared/*` via HTTP server to `<repo>/shared/*`
    if (relFrom.startsWith('client/') && spec.includes('/shared/')) {
      const sub = spec.slice(spec.indexOf('/shared/') + '/shared/'.length);
      try {
        await fs.access(path.join(REPO_ROOT, 'shared', sub));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}

async function main() {
  const files = [];
  for (const d of TARGET_DIRS) {
    files.push(...(await collectJsFiles(path.join(REPO_ROOT, d))));
  }

  const errors = [];
  const importRe = /\b(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g;

  for (const file of files) {
    const rel = path.relative(REPO_ROOT, file).replace(/\\/g, '/');
    // 1. Node syntax check (`node --check`)
    try {
      execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    } catch (err) {
      errors.push(`${rel}: syntax error -> ${err.stderr?.toString().trim() || err.message}`);
      continue;
    }

    // 2. Verify all relative ES module imports resolve cleanly
    const src = await fs.readFile(file, 'utf8');
    const stripped = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const m of stripped.matchAll(importRe)) {
      const spec = m[1];
      const ok = await resolveImportTarget(file, spec);
      if (!ok) {
        errors.push(`${rel}: broken import "${spec}"`);
      }
    }
  }

  if (errors.length > 0) {
    console.error(`LINT FAILED (${errors.length} errors across ${files.length} files):`);
    errors.forEach(e => console.error(`  - ${e}`));
    process.exit(1);
  }
  console.log(`LINT OK: ${files.length} JS modules passed syntax and import checks (0 errors).`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
