// Bump the Android version so a new APK installs OVER the previous one.
//
// Android refuses to install an APK whose versionCode is lower than (and, via
// the on-device installer, often equal to) the installed build — which is why
// the app had to be uninstalled first. Every shipped build must therefore carry
// a higher versionCode.
//
// Updates BOTH:
//   • android/app/build.gradle  — what the local gradle build actually reads
//   • app.json                  — so `expo prebuild` regenerates the same values
//
// Run: node scripts/bump-version.mjs            (patch bump: 1.0.3 → 1.0.4)
//      node scripts/bump-version.mjs 1.1.0      (explicit versionName)
import { readFileSync, writeFileSync } from 'node:fs';

const GRADLE = 'android/app/build.gradle';
const APP_JSON = 'app.json';

const gradle = readFileSync(GRADLE, 'utf8');
const curCode = Number(gradle.match(/versionCode\s+(\d+)/)?.[1] ?? 0);
const curName = gradle.match(/versionName\s+"([^"]+)"/)?.[1] ?? '1.0.0';

const nextCode = curCode + 1;
const nextName =
  process.argv[2] ||
  (() => {
    const [maj, min, patch] = curName.split('.').map(Number);
    return `${maj || 1}.${min || 0}.${(patch || 0) + 1}`;
  })();

writeFileSync(
  GRADLE,
  gradle
    .replace(/versionCode\s+\d+/, `versionCode ${nextCode}`)
    .replace(/versionName\s+"[^"]+"/, `versionName "${nextName}"`),
);

const app = JSON.parse(readFileSync(APP_JSON, 'utf8'));
app.expo.version = nextName;
app.expo.android = { ...app.expo.android, versionCode: nextCode };
writeFileSync(APP_JSON, JSON.stringify(app, null, 2) + '\n');

console.log(`version ${curName} (code ${curCode}) → ${nextName} (code ${nextCode})`);
