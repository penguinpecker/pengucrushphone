import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

// Shared Draco decoder so every GLTFLoader in the app uses the same one.
// The compressed GLBs in /public/assets use Draco geometry + WebP textures.
//
// The decoder is bundled locally (public/assets/draco/) rather than fetched
// from the gstatic CDN — the CDN fetch fails in the offline APK (no network),
// which left every Draco-compressed tile model un-decoded (grey fallback
// boxes). A relative path resolves under both the dev server and the bundled
// file:// app. `type: 'js'` avoids a wasm arraybuffer fetch (more reliable
// over file://).
const draco = new DRACOLoader();
draco.setDecoderPath('assets/draco/');
draco.setDecoderConfig({ type: 'js' });

export function createGLTFLoader() {
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  return loader;
}
