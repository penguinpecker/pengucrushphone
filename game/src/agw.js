// ═══════════════════════════════════════════════════════════════
//  AGW — MOCK for the React Native / mobile WebView build.
//
//  The real agw.js opens an Abstract Global Wallet login popup via
//  @privy-io/cross-app-connect. That popup cannot work inside a phone
//  WebView, so for the mobile build we replace the whole module with a
//  zero-dependency stand-in that behaves as if a wallet is already
//  connected and signed in. No Privy, no viem, no network.
//
//  Public API is identical to the original module so every importer
//  (entry.js, inventory.js, map.js, onchain.js, progress.js, supabase.js,
//  mid-game.js) keeps working unchanged.
// ═══════════════════════════════════════════════════════════════

// A deterministic fake smart-wallet address (0x + 40 hex) — passes the
// leaderboard's strict wallet-format regex in entry.js.
const MOCK_ADDRESS = '0x1234567890abcDEF1234567890aBcdef12345678';
const MOCK_SIGNER  = '0x0000000000000000000000000000000000c0ffee';

let _address = MOCK_ADDRESS;

// Persist so any code reading localStorage('pengu_wallet') agrees with us.
try { localStorage.setItem('pengu_wallet', MOCK_ADDRESS); } catch (_) {}
// Mark a signed-in session so isSignedIn() is true without a signature popup.
try {
  localStorage.setItem('pengu_siwe', JSON.stringify({
    address: MOCK_ADDRESS, signature: '0xmock', nonce: 'mock', issuedAt: new Date().toISOString(),
  }));
} catch (_) {}

function mockTxHash() {
  return '0x' + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
}

// A wallet-client stand-in. The only direct caller is onchain.js (also
// mocked), but we keep a writeContract that resolves a fake hash for safety.
const _walletClient = {
  account: { address: MOCK_ADDRESS },
  async writeContract() { return mockTxHash(); },
  async signMessage() { return '0xmock'; },
};

// A public-client stand-in. readContract rejects so progress.js falls back to
// its localStorage unlock check; getBalance returns 0; receipt waits succeed.
const _publicClient = {
  async readContract() { throw new Error('mock: chain reads disabled'); },
  async getBalance() { return 0n; },
  async getBlockNumber() { return 0n; },
  async waitForTransactionReceipt() { return { status: 'success', logs: [], blockNumber: 0n }; },
};

// ── public API ─────────────────────────────────────────────────

export function isSignedIn() { return true; }

export async function connectAGW() {
  _address = MOCK_ADDRESS;
  try { localStorage.setItem('pengu_wallet', MOCK_ADDRESS); } catch (_) {}
  return _address;
}

export function getAgwClient() { return null; } // session keys disabled

export async function signInWithAGW() { return '0xmock'; }

export function disconnectAGW() {
  // For the mock we keep the wallet "connected" — disconnect just no-ops the
  // local clear so the player never gets bounced to a dead connect flow.
  _address = MOCK_ADDRESS;
}

export function getAGWAddress() { return _address; }

export function getSignerAddress() { return MOCK_SIGNER; }

export function getWalletClient() { return _walletClient; }

export async function ensureWalletClient() { return _walletClient; }

export function getPublicClient() { return _publicClient; }

export async function readContract() { throw new Error('mock: chain reads disabled'); }

export async function writeContract() { return mockTxHash(); }

export function shortAddress(addr) {
  if (!addr) return '';
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function hasInjectedWallet() { return true; }
