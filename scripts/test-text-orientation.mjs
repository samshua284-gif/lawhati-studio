// Text orientation test (2026-12-19): Hilal asked for «اكتب نشاطك التجاري
// هنا» vertical as it is horizontal now. Vertical reads bottom-to-top
// (-90 degrees), centre preserved, toggle back restores exactly, and the
// saved/exported forms carry the rotation.
import { readFileSync } from 'node:fs';
import { isVerticalText, setTextOrientation, textVisualBox, textHeight } from '../src/editor/textOrientation.js';

let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); if (!ok) failed++; };
const near = (a, b) => Math.abs(a - b) < 1e-9;

const item = { id: 'sub', type: 'text', text: 'اكتب نشاطك التجاري هنا', x: 180, y: 185, width: 540, fontSize: 35, lineHeight: 1.2, align: 'center' };
const h = textHeight(item);
const centre = it => { const v = textVisualBox(it); return [v.x + v.w / 2, v.y + v.h / 2]; };

// To vertical: rotation -90, centre unchanged, visual box swapped.
const vertical = { ...item, ...setTextOrientation(item, 'vertical') };
check('vertical rotation', vertical.rotation === -90 && isVerticalText(vertical), `rotation=${vertical.rotation}`);
check('vertical centre kept', near(centre(vertical)[0], centre(item)[0]) && near(centre(vertical)[1], centre(item)[1]),
  `centre ${centre(item)} -> ${centre(vertical)}`);
{
  const v = textVisualBox(vertical);
  check('vertical visual box', near(v.w, h) && near(v.h, item.width), `visual ${v.w}x${v.h}`);
}
// Idempotent, and back to horizontal restores the original exactly.
check('vertical idempotent', Object.keys(setTextOrientation(vertical, 'vertical')).length === 0, 'no change when already vertical');
const back = { ...vertical, ...setTextOrientation(vertical, 'horizontal') };
check('back to horizontal exact', back.x === item.x && back.y === item.y && back.rotation === 0 && !isVerticalText(back),
  `x=${back.x} y=${back.y} rotation=${back.rotation}`);
// Multi-line text height participates.
{
  const multi = { ...item, text: 'سطر أول\nسطر ثانٍ', y: 100 };
  const mv = { ...multi, ...setTextOrientation(multi, 'vertical') };
  const mb = { ...mv, ...setTextOrientation(mv, 'horizontal') };
  check('multi-line round trip', mb.x === multi.x && mb.y === multi.y && near(centre(mv)[1], centre(multi)[1]), 'two lines centre kept');
}
// Save/open: project JSON round trip keeps orientation fields; import
// validation accepts rotation -90 (finite range check already in App).
{
  const saved = JSON.parse(JSON.stringify({ format: 'lawhati-project', items: [vertical] }));
  check('project round trip', isVerticalText(saved.items[0]) && saved.items[0].rotation === -90, 'orientation survives JSON');
}
// Wiring: buttons in text properties, SVG rotate about the Konva origin
// (so SVG/PDF match the canvas and PNG), align uses the visual box.
{
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const arrange = readFileSync(new URL('../src/editor/arrange.js', import.meta.url), 'utf8');
  const ok = app.includes('اتجاه النص') && app.includes("setTextOrientation(active,'vertical')")
    && app.includes("setTextOrientation(active,'horizontal')")
    && app.includes("cx=x.type==='text'?x.x") && arrange.includes('textVisualBox(item)');
  check('orientation wired', ok, 'أفقي/عمودي buttons + SVG origin + visual align');
  const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');
  check('canvas rotation', canvas.includes('rotation={it.rotation||0}'), 'Konva text rotation (PNG export source)');
}

if (failed) { console.error(`test-text-orientation: ${failed} failing case(s)`); process.exit(1); }
console.log('test-text-orientation: all cases pass');
