/**
 * amfi-nav.js — reads the nightly-refreshed AMFI NAV snapshot.
 * Pairs with functions/index.js (Option A, Firebase Cloud Functions).
 *
 * This is a READ-ONLY client. It never fetches AMFI directly (browsers
 * are blocked by CORS anyway) — it just reads whatever the Cloud
 * Function last wrote to Firestore.
 *
 * Usage (after CloudStorage.init() has already run on the page):
 *   const { updatedAt, schemes } = await AmfiNav.getLatest();
 */
const AmfiNav = {
  async getLatest() {
    const mods = window.__firebaseModules;
    const db = window.CloudStorage && window.CloudStorage._db;
    if (!mods || !db) {
      console.error('AmfiNav.getLatest: Firebase not initialized — call CloudStorage.init() first.');
      return null;
    }
    const ref = mods.doc(db, 'amfi', 'latestNav');
    const snap = await mods.getDoc(ref);
    return snap.exists() ? snap.data() : null;
  },

  /** Look up one scheme by its AMFI scheme code from an already-fetched snapshot. */
  findScheme(snapshot, schemeCode) {
    if (!snapshot) return null;
    return snapshot.schemes.find((s) => s.schemeCode === String(schemeCode)) || null;
  },
};

window.AmfiNav = AmfiNav;
