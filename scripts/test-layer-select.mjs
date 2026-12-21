import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { layerSelect, layerLabelKey } from '../src/editor/layerSelect.js';

let n = 0; const ok = (c, m) => { assert(c, m); console.log('PASS', m); n++; };

// Hilal's case: first layer is the shape frame.
const frame = { id: 'frame1', type: 'shape', shapeKind: 'rectangle' };
ok(layerSelect(frame).selectedId === 'frame1', 'frame layer selects the frame');
ok(layerSelect(frame).tool === 'layers', 'frame tap stays in layers, no jump to images');
ok(layerLabelKey(frame) === 'إطار', 'shape frame labelled إطار not صورة / شعار');

const img = { id: 'img1', type: 'image' };
ok(layerSelect(img).tool === 'layers' && layerSelect(img).selectedId === 'img1', 'image tap stays in layers');
ok(layerLabelKey(img) === 'صورة / شعار', 'image label unchanged');

const txt = { id: 't1', type: 'text', text: 'اسم المحل' };
ok(layerSelect(txt).tool === 'layers', 'text tap stays in layers, no jump to text section');
ok(layerLabelKey(txt) === 'اسم المحل', 'text label is its words');

ok(layerLabelKey({ type: 'image', signature: true }) === 'التوقيع', 'signature label');
ok(layerLabelKey({ type: 'shape', shapeKind: 'line' }) === 'خط', 'line shape label');
ok(layerLabelKey({ type: 'shape', shapeKind: 'star' }) === 'نجمة', 'star shape label');

const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
ok(app.includes('layerSelect(x)'), 'layer row wired to layerSelect');
ok(!app.includes("setTool(x.type==='text'?'text':'images')"), 'old section-jump handler gone');
ok(app.includes("querySelector('.editor-area')?.scrollIntoView"), 'editor scrolled into view showing handles');
const i18n = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
ok(i18n.includes('"إطار": "Frame"'), 'frame label translated');
console.log(`test-layer-select: ${n} PASS`);
