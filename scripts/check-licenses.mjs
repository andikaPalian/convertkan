// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ALLOWED_LICENSES = new Set([
  'MIT',
  'MIT-0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'BSD',
  '0BSD',
  'Apache-2.0',
  'ISC',
  'Zlib',
  'MPL-2.0',
  'LGPL-2.1',
  'LGPL-2.1-only',
  'LGPL-2.1-or-later',
  'LGPL-3.0',
  'LGPL-3.0-only',
  'LGPL-3.0-or-later',
  'GPL-2.0-or-later',
  'GPL-3.0',
  'GPL-3.0-only',
  'GPL-3.0-or-later',
  'AGPL-3.0',
  'AGPL-3.0-only',
  'AGPL-3.0-or-later',
  'BlueOak-1.0.0',
  'CC0-1.0',
  'CC-BY-4.0',
  'CC-BY-3.0',
  'Unlicense',
  'WTFPL',
  'Python-2.0',
  'OFL-1.1',
  'Artistic-2.0',
]);

const FORBIDDEN_PATTERNS = [/\bGPL-2\.0-only\b/i, /^GPL-2\.0$/i, /-NC\b/i, /non-?commercial/i];

function isLicenseExpressionAllowed(raw) {
  if (!raw || typeof raw !== 'string') return { ok: false, reason: 'missing license field' };
  const cleaned = raw.trim();
  if (cleaned === 'UNLICENSED') return { ok: false, reason: 'unlicensed' };
  for (const pattern of FORBIDDEN_PATTERNS) {
    if (pattern.test(cleaned)) {
      return { ok: false, reason: `forbidden license (${cleaned})` };
    }
  }
  const tokens = cleaned
    .replace(/[()]/g, ' ')
    .split(/\s+(?:OR|AND)\s+/i)
    .map((t) => t.trim())
    .filter(Boolean);

  if (/\s+OR\s+/i.test(cleaned)) {
    const anyAllowed = tokens.some((token) => ALLOWED_LICENSES.has(token));
    return anyAllowed
      ? { ok: true }
      : { ok: false, reason: `no allowed option in "${cleaned}"` };
  }

  for (const token of tokens) {
    if (!ALLOWED_LICENSES.has(token)) {
      return { ok: false, reason: `disallowed/unknown license token "${token}" in "${cleaned}"` };
    }
  }
  return { ok: true };
}

function normalizeLicense(pkg) {
  if (typeof pkg.license === 'string') return pkg.license;
  if (pkg.license && typeof pkg.license === 'object' && pkg.license.type) {
    return String(pkg.license.type);
  }
  if (Array.isArray(pkg.licenses)) {
    return pkg.licenses
      .map((item) => (typeof item === 'string' ? item : item?.type))
      .filter(Boolean)
      .join(' OR ');
  }
  return '';
}

function collectPackageJsonFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    if (entry === '.bin') continue;
    const full = join(dir, entry);
    let stats;
    try {
      stats = statSync(full);
    } catch {
      continue;
    }
    if (!stats.isDirectory()) continue;
    const pkgFile = join(full, 'package.json');
    if (existsSync(pkgFile)) {
      out.push(pkgFile);
    }
    if (entry.startsWith('@') || entry === '.pnpm') {
      collectPackageJsonFiles(full, out);
    }
    const nestedNodeModules = join(full, 'node_modules');
    if (entry !== 'node_modules' && existsSync(nestedNodeModules)) {
      collectPackageJsonFiles(nestedNodeModules, out);
    }
  }
  return out;
}

const root = resolve(process.cwd());
const pnpmStore = join(root, 'node_modules', '.pnpm');
const pkgFiles = collectPackageJsonFiles(pnpmStore);

const seen = new Set();
const violations = [];
let checkedCount = 0;

for (const file of pkgFiles) {
  let pkg;
  try {
    pkg = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    continue;
  }
  if (!pkg.name || pkg.private) continue;
  const key = `${pkg.name}@${pkg.version ?? '0.0.0'}`;
  if (seen.has(key)) continue;
  seen.add(key);
  checkedCount += 1;

  const license = normalizeLicense(pkg);
  const verdict = isLicenseExpressionAllowed(license);
  if (!verdict.ok) {
    violations.push({ key, license: license || '(missing)', reason: verdict.reason });
  }
}

if (violations.length > 0) {
  console.error(`License check FAILED (${violations.length} violation(s) out of ${checkedCount} packages):`);
  for (const v of violations) {
    console.error(`  - ${v.key}: ${v.license} — ${v.reason}`);
  }
  process.exit(1);
}

console.log(`License check PASSED: ${checkedCount} packages verified against AGPL-3.0-or-later allowlist.`);
