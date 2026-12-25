// Checks the form of the school files. It never checks whether an answer is right.
// Run: node eval/schools/validate.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const KEYS = ['id', 'sourceUrl', 'retrievedAt', 'text', 'exampleQuote', 'situation', 'statedAnswer'];
const files = readdirSync(dir).filter((f) => /^\d+\.json$/.test(f)).sort();
const problems = [];
const urls = new Map();

for (const file of files) {
  const bad = (message) => problems.push(`${file}: ${message}`);
  const raw = readFileSync(join(dir, file), 'utf8');
  let d;
  try {
    d = JSON.parse(raw);
  } catch (error) {
    bad(`not valid JSON (${error.message})`);
    continue;
  }
  const missing = KEYS.filter((k) => typeof d[k] !== 'string' || d[k].trim() === '');
  if (missing.length) {
    bad(`missing or empty: ${missing.join(', ')}`);
    continue;
  }
  const extra = Object.keys(d).filter((k) => !KEYS.includes(k));
  if (extra.length) bad(`unexpected fields: ${extra.join(', ')}`);
  if (`${d.id}.json` !== file) bad('id does not match the file name');
  if (!/^https?:\/\//.test(d.sourceUrl)) bad('sourceUrl is not a web address');
  if (Number.isNaN(Date.parse(d.retrievedAt))) bad('retrievedAt is not a date');
  if (raw.includes('\r') || KEYS.some((k) => d[k].includes('\r'))) bad('has CR line endings');
  if (d.text.length >= 12000) bad(`text is ${d.text.length} characters, limit is under 12000`);
  if (!d.text.includes(d.exampleQuote)) bad('exampleQuote is not in text');
  if (!d.exampleQuote.includes(d.statedAnswer)) bad('statedAnswer is not in exampleQuote');
  if (d.text.trim() === d.exampleQuote.trim()) bad('text holds nothing but the example');
  if (/[\w.+-]+@[\w-]+\.\w+/.test(d.text)) bad('text has an email address');
  if (/\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/.test(d.text)) bad('text has a phone number');
  if (urls.has(d.sourceUrl)) bad(`same sourceUrl as ${urls.get(d.sourceUrl)}`);
  urls.set(d.sourceUrl, file);
}

if (files.length === 0) problems.push('no school files found');
for (const p of problems) console.error(p);
console.log(`${files.length} files checked, ${problems.length} problems`);
process.exit(problems.length ? 1 : 0);
