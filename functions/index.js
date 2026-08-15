/**
 * OPTION A — Firebase Cloud Functions
 *
 * A scheduled (pub/sub) function that runs every night, downloads AMFI's
 * daily NAV file, parses it, and OVERWRITES a single Firestore document
 * with the new data — so each run fully replaces yesterday's data with
 * today's. Wire this up alongside the Phase 12 firebase-sync.js scaffold
 * already in your project.
 *
 * SETUP:
 *   1. `npm install -g firebase-tools` (if you don't have it)
 *   2. From your project root: `firebase init functions` (choose your
 *      existing Firebase project — the same one firebase-config.js points to)
 *   3. Copy this file into the generated `functions/index.js`
 *   4. `cd functions && npm install node-fetch@2`
 *   5. `firebase deploy --only functions`
 *
 * That's it — Firebase's own infrastructure runs this every night, whether
 * or not anyone has your site open, and whether or not your computer is on.
 */

const { onSchedule } = require('firebase-functions/v2/scheduler');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const fetch = require('node-fetch');

initializeApp();
const db = getFirestore();

const AMFI_URL = 'https://www.amfiindia.com/spages/NAVAll.txt';

/**
 * AMFI's file is semicolon-separated, grouped by AMC, with header/blank
 * lines mixed in. A real data row looks like:
 *   Scheme Code;ISIN Div Payout;ISIN Div Reinvest;Scheme Name;Net Asset Value;Date
 */
function parseNavAll(text) {
  const rows = [];
  for (const line of text.split('\n')) {
    const parts = line.split(';').map((s) => s.trim());
    if (parts.length !== 6) continue; // skip AMC headers / blank lines
    const [schemeCode, isinPayout, isinGrowth, schemeName, nav, date] = parts;
    if (schemeCode === 'Scheme Code' || !schemeCode) continue; // header row
    const navNum = parseFloat(nav);
    if (Number.isNaN(navNum)) continue;
    rows.push({
      schemeCode,
      isinPayout: isinPayout || null,
      isinGrowth: isinGrowth || null,
      schemeName,
      nav: navNum,
      date,
    });
  }
  return rows;
}

exports.syncAmfiNav = onSchedule(
  {
    schedule: '30 1 * * *', // 1:30 AM every day
    timeZone: 'Asia/Kolkata', // AMFI publishes on IST; adjust if you want a different local time
    retryCount: 2,
  },
  async () => {
    const res = await fetch(AMFI_URL);
    if (!res.ok) throw new Error(`AMFI fetch failed: ${res.status}`);
    const text = await res.text();
    const schemes = parseNavAll(text);

    if (schemes.length === 0) {
      throw new Error('Parsed 0 schemes — AMFI file format may have changed, aborting to avoid wiping good data.');
    }

    // Overwrite (not append) — this IS the "delete old, store new" step.
    // One document keeps reads cheap; swap to per-scheme docs in a
    // collection if you need to query individual schemes server-side.
    await db.collection('amfi').doc('latestNav').set({
      updatedAt: Date.now(),
      count: schemes.length,
      schemes,
    });

    console.log(`Synced ${schemes.length} schemes from AMFI.`);
  }
);
