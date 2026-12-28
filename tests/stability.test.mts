import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { isChunkLoadError } from '../src/lib/recoverableError.ts';

// Guards for the crash / freeze / "blink" fixes. Each check names the problem it prevents.
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
let checks = 0;
const ok = (cond: unknown, msg: string) => { assert.ok(cond, msg); checks++; };

// 1. The full-screen alarm screen is an AppCompat screen: it must use an AppCompat theme, never the launch
//    theme (Theme.SplashScreen), or Android closes the app the moment it opens.
const manifest = read('android/app/src/main/AndroidManifest.xml');
const ringBlock = manifest.slice(manifest.indexOf('.alarmengine.AlarmRingActivity'), manifest.indexOf('/>', manifest.indexOf('.alarmengine.AlarmRingActivity')));
ok(/android:theme="@style\/AppTheme\.AlarmRing"/.test(ringBlock), 'AlarmRingActivity uses AppTheme.AlarmRing');
ok(read('android/app/src/main/kotlin/com/prayerfire/app/alarmengine/AlarmRingActivity.kt').includes(': AppCompatActivity()'), 'alarm screen is AppCompat');
ok(/<style name="AppTheme\.AlarmRing" parent="Theme\.AppCompat\./.test(read('android/app/src/main/res/values/styles.xml')), 'AppTheme.AlarmRing is an AppCompat theme');
ok(read('android/app/src/main/res/values/colors.xml').includes('name="alarm_ring_bg"'), 'alarm screen colour exists');

// 2. When Android stops the page engine (low memory) the app must rebuild the screen, not close.
const main = read('android/app/src/main/java/com/prayerfire/app/MainActivity.java');
ok(main.includes('onRenderProcessGone') && main.includes('return true'), 'MainActivity handles a lost page engine');

// 3. An alarm that Android will not let ring (no exact-alarm permission) shows a notification instead of crashing.
const receiver = read('android/app/src/main/kotlin/com/prayerfire/app/alarmengine/AlarmReceiver.kt');
ok(/try \{\s*ContextCompat\.startForegroundService/.test(receiver) && receiver.includes('showFallbackNotification'), 'AlarmReceiver falls back safely');
ok(/try \{\s*startForeground\(/.test(read('android/app/src/main/kotlin/com/prayerfire/app/alarmengine/AlarmRingService.kt')), 'AlarmRingService guards startForeground');

// 4. Alarms are set again after an update and after clock / time-zone changes, not only after a restart.
for (const a of ['BOOT_COMPLETED', 'MY_PACKAGE_REPLACED', 'TIME_SET', 'TIMEZONE_CHANGED', 'SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED']) {
  ok(manifest.includes(a), `BootReceiver listens for ${a}`);
}

// 5. Screens that crash show a recovery screen instead of a blank "Application error".
ok(existsSync(new URL('../src/app/error.tsx', import.meta.url)), 'src/app/error.tsx exists');
ok(existsSync(new URL('../src/app/global-error.tsx', import.meta.url)), 'src/app/global-error.tsx exists');
ok(isChunkLoadError(Object.assign(new Error('Loading chunk 123 failed.'), { name: 'ChunkLoadError' })), 'chunk error detected');
ok(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://x/_next/static/a.js')), 'dynamic import error detected');
ok(!isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'map')")), 'ordinary bug is not treated as a new version');

// 6. The service worker never answers live data or Next.js page data from its saved copies.
type Handler = (event: { request: Request; respondWith: (r: unknown) => void; waitUntil: (p: unknown) => void }) => void;
const handlers: Record<string, Handler> = {};
const sandbox = {
  self: { addEventListener: (type: string, fn: Handler) => { handlers[type] = fn; }, location: { origin: 'https://prayer-fire.vercel.app' }, skipWaiting() {}, clients: {} },
  caches: { match: async () => undefined, open: async () => ({ put: async () => {}, keys: async () => [], delete: async () => true }), keys: async () => [] },
  fetch: async () => new Response('net'),
  URL, Response, setTimeout, Promise,
};
vm.runInNewContext(read('public/sw.js'), sandbox);
const answered = (url: string, init: RequestInit & { mode?: string } = {}) => {
  let used = false;
  const { mode, ...rest } = init;
  const req = new Request(url, rest);
  if (mode === 'navigate') Object.defineProperty(req, 'mode', { value: 'navigate' });
  handlers.fetch({ request: req, respondWith: () => { used = true; }, waitUntil: () => {} });
  return used;
};
const site = 'https://prayer-fire.vercel.app';
ok(!answered(`${site}/api/auth/me`), 'sw leaves /api alone');
ok(!answered(`${site}/startup?_rsc=abc12`), 'sw leaves ?_rsc= page data alone');
ok(!answered(`${site}/startup`, { headers: { RSC: '1' } }), 'sw leaves RSC requests alone');
ok(!answered('https://ebhlmjryezzxtoymoetn.supabase.co/rest/v1/x'), 'sw leaves other websites alone');
ok(!answered(`${site}/sounds/classic.mp3`, { headers: { Range: 'bytes=0-' } }), 'sw leaves range requests alone');
ok(answered(`${site}/_next/static/chunks/main.js`), 'sw serves static chunks (offline)');
ok(answered(`${site}/bible-data/v1/kjv/GEN.json`), 'sw serves Bible books (offline)');
const swText = read('public/sw.js');
ok(swText.includes("const BIBLE_CACHE = 'pfm-bible-v1'") && swText.includes('k !== BIBLE_CACHE'), 'offline Bible box is never deleted on update');
ok(read('src/lib/bible/offline.ts').includes("export const BIBLE_CACHE = 'pfm-bible-v1'"), 'page and service worker use the same offline Bible box');
ok(read('src/lib/bible/loadTranslation.ts').includes('readSavedBook(id, osis)'), 'Bible reads the saved copy first');
ok(read('src/app/AppShell.tsx').includes('<BibleOfflineSync />'), 'the chosen Bible is saved in the background');
ok(answered(`${site}/startup`, { mode: 'navigate' }), 'sw handles page loads (offline fallback)');
ok(Number(/'pfm-cache-v(\d+)'/.exec(read('public/sw.js'))?.[1] ?? 0) >= 3, 'old poisoned cache is cleared by the new cache name (v3 or later)');

// 7. Release build is shrunk/obfuscated by R8 (Play "DEX code optimisation"), without breaking what is found by name.
const appGradle = read('android/app/build.gradle');
const releaseBlock = appGradle.slice(appGradle.indexOf('release {', appGradle.indexOf('buildTypes')));
ok(/minifyEnabled true/.test(releaseBlock.slice(0, 1200)), 'release build has minifyEnabled true');
ok(/shrinkResources false/.test(releaseBlock.slice(0, 1200)), 'resource shrinking stays off (alarm tones are found by name)');
ok(releaseBlock.includes("proguard-android-optimize.txt"), 'uses the optimize default rules');
const rules = read('android/app/proguard-rules.pro');
for (const r of ['-keep class com.prayerfire.app.** { *; }', '-keep class com.getcapacitor.** { *; }', '@android.webkit.JavascriptInterface', '-keep class com.revenuecat.purchases.capacitor.** { *; }']) {
  ok(rules.includes(r), `keep rule: ${r}`);
}

// 8. Prayer point popup: no scrolling (text shrinks to fit), starts at the top, does not cover the whole screen.
const reader = read('src/app/components/PrayerReader.tsx');
ok(reader.includes("var(--fit)") && reader.includes('body.scrollHeight > body.clientHeight'), 'prayer text is sized to fit the popup');
ok(reader.includes('body.scrollTop = 0'), 'each prayer point starts at the top');
ok(/max-h-\[7\ddvh\]/.test(reader), 'popup leaves the app visible around it');

console.log(`stability: all ${checks} checks passed`);
