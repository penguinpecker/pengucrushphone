// ═══════════════════════════════════════════════════════════════
//  ON-CHAIN API — MOCK for the React Native / mobile WebView build.
//
//  The real onchain.js sends transactions to PenguCrushV2 on Abstract
//  via AGW session keys (which need the wallet popup that doesn't work in
//  a phone WebView). This stand-in fulfils the exact same export surface
//  but every "write" resolves instantly with a fake receipt, every
//  "read" returns null/empty (so inventory.js keeps its localStorage
//  state), and inventory-affecting actions (shop buys, starter pack,
//  spending a life on level start) are applied to the LOCAL inventory so
//  the HUD/shop stay believable.
//
//  No viem, no zksync, no session keys, no network.
// ═══════════════════════════════════════════════════════════════

import { getAGWAddress } from './agw.js';

// Constants kept identical to the real module (harmless string values).
export const PENGUCRUSH_ADDRESS = '0x06aCb91c46aD1359825560B19A9556118Aeb1896';
export const USDC_ADDRESS = '0x84A71ccD554Cc1b02749b35d22F684CC8ec987e1';
export const ABSTRACT_PAYMASTER = '';
export const CURRENCY = { ETH: 0, USDC: 1 };

// ── Deterministic fake SKU hashes (bytes32-ish hex) ──────────────
// Real module uses keccak256(name). The mock only needs values that are
// stable + unique per name, since nothing on-chain consumes them here.
const _skuCache = new Map();
export function sku(name) {
  if (_skuCache.has(name)) return _skuCache.get(name);
  // Simple FNV-1a → 64 hex chars, prefixed 0x.
  let h = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;
  }
  const hex = ('0x' + h.toString(16).padStart(8, '0').repeat(8)).slice(0, 66);
  _skuCache.set(name, hex);
  return hex;
}

function mockTxHash() {
  return '0x' + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
}

async function tick(ms = 220) { return new Promise((r) => setTimeout(r, ms)); }

// Dynamic import avoids the inventory.js ↔ onchain.js init cycle (inventory
// imports this module at top level).
async function inv() { return import('./inventory.js'); }

/** Resolve a generic gameplay write to a fake receipt after a small delay. */
async function fakeWrite(_label, extra = {}) {
  await tick();
  return { hash: mockTxHash(), receipt: { status: 'success', logs: [], blockNumber: 0n }, ...extra };
}

// ── Read cache no-op ─────────────────────────────────────────────
export function bustReadCache() {}

// ═══════════════════════════════════════════════════════════════
//  STARTER PACK — credit boosters locally, once.
// ═══════════════════════════════════════════════════════════════
const STARTER_FLAG = 'pengu_mock_starterpack_v1';
const STARTER_GRANT = 5; // generous so every booster is easy to test in the mock

async function grantStarterPackLocal() {
  try {
    if (localStorage.getItem(STARTER_FLAG)) return false;
    const I = await inv();
    for (const t of ['row', 'col', 'colorBomb', 'hammer', 'shuffle']) {
      I.addBooster(t, STARTER_GRANT);
    }
    localStorage.setItem(STARTER_FLAG, '1');
    return true;
  } catch (_) { return false; }
}

export async function readStarterPackClaimed(_player) {
  try { return !!localStorage.getItem(STARTER_FLAG); } catch (_) { return false; }
}

let _starterPackPromise = null;
export function ensureStarterPack() {
  if (_starterPackPromise) return _starterPackPromise;
  _starterPackPromise = (async () => {
    const already = await readStarterPackClaimed();
    if (already) return { claimed: true, reason: 'already' };
    await grantStarterPackLocal();
    return { claimed: true, reason: 'newly_claimed', tx: mockTxHash() };
  })();
  return _starterPackPromise;
}

export function claimStarterPack() {
  return (async () => { await grantStarterPackLocal(); return fakeWrite('claimStarterPack'); })();
}

// ═══════════════════════════════════════════════════════════════
//  GAMEPLAY WRITES — consume a local life where the chain would.
// ═══════════════════════════════════════════════════════════════
async function spendLifeLocal() {
  try { const I = await inv(); I.consumeLife(); } catch (_) {}
}

export function startLevel(_level) {
  return (async () => { await spendLifeLocal(); return fakeWrite('startLevel'); })();
}

