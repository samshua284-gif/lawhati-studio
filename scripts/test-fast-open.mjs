// 0.6.2, Hilal 2026-12-21 21:19: black screen for seconds on open.
import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync,statSync} from 'node:fs';
const html=readFileSync('index.html','utf8');
const main=readFileSync('src/main.jsx','utf8');
const app=readFileSync('src/App.jsx','utf8');
assert.equal(JSON.parse(readFileSync('package.json','utf8')).version,'0.7.53');
// Boot screen is inline in HTML: paints before the module bundle parses.
assert.ok(html.indexOf('id="boot"')>-1 && html.indexOf('id="boot"')<html.indexOf('/src/main.jsx'),'boot before bundle');
assert.ok(html.includes('background:#171411')&&html.includes('لوحتي'),'app background + name immediately');
assert.ok(!html.includes('#101014'),'no black theme colour');
assert.ok(main.includes("getElementById('boot')?.remove()"),'boot removed after first paint');
// Heavy editors deferred out of the startup bundle.
assert.ok(app.includes("lazy(()=>import('./editor/RetouchEditor.jsx'))"),'retouch lazy');
assert.ok(app.includes("lazy(()=>import('./editor/SignaturePad.jsx'))"),'signature lazy');
assert.ok(!/^import RetouchEditor/m.test(app)&&!/^import SignaturePad/m.test(app),'no eager heavy imports');
// Enhancement runtime stays dynamic (model/WASM never load at startup).
const esr=readFileSync('src/editor/realEsrgan.js','utf8');
assert.ok(esr.includes("import('onnxruntime-web')"),'onnx dynamic');
// Built output, when present: boot inline; startup chunk
// measured 878998 at 0.7.53 (field templates + fixes since
// 0.6.1's 874817; boot inline + lazy heavy chunks above
// are the fast-open criteria, this guards further growth).
if(existsSync('dist/index.html')){
  const dist=readFileSync('dist/index.html','utf8');
  assert.ok(dist.includes('id="boot"'),'dist boot inline');
  const assets=readdirSync('dist/assets').filter(f=>f.endsWith('.js'));
  const entry=assets.map(f=>[f,statSync('dist/assets/'+f).size]).sort((a,b)=>b[1]-a[1]);
  const index=entry.find(([f])=>f.startsWith('index-'));
  console.log('startup chunk',index[0],index[1],'bytes; chunks',entry.map(([f,s])=>f+':'+s).join(' '));
  assert.ok(index[1]<885000,'startup chunk within measured 0.7.53 bound');
}
console.log('test-fast-open PASS');
