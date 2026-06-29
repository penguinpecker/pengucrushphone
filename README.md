# PenguCrush — Mobile (React Native)

A **portrait, mobile** build of the PenguCrush match‑3 game for Android/iOS, built as an
**Expo React Native app that hosts the web game inside a `WebView`**. This reuses the
full match‑3 engine (Three.js / WebGL board, all screens) and adapts it to a vertical
phone layout, with the on‑chain wallet **mocked** so nothing prompts for a wallet on
device.

> **Self-contained.** The entire web game is vendored into `game/` (source, assets,
> contracts ABI, its own deps). This repo has **no dependency on any sibling repo** —
> it builds and runs entirely from within `pengucrushphone/`.

```
pengucrushphone/
├── App.js              # RN WebView host (loads the game, pipes console, back button, etc.)
├── index.js            # Expo entry
├── app.json            # Expo config (portrait-locked, status bar hidden)
├── package.json        # Expo / RN / react-native-webview
├── assets/             # app icon / splash
└── game/               # the adapted PenguCrush web game (its own Vite project)
    ├── index.html
    ├── vite.config.js  # base: './', server.host:true (reachable from the emulator)
    ├── package.json    # only three + viem + vite (web3 deps dropped — see Mocks)
    ├── public/assets/  # game art + the *_mobile backgrounds/video
    └── src/            # game source; agw.js / onchain.js / supabase.js are MOCKED
```

## Why WebView

The source is a ~3,700‑line Three.js WebGL match‑3 game with 3D `.glb` tile models and
~130 KB of finely positioned CSS. Hosting it in a `WebView` reuses 100 % of that engine
and gets a fully‑working game on mobile, while the only real adaptation work is
**landscape → portrait CSS** and **mocking the wallet/chain layer**.

## What was changed vs. the desktop game

- **Mocked boundary modules** (`game/src/`): `agw.js`, `onchain.js`, `supabase.js` are
  drop‑in replacements with the *same exports* but no network/wallet:
  - `agw.js` — pretends a wallet is already connected & signed in (fixed mock address).
    No Privy popup (that's what breaks inside a phone WebView).
  - `onchain.js` — every "write" resolves with a fake receipt; "reads" return `null`
    so `inventory.js` keeps its localStorage state; shop buys / starter pack / spending
    a life update the **local** inventory so the HUD stays believable.
  - `supabase.js` — offline stub client + a small fake leaderboard.
  - Consequence: `three` + `viem` are the only runtime deps; Privy, AGW client,
    `@supabase/supabase-js`, `session-key.js` are gone.
- **Portrait assets** swapped in (`*_mobile`): level backgrounds, home, map, loading
  video (`game/src/levels.js`, `index.html`, `game/src/style.css`).
- **Map node coordinates** retuned for the portrait map art (`game/src/map.js`
  `NODE_POSITIONS` + `IMG_W/IMG_H`).
- **`game/src/mobile.css`** — portrait override layer, loaded last after
  `style.css`/`map.css` (so the big desktop stylesheets are untouched).
- **Boot robustness** (`game/src/entry.js`) — the loading sequence no longer hangs if
  `requestAnimationFrame` is throttled (hidden/headless WebViews) or a large poster is
  slow to decode (both are now timeout‑bounded).

## Run it (dev — recommended loop)

Two servers run on the host: **Vite** serves the game, **Metro** serves the RN shell.
The WebView loads the game from the host via the emulator alias `10.0.2.2:3000`.

```bash
# 1. install (once)
npm install                 # RN app deps (root)
npm --prefix game install   # game web deps

# 2. start the game web server (terminal A)
npm run game:dev            # Vite on 0.0.0.0:3000

# 3. start Expo / Metro (terminal B)
npm start                   # then press "a" for Android, or:
npx expo start --android
```

If the WebView can't reach the dev servers, forward the ports:

```bash
adb reverse tcp:8081 tcp:8081   # Metro
adb reverse tcp:3000 tcp:3000   # Vite (optional; 10.0.2.2:3000 also works)
```

- **Physical device:** set `GAME_URL` in `App.js` to your host LAN IP, e.g.
  `http://192.168.1.50:3000/`, and make sure the phone is on the same network.
- **Expo web (mobile‑web check):** `npm run web` — `App.js` renders the game in an
  `<iframe>` on web so you can verify the portrait layout in a desktop browser sized to
  a phone.

## Toggles in `App.js`

- `SHOW_DEBUG` — on‑screen overlay mirroring the WebView console + load events. Off by
  default; flip on to debug on a device.
- `SKIP_LOADING_VIDEO` — `false` by default (the `loading_mobile.mp4` splash plays).
  Set `true` only on a **software‑GPU emulator** (no host GPU), which segfaults
  decoding h264 — the static poster is shown instead.
- `GAME_URL` — where the game is served from (dev server today; point at a bundled
  build for a standalone app — see below).

## Status / verification

Verified in portrait (home → map → level popup → WebGL board → shop), wallet mocked,
mobile backgrounds in place, all 20 map nodes tracing the painted path. The app was
also confirmed launching on an Android emulator via Expo Go.

## Known limitations / next steps

- **Software‑GPU emulators are unstable.** On a host with no real GPU
  (`Microsoft Basic Render Driver`) the emulator segfaults under graphics/h264 load.
  Use a **GPU‑backed emulator (launch via Android Studio) or a real device** for the
  full experience; software emulators need `SKIP_LOADING_VIDEO = true` and may still be
  flaky for the WebGL board. Headless launch flags that work on a no‑GPU box:
  `emulator -avd <name> -no-window -gpu swiftshader_indirect -feature -Vulkan,-GLDirectMem`.
- **Offline/standalone packaging is a follow‑up.** Today the WebView loads the game
  from the Vite dev server. To ship a self‑contained APK, the built `game/dist` must be
  bundled and served locally (the runtime loads some assets via absolute `/assets/...`
  paths, so a tiny in‑app static server or a path rewrite is needed before switching
  `GAME_URL` to a `file://`/local origin).
- **Real wallet** is intentionally mocked; re‑enabling it on device requires a mobile
  AGW/WalletConnect integration (out of scope for this build).
```
