#!/usr/bin/env node
//
// Verify the built site before it is deployed.
//
// The check exists because a broken asset URL fails silently. A wrong `url()` in
// the CSS made the bundled fonts 404, and the app simply rendered in a system
// font. Nothing threw, nothing logged, and the only symptom was the app looking
// different from the design.
//
// Run by `npm run build`.

import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const BASE = '/shopping-routine/';

const problems = [];

async function walk(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(path)));
    else files.push(path);
  }
  return files;
}

/** Resolve a URL the browser would request into a path inside dist. */
function toDistPath(url) {
  if (!url.startsWith(BASE)) return null;
  return join(DIST, url.slice(BASE.length));
}

const files = await walk(DIST);

// 1. Every url() in the CSS must resolve to a file that was built.
for (const file of files.filter((name) => name.endsWith('.css'))) {
  const css = await readFile(file, 'utf8');
  for (const match of css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
    const url = match[1].trim();
    if (url.startsWith('data:') || url.startsWith('http')) continue;

    const path = toDistPath(url);
    if (path === null) {
      problems.push(`${rel(file)}: url(${url}) is not under ${BASE}, so it will 404`);
    } else if (!existsSync(path)) {
      problems.push(`${rel(file)}: url(${url}) has no file at ${rel(path)}`);
    }
  }
}

// 2. The encrypted Product Base must be present, and the plaintext must not be.
if (!existsSync(join(DIST, 'data', 'products.enc'))) {
  problems.push('dist/data/products.enc is missing, so the app has no Product Base');
}
if (existsSync(join(DIST, 'data', 'products.json'))) {
  problems.push('dist/data/products.json exists: the plaintext Product Base would be published');
}

// 3. No purchase data may reach the artifact.
for (const file of files.filter((name) => /\.(json|html|js|css|txt)$/.test(name))) {
  if (file.endsWith('products.enc')) continue;
  const text = await readFile(file, 'utf8');
  for (const needle of ['art-id', 'Kundenbeleg', 'Trx. Ref-No']) {
    if (text.includes(needle)) problems.push(`${rel(file)} contains receipt data: "${needle}"`);
  }
}

function rel(path) {
  return path.slice(ROOT.length + 1);
}

if (problems.length > 0) {
  console.error('Build check failed:');
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}
console.log(`Build check passed: ${files.length} files, assets resolve, no plaintext.`);
