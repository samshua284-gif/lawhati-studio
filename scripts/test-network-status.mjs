import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolveOnline } from '../src/editor/networkStatus.js';

// Hilal 2026-12-21: airplane mode on, header still said connected.
assert.equal(resolveOnline({nativeStatus:{connected:false,airplaneMode:true},navigatorOnline:true}), false, 'airplane wins over navigator.onLine');
assert.equal(resolveOnline({nativeStatus:{connected:true,airplaneMode:true},navigatorOnline:true}), false, 'airplane flag alone forces offline');
assert.equal(resolveOnline({nativeStatus:{connected:true,airplaneMode:false},navigatorOnline:false}), true, 'native connected wins');
assert.equal(resolveOnline({nativeStatus:{connected:false,airplaneMode:false},navigatorOnline:true}), false, 'native disconnected wins');
assert.equal(resolveOnline({nativeStatus:null,navigatorOnline:true}), true, 'browser fallback online');
assert.equal(resolveOnline({nativeStatus:null,navigatorOnline:false}), false, 'browser fallback offline');

const app = readFileSync('src/App.jsx','utf8');
assert.ok(app.includes("registerPlugin('LawhatiNetwork')"), 'plugin registered');
assert.ok(app.includes('LawhatiNetwork.getStatus()'), 'initial native status read');
assert.ok(app.includes("addListener('networkChange'"), 'live toggle listener');
assert.ok(app.includes('tr("دون اتصال")'), 'honest offline label wired');
const java = readFileSync('native/android/LawhatiNetworkPlugin.java','utf8');
for (const needle of ['ConnectivityManager','registerNetworkCallback','ACTION_AIRPLANE_MODE_CHANGED','AIRPLANE_MODE_ON','getActiveNetwork','notifyListeners("networkChange"'])
  assert.ok(java.includes(needle), 'native: '+needle);
const manifest = readFileSync('android/app/src/main/AndroidManifest.xml','utf8');
assert.ok(manifest.includes('ACCESS_NETWORK_STATE'), 'network state permission');
console.log('test-network-status PASS');
const appNotice = readFileSync('src/App.jsx','utf8');
assert.ok(appNotice.includes('tr("هذا التطبيق يحتاج اتصال إنترنت"),4000'), 'offline notice 4 seconds');
assert.ok(appNotice.includes('wasOnline!==false'), 'notice only on going offline, label persistent');
console.log('offline notice PASS');
