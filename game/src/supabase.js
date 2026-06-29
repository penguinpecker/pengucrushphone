// ═══════════════════════════════════════════════════════════════
//  SUPABASE — MOCK for the React Native / mobile WebView build.
//
//  Replaces the real @supabase/supabase-js client (network) with an
//  offline chainable stub, and serves a small fake leaderboard so the
//  Leaderboard popup has something to show. Player progress reads return
//  null, which makes progress.js fall back to its localStorage unlock
//  check — exactly what we want offline.
// ═══════════════════════════════════════════════════════════════

import { connectAGW, disconnectAGW, getAGWAddress, shortAddress, hasInjectedWallet, signInWithAGW, isSignedIn } from './agw.js';

// ── Chainable no-op client ───────────────────────────────────────
// Supports any builder chain (.from().select().eq().order().maybeSingle(),
// .upsert(), .rpc(), etc.) and is awaitable, resolving { data:null, error:null }.
function makeQuery() {
  const result = Promise.resolve({ data: null, error: null });
  const proxy = new Proxy(function () {}, {
    get(_t, prop) {
      if (prop === 'then') return result.then.bind(result);
      if (prop === 'catch') return result.catch.bind(result);
      if (prop === 'finally') return result.finally.bind(result);
      return () => proxy; // every builder method is chainable
    },
    apply() { return proxy; },
  });
  return proxy;
}

export const supabase = {
  from() { return makeQuery(); },
  rpc() { return makeQuery(); },
  channel() { return { on() { return this; }, subscribe() { return this; }, unsubscribe() {} }; },
  removeChannel() {},
  auth: { async getUser() { return { data: { user: null }, error: null }; } },
};

// ── Wallet helpers (mirror the real module) ──────────────────────
export function getWallet() { return getAGWAddress(); }

export async function ensureWallet() {
  const addr = getAGWAddress();
  if (addr) return addr;
  try { return await connectAGW(); } catch (_) { return null; }
}

export { connectAGW, disconnectAGW, shortAddress, hasInjectedWallet, signInWithAGW, isSignedIn };

// ── Reads ────────────────────────────────────────────────────────
export async function fetchPlayerProgress(_wallet) {
  // null → progress.js falls back to localStorage unlock check.
  return null;
}

/** A tiny fake leaderboard so the popup renders. Includes the mock player. */
export async function fetchLeaderboard(limit = 20) {
  const me = (getAGWAddress() || '0x0000000000000000000000000000000000000000').toLowerCase();
  const rand = (a, b) => Math.floor(a + Math.random() * (b - a));
  const fakeAddr = () => '0x' + Array.from({ length: 40 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  const rows = [
    { wallet_address: fakeAddr(), total_stars: 58, total_score: 184200, highest_level: 20 },
    { wallet_address: fakeAddr(), total_stars: 51, total_score: 162900, highest_level: 19 },
    { wallet_address: fakeAddr(), total_stars: 47, total_score: 151000, highest_level: 18 },
    { wallet_address: me,         total_stars: rand(6, 20), total_score: rand(12000, 40000), highest_level: rand(3, 8) },
  ];
  for (let i = 0; i < 14; i++) {
    rows.push({ wallet_address: fakeAddr(), total_stars: rand(1, 45), total_score: rand(3000, 140000), highest_level: rand(1, 17) });
  }
  rows.sort((a, b) =>
    (b.total_stars - a.total_stars) ||
    (b.total_score - a.total_score) ||
    (b.highest_level - a.highest_level));
  return rows.slice(0, limit);
}

// ── Writes (no-op) ───────────────────────────────────────────────
export async function saveLevelResult(_args) { return null; }

// ── Helpers ──────────────────────────────────────────────────────
export function buildMapProgress(progressArr) {
  const map = {};
  for (const p of progressArr || []) {
    map[p.level] = { stars: p.stars, best: p.best_score };
  }
  return map;
}
