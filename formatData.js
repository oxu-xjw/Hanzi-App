/**
 * Reads raw_hsk.json and writes data.js with export const VOCAB_DB = [...]
 *
 * Run from project root:
 *   node formatData.js
 */

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const INPUT = path.join(ROOT, 'raw_hsk.json');
const OUTPUT = path.join(ROOT, 'data.js');

/** HSK integer from the first `new-X` token in level[] (spec). */
function extractHsk(levelArr) {
  if (!Array.isArray(levelArr) || levelArr.length === 0) return null;
  let best = null;
  for (const s of levelArr) {
    const m = typeof s === 'string' && s.match(/^new-(\d+)$/);
    if (m) {
      const v = parseInt(m[1], 10);
      if (best == null || v < best) best = v;
    }
  }
  return best;
}

function mapEntry(raw, indexByHsk) {
  const word = raw.simplified;
  if (!word || typeof word !== 'string') return null;

  const form0 = raw.forms && raw.forms[0];
  if (!form0) return null;

  const pinyin = (form0.transcriptions && form0.transcriptions.pinyin) || '';
  const meanings = Array.isArray(form0.meanings) ? form0.meanings : [];
  const def = meanings.map(String).join(' / ');

  const hsk = extractHsk(raw.level);
  if (hsk == null || !Number.isFinite(hsk)) return null;

  const freq = typeof raw.frequency === 'number' ? raw.frequency : parseInt(raw.frequency, 10) || 0;

  const n = (indexByHsk[hsk] = (indexByHsk[hsk] || 0) + 1);
  const id = `V${hsk}_${String(n).padStart(3, '0')}`;

  return { id, word, pinyin, def, hsk, freq };
}

function main() {
  const json = fs.readFileSync(INPUT, 'utf8');
  const rawList = JSON.parse(json);
  if (!Array.isArray(rawList)) {
    console.error('Expected raw_hsk.json to be a JSON array.');
    process.exit(1);
  }

  const indexByHsk = {};
  const vocab = [];
  let skipped = 0;

  for (const raw of rawList) {
    const row = mapEntry(raw, indexByHsk);
    if (row) vocab.push(row);
    else skipped++;
  }

  const lines = vocab.map((o) => `  ${JSON.stringify(o)}`);
  const fileBody = `export const VOCAB_DB = [\n${lines.join(',\n')}\n];\n`;

  fs.writeFileSync(OUTPUT, fileBody, 'utf8');
  console.log(`Wrote ${vocab.length} entries to ${path.basename(OUTPUT)} (${skipped} skipped).`);
}

main();