export async function startLevelWithSetup(level) {
  await grantStarterPackLocal();
  await spendLifeLocal();
  return fakeWrite('startLevelWithSetup', { used: 'mock' });
}

export async function bootstrapBatch(_unusedLevel) {
  const newly = await grantStarterPackLocal();
  return { sessionAddress: null, included: { session: false, starter: newly } };
}

export async function submitLevel(_journal) {
  return fakeWrite('submitLevel');
}

export async function submitAndStartNext(_journal, _nextLevel) {
  // The "start next" half consumes a life, just like the real fused tx.
  await spendLifeLocal();
  return fakeWrite('submitAndStartNext');
}

export function claimRegen() { return fakeWrite('claimRegen'); }
export function cancelCrushPass() {
  return (async () => { try { const I = await inv(); I.cancelCrushPass(); } catch (_) {} return fakeWrite('cancelCrushPass'); })();
}

// ═══════════════════════════════════════════════════════════════
//  SHOP — credit local inventory, return a fake receipt.
// ═══════════════════════════════════════════════════════════════
export async function fetchShopQuote({ skuName, qty = 1, currency = 'ETH' }) {
  return { skuName, qty, currency, amount: '0', nonce: '0', deadline: 0, signature: '0xmock' };
}

function boosterTypeFromSku(skuName) {
  return String(skuName).replace(/^booster\./, '');
}

export async function buyBoosterETH(skuName, qty = 1) {
  try { const I = await inv(); I.addBooster(boosterTypeFromSku(skuName), qty); } catch (_) {}
  return fakeWrite('buyBoosterETH');
}
export const buyBoosterUSDC = buyBoosterETH;

export async function buyLivesETH(qty = 1) {
  try { const I = await inv(); I.addLives(qty > 0 ? qty : I.getMaxLives()); } catch (_) {}
  return fakeWrite('buyLivesETH');
}
export const buyLivesUSDC = buyLivesETH;

export async function buyCrushPassETH() {
  try { const I = await inv(); I.purchaseCrushPass(); } catch (_) {}
  return fakeWrite('buyCrushPassETH');
}
export const buyCrushPassUSDC = buyCrushPassETH;

const SPIN_PACK_SIZES = {
  'wheel.spins1': 1, 'wheel.spins10': 10, 'wheel.spins20': 20, 'wheel.spins50': 50, 'wheel.spins100': 100,
};
export async function buySpinPackETH(skuName) {
  try { const I = await inv(); I.addSpinCredits(SPIN_PACK_SIZES[skuName] || 1); } catch (_) {}
  return fakeWrite('buySpinPackETH');
}
export const buySpinPackUSDC = buySpinPackETH;

// ═══════════════════════════════════════════════════════════════
//  DAILY WHEEL — craft a receipt the map's parser decodes to a slot.
// ═══════════════════════════════════════════════════════════════
function wheelReceiptForSlot(slot) {
  // map.js readSlotIndexFromReceipt() falls back to parsing the 2nd 32-byte
  // word of a log's data; we encode the slot there so the wheel lands on it.
  const word0 = '0'.repeat(64);
  const word1 = Number(slot).toString(16).padStart(64, '0');
  return { status: 'success', blockNumber: 0n, logs: [{ address: PENGUCRUSH_ADDRESS, data: '0x' + word0 + word1, topics: [] }] };
}

export async function spinDailyWheel() {
  await tick();
  const slot = Math.floor(Math.random() * 6);
  return { hash: mockTxHash(), receipt: wheelReceiptForSlot(slot), slot, slotIndex: slot };
}

export async function spinPaidWheel() {
  try { const I = await inv(); I.consumeSpinCredit(); } catch (_) {}
  await tick();
  const slot = Math.floor(Math.random() * 6);
  return { hash: mockTxHash(), receipt: wheelReceiptForSlot(slot), slot, slotIndex: slot };
}

// ═══════════════════════════════════════════════════════════════
//  READS — return null/empty so inventory.js keeps local defaults.
// ═══════════════════════════════════════════════════════════════
export async function readLives(_player) { return null; }
export async function readPlayerStats(_player) { return null; }
export async function readBestResult(_player, _level) { return null; }
export async function readInventory(_player) { return null; }
export async function readCrushPass(_player) { return null; }
export async function readLastWheelDay(_player) { return null; }
export async function readSpinCredits(_player) { return null; }
export async function readSkuPriceUsdMicros(_skuName) { return null; }
