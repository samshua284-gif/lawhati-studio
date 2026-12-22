// 0.5.6, Hilal 2026-12-21 20:14: «نحذف شعار لايعمل بدون انترنت
// وايضا متصل بالإنترنت وايضا حالة الاتصال انت متصل» — the app works
// offline, so no connection badge, notice, or status section anywhere.
import assert from 'node:assert';
import { readFileSync, existsSync } from 'node:fs';

const banned = ['متصل بالإنترنت','دون اتصال','حالة الاتصال','أنت متصل','أنت غير متصل',
  'هذا التطبيق يحتاج اتصال إنترنت','الخدمات السحابية','LawhatiNetwork','networkStatus',
  'Connected to the internet','Connection Status','needs an internet connection','.connection'];
for (const f of ['src/App.jsx','src/i18n.js','src/style.css']) {
  const s = readFileSync(f,'utf8');
  for (const b of banned) assert.ok(!s.includes(b), f+' still contains: '+b);
}
// Enhancement truthful offline text stays.
assert.ok(readFileSync('src/App.jsx','utf8').includes('مجاني · دون إنترنت · بلا حد يومي'), 'enhancement offline text kept');
// Native plugin and helper gone, permission gone from source manifest.
for (const f of ['src/editor/networkStatus.js','native/android/LawhatiNetworkPlugin.java',
  'android/app/src/main/java/com/lawhati/studio/plugins/LawhatiNetworkPlugin.java'])
  assert.ok(!existsSync(f), f+' should be removed');
assert.ok(!readFileSync('android/app/src/main/AndroidManifest.xml','utf8').includes('ACCESS_NETWORK_STATE'), 'network permission removed');
assert.equal(JSON.parse(readFileSync('package.json','utf8')).version,'0.7.42');
console.log('test-no-connection-ui PASS');
