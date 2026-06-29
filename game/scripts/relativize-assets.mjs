// Post-build: rewrite the engine's hard-coded runtime "/assets/..." string
// paths to relative "assets/..." so the built game loads from
// file:///android_asset/www/index.html inside the standalone APK.
//
// Only JS chunks are touched. The bundler already emits file://-friendly
// relative paths everywhere else (index.html uses "./assets/", CSS uses
// url(../assets/...)), and only quote/paren-prefixed occurrences are rewritten
// so log strings like "public/assets/..." are left alone.
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve('dist/assets');
const RX = /(["'`(])\/assets\//g;
let total = 0, files = 0;

if (fs.existsSync(dir)) {
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.js')) continue;
    const p = path.join(dir, f);
    const before = fs.readFileSync(p, 'utf8');
    const matches = before.match(RX);
    if (!matches) continue;
    fs.writeFileSync(p, before.replace(RX, '$1assets/'));
    total += matches.length;
    files++;
  }
}
console.log(`[relativize-assets] rewrote ${total} runtime "/assets/" path(s) across ${files} JS chunk(s) → relative`);
