import React, { useRef, useState, useEffect } from 'react';
import { View, StyleSheet, Platform, ActivityIndicator, BackHandler, Text } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

// ── Where the game HTML is served from ──────────────────────────────
// DEV: the Vite dev server on the host machine (Android emulator → 10.0.2.2,
//   web/iOS sim → localhost).
// RELEASE (offline APK): the whole game is bundled in the APK at
//   android_asset/www and served over a virtual https origin
//   (https://appassets.androidplatform.net/assets/www/...) by a
//   shouldInterceptRequest hook patched into react-native-webview
//   (see patches/react-native-webview+13.16.1.patch). It is NOT loaded over
//   file:// — Android WebView silently fails every binary fetch over file://
//   (the .glb tile models, leaving grey boxes). A real https origin makes
//   fetch / ES modules / GLTFLoader all work, with no extraction or server.
const DEV_PORT = 3000;
const RELEASE_URL = 'https://appassets.androidplatform.net/assets/www/index.html';
const GAME_URL =
  Platform.OS === 'web'
    ? `http://localhost:${DEV_PORT}/`
    : !__DEV__ && Platform.OS === 'android'
    ? RELEASE_URL
    : Platform.OS === 'android'
    ? `http://10.0.2.2:${DEV_PORT}/`
    : `http://localhost:${DEV_PORT}/`;

// Stable source object (module scope): an inline object would be recreated every
// render and make react-native-webview reload in a loop.
const SOURCE = { uri: GAME_URL };

// On-screen debug overlay + console piping to the Metro logs. Off by default;
// flip on to debug the WebView contents on a device (also enables the in-game
// [fps] / render-time / draw-call readout via window.__PENGU_FPS).
const SHOW_DEBUG = false;

// The h264 loading video plays fine on real devices, but a software-GPU
// emulator (no host GPU) segfaults decoding it. So skip it ONLY on an emulator
// (the static poster — the video's first frame — shows there instead); real
// phones get the video.
const _c = (Platform.OS === 'android' && Platform.constants) ? Platform.constants : {};
const IS_EMULATOR = /sdk_gphone|emulator|android sdk|generic|goldfish|ranchu|vbox86|genymotion|emu64|google_sdk/i.test(
  `${_c.Model || ''} ${_c.Fingerprint || ''} ${_c.Brand || ''} ${_c.Manufacturer || ''} ${_c.Device || ''}`
);
const SKIP_LOADING_VIDEO = IS_EMULATOR;

// Forwards the WebView's console + uncaught errors to React Native (visible in
// the Metro terminal and the on-screen overlay). Only injected when debugging.
const DEBUG_JS = `
(function () {
  function send(level, msg) {
    try { window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ __pengu: true, level: level, msg: String(msg) })); } catch (e) {}
  }
  ['log', 'warn', 'error', 'info'].forEach(function (l) {
    var orig = console[l];
    console[l] = function () {
      send(l, [].slice.call(arguments).map(function (a) { try { return typeof a === 'object' ? JSON.stringify(a) : String(a); } catch (e) { return String(a); } }).join(' '));
      try { orig.apply(console, arguments); } catch (e) {}
    };
  });
  window.addEventListener('error', function (e) {
    if (e.target && (e.target.src || e.target.href)) { send('error', '[resource-fail] ' + (e.target.src || e.target.href)); }
    else { send('error', '[onerror] ' + (e.message || '') + ' @ ' + (e.filename || '').split('/').pop() + ':' + (e.lineno || '')); }
  }, true);
  window.addEventListener('unhandledrejection', function (e) { var r = e && e.reason; send('error', '[reject] ' + ((r && (r.stack || r.message)) || r)); });
  true;
})();
true;
`;

// Always set the skip-video flag before the game scripts run; add the console
// pipe only when debugging.
const INJECTED_BEFORE = `window.__PENGU_SKIP_VIDEO=${SKIP_LOADING_VIDEO};window.__PENGU_FPS=${SHOW_DEBUG};` + (SHOW_DEBUG ? DEBUG_JS : 'true;');

function AppInner() {
  const webRef = useRef(null);
  const canGoBackRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [log, setLog] = useState([]);
  // Inset so the WebView (and the game's bottom bar) sits ABOVE the Android
  // system navigation bar. CSS env(safe-area-inset-*) inside a
  // react-native-webview isn't fed the window insets on Android, so we pad on
  // the native side instead — this is the reliable fix for the overlap.
  const insets = useSafeAreaInsets();

  const pushLog = (line) => { if (SHOW_DEBUG) setLog((prev) => [...prev.slice(-30), line]); };

  // Android hardware back → navigate back inside the game when possible.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBackRef.current && webRef.current) {
        webRef.current.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, []);

  // Web (Expo web): react-native-webview has no web backend, so embed an iframe
  // to verify the portrait layout in a desktop browser sized to a phone.
  if (Platform.OS === 'web') {
    return (
      <View style={styles.root}>
        <iframe
          title="PenguCrush"
          src={GAME_URL}
          style={{ border: 'none', width: '100%', height: '100%', background: '#0a1820' }}
          allow="autoplay; fullscreen"
        />
      </View>
    );
  }

  const { WebView } = require('react-native-webview');

  return (
    <View style={[styles.root, { paddingBottom: insets.bottom }]}>
      <StatusBar hidden />
      <WebView
        ref={webRef}
        source={SOURCE}
        style={styles.web}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        cacheEnabled
        thirdPartyCookiesEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        mixedContentMode="always"
        setSupportMultipleWindows={false}
        overScrollMode="never"
        bounces={false}
        scrollEnabled={false}
        injectedJavaScriptBeforeContentLoaded={INJECTED_BEFORE}
        onNavigationStateChange={(nav) => { canGoBackRef.current = nav.canGoBack; }}
        onLoadEnd={() => setLoading(false)}
        onMessage={SHOW_DEBUG ? (e) => {
          try { const d = JSON.parse(e.nativeEvent.data); if (d && d.__pengu) pushLog(`[${d.level}] ${d.msg}`); } catch (_) {}
        } : undefined}
        onError={(e) => {
          const { description, code } = e.nativeEvent;
          setError(`WebView error ${code}: ${description}`);
        }}
      />
      {loading && !error && (
        <View style={styles.spinner} pointerEvents="none">
          <ActivityIndicator size="large" color="#7fdcff" />
        </View>
      )}
      {error && (
        <View style={styles.errBox}>
          <Text style={styles.errText}>{error}</Text>
        </View>
      )}
      {SHOW_DEBUG && (
        <View style={styles.debug} pointerEvents="none">
          {[...log].reverse().slice(0, 16).map((l, i) => (
            <Text key={i} style={styles.debugLine}>{l}</Text>
          ))}
        </View>
      )}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppInner />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0a1820' },
  web: { flex: 1, backgroundColor: '#0a1820' },
  spinner: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0a1820' },
  errBox: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0a1820' },
  errText: { color: '#ffb4b4', fontSize: 14, textAlign: 'center', paddingHorizontal: 24 },
  debug: {
    position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: 220,
    backgroundColor: 'rgba(0,0,0,0.72)', paddingHorizontal: 6, paddingVertical: 4,
  },
  debugLine: { color: '#9fe', fontSize: 9, fontFamily: 'monospace' },
});
