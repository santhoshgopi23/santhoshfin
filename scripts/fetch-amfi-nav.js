/**
 * fetch-amfi-nav.js
 * Downloads AMFI's daily NAV file and OVERWRITES assets/data/amfi-nav.json
 * with fresh parsed data — this is the "delete old, store new" step.
 * Run by .github/workflows/amfi-nav-sync.yml every night, or manually:
 *   node scripts/fetch-amfi-nav.js
 */
const fs = require('fs');
const path = require('path');

const AMFI_URL = 'https://www.amfiindia.com/spages/NAVAll.txt';
const OUT_PATH = path.join(__dirname, '..', 'assets', 'data', 'amfi-nav.json');

function parseNavAll(text) {
  const rows = [];
  for (const line of text.split('\n')) {
    const parts = line.split(';').map((s) => s.trim());
    if (parts.length !== 6) continue; // skip AMC headers / blank lines
    const [schemeCode, isinPayout, isinGrowth, schemeName, nav, date] = parts;
    if (schemeCode === 'Scheme Code' || !schemeCode) continue; // header row
    const navNum = parseFloat(nav);
    if (Number.isNaN(navNum)) continue;
    rows.push({ schemeCode, isinPayout: isinPayout || null, isinGrowth: isinGrowth || null, schemeName, nav: navNum, date });
  }
  return rows;
}

async function main() {
  const res = await fetch(AMFI_URL);
  if (!res.ok) throw new Error(`AMFI fetch failed: ${res.status}`);
  const text = await res.text();
  const schemes = parseNavAll(text);

  if (schemes.length === 0) {
    throw new Error('Parsed 0 schemes — AMFI file format may have changed. Aborting without touching the existing file.');
  }

  const payload = { updatedAt: new Date().toISOString(), count: schemes.length, schemes };
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload)); // full overwrite, not an append
  console.log(`Wrote ${schemes.length} schemes to ${OUT_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1); // non-zero exit fails the Action so it won't commit bad data
});
