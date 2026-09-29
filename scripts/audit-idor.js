#!/usr/bin/env node
/**
 * Task 1 — Audit: find all findUnique/findFirst calls that use only an id
 * parameter (where: { id: req.param... }) without gym/owner/participant scoping.
 */
const fs = require('fs');
const path = require('path');

const controllersDir = path.join(__dirname, '..', 'm3dl-backend', 'src', 'controllers');
const files = fs.readdirSync(controllersDir).filter(f => f.endsWith('.js')).sort();

const PREVIEW_CTX = 3; // lines of context before/after inquiry
const results = [];

function lineWhere(paramExpr) {
  // Detect suspicious unscoped single-id where clauses.
  // e.g. where: { id: <expr>, } with no gymId/ownerId/participant/traineeId/keywords
  const bt = /id\s*:\s*(req\.params\.[a-zA-Z0-9_.]+|normalizeId\(req\.params\.[a-zA-Z0-9_.]+\))\s*(,|})/;
  return bt.test(paramExpr);
}

for (const file of files) {
  const full = path.join(controllersDir, file);
  const lines = fs.readFileSync(full, 'utf8').split('\n');
  let i = 0;
  while (i < lines.length) {
    const raw = lines[i];
    const lookupRe = /findUnique|findFirst/;
    if (lookupRe.test(raw) && /where\s*:/.test(raw)) {
      // Collect full where block if inline; else likely multiline. Heuristic:
      const combined = raw.slice(raw.indexOf('{')).split('}')[0] || '';
      if (lineWhere(raw) || lineWhere(combined)) {
        // capture a preview window
        const start = Math.max(0, i - PREVIEW_CTX);
        const end = Math.min(lines.length, i + PREVIEW_CTX + 1);
        const preview = lines.slice(start, end).map((l, idx) => `${start + idx + 1}: ${l}\n`).join('');
        results.push({ file, line: i + 1, preview, raw });
      }
    }
    i++;
  }
}

// Now filter: a true risk should NOT contain gymId/ownerId/traineeId/participant/where scoping anywhere in the same call block.
const SAFE_TOKENS = ['gymId', 'ownerId', 'traineeId', 'userId', 'participant', 'coachId', 'isGlobal', 'isSuper'];

function isPotentialRisk(entry) {
  const block = entry.preview.toLowerCase();
  for (const tok of SAFE_TOKENS) {
    if (block.includes(tok)) return false;
  }
  return true;
}

const risks = results.filter(isPotentialRisk);

console.log('=== CONTROLLER AUDIT: findUnique / findFirst suspects ===\n');
if (risks.length === 0) {
  console.log('No unscoped single-id queries found with this heuristic.');
} else {
  for (const r of risks) {
    console.log(`\n### ${r.file}:${r.line}`);
    console.log(r.preview);
  }
}

console.log(`\nTotal files scanned: ${files.length}`);
console.log(`Potentially unscoped single-id matches: ${risks.length}`);
process.exit(0);