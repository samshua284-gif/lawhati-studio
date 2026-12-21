// 0.2.95, Hilal 2026-12-21 10:57: «الاتجاه الافقي اسم الشركه فوق
// العنوان» — letterhead switched to horizontal (29.7x21) put the
// company name on top of the address/contact line: y positions were
// compressed by the board ratio while font sizes stayed full.
// Every template (44) is now audited in BOTH orientations: apply,
// switch orientation, switch back; no text-text bounding-box
// overlap (background/band/frame shapes behind text are intentional
// and excepted), everything inside the frame.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  TEMPLATE_VARIANTS, PAPER_TEMPLATES,
  buildActivityTemplateItems, buildPaperTemplateItems, paperTemplateCanvasHeight,
} from '../src/editor/templates.js';
import {
  switchBoardOrientation, canvasHeightFor, itemBoxHeight, boardOrientation,
} from '../src/editor/boardOrientation.js';

function assertNoOverlap(items, canvasHeight, label) {
  for (const x of items) {
    const h = itemBoxHeight(x);
    assert.ok(x.x >= -1 && x.y >= -1, `${label}: ${x.id} inside top/left (${x.x},${x.y})`);
    assert.ok(x.x + (Number(x.width) || 0) <= 901,
      `${label}: ${x.id} inside right (${x.x}+${x.width})`);
    assert.ok(x.y + h <= canvasHeight + 1,
      `${label}: ${x.id} inside bottom (${Math.round(x.y + h)} <= ${canvasHeight})`);
  }
  const texts = items.filter(x => x.type === 'text');
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const a = texts[i], b = texts[j];
    const xo = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
    const yo = Math.min(a.y + itemBoxHeight(a), b.y + itemBoxHeight(b)) - Math.max(a.y, b.y);
    assert.ok(!(xo > 2 && yo > 2),
      `${label}: texts ${a.id} / ${b.id} overlap ${Math.round(xo)}x${Math.round(yo)}`);
  }
  // Logo image must not sit on a text box either.
  for (const img of items.filter(x => x.type === 'image')) {
    for (const t of texts) {
      const xo = Math.min(img.x + img.width, t.x + t.width) - Math.max(img.x, t.x);
      const yo = Math.min(img.y + img.height, t.y + itemBoxHeight(t)) - Math.max(img.y, t.y);
      assert.ok(!(xo > 2 && yo > 2), `${label}: logo overlaps text ${t.id}`);
    }
  }
}

const company = { name: 'مؤسسة النور للتجارة', address: 'المدينة الصناعية، شارع السوق',
  phone: '+968 9000 0000', email: 'info@example.com', website: 'www.example.com',
  logo: 'data:,', logoWidth: 400, logoHeight: 400 };

// His exact case first: letterhead vertical -> horizontal 29.7x21.
{
  const lh = PAPER_TEMPLATES.find(t => t.id === 'letterhead');
  const items = buildPaperTemplateItems(lh, company);
  const r = switchBoardOrientation(
    { width: 21, height: 29.7, frameGrow: 1, frameWidth: 900 }, items, 'horizontal');
  assert.deepEqual([r.print.width, r.print.height], [29.7, 21], 'letterhead horizontal size');
  const brand = r.items.find(i => i.id === 'lh-brand');
  const sub = r.items.find(i => i.id === 'lh-sub');
  assert.ok(brand.y + itemBoxHeight(brand) <= sub.y,
    `company name above address line, no overlap (brand bottom ${Math.round(brand.y + itemBoxHeight(brand))} <= sub top ${Math.round(sub.y)})`);
  assertNoOverlap(r.items, r.canvasHeight, 'letterhead horizontal (his case)');
  // And back: vertical layout restored, still no overlap.
  const back = switchBoardOrientation(r.print, r.items, 'vertical');
  assertNoOverlap(back.items, back.canvasHeight, 'letterhead back to vertical');
  const bBrand = back.items.find(i => i.id === 'lh-brand');
  assert.equal(bBrand.fontSize, items.find(i => i.id === 'lh-brand').fontSize,
    'vertical brand font restored exactly');
}

let checked = 0;
// Paper templates: applied on their own ratio, switched to the
// other orientation and back, with and without company/logo.
for (const t of PAPER_TEMPLATES) {
  for (const co of [{}, company]) {
    const items = buildPaperTemplateItems(t, co);
    const print = { width: t.w, height: t.h, frameGrow: 1, frameWidth: 900 };
    assertNoOverlap(items, paperTemplateCanvasHeight(t), `${t.id} applied`);
    const other = boardOrientation(print) === 'vertical' ? 'horizontal' : 'vertical';
    const switched = switchBoardOrientation(print, items, other);
    assert.ok(switched, `${t.id}: switch to ${other}`);
    assertNoOverlap(switched.items, switched.canvasHeight,
      `${t.id}${co.logo ? '+logo' : ''} ${other}`);
    const back = switchBoardOrientation(switched.print, switched.items, boardOrientation(print));
    if (back) assertNoOverlap(back.items, back.canvasHeight, `${t.id} back`);
    else assert.equal(t.w, t.h, `${t.id}: square board, switch-back is a no-op`);
  }
  checked++;
}
// Activity designs on a horizontal sign board and a vertical one,
// switched both ways.
for (const t of TEMPLATE_VARIANTS) {
  for (const print of [{ width: 300, height: 100 }, { width: 100, height: 300 }]) {
    const items = buildActivityTemplateItems(t);
    const p = { ...print, frameGrow: 1, frameWidth: 900 };
    assertNoOverlap(items, canvasHeightFor(p.width, p.height),
      `${t.id} applied ${p.width}x${p.height}`);
    const other = boardOrientation(p) === 'vertical' ? 'horizontal' : 'vertical';
    const switched = switchBoardOrientation(p, items, other);
    assertNoOverlap(switched.items, switched.canvasHeight, `${t.id} ${other}`);
    const back = switchBoardOrientation(switched.print, switched.items, boardOrientation(p));
    assertNoOverlap(back.items, back.canvasHeight, `${t.id} back`);
  }
  checked++;
}
assert.equal(checked, 44, 'all 44 templates audited both orientations');

// A pre-0.2.95 horizontal snapshot (overlapped) restores de-overlapped.
{
  const lh = PAPER_TEMPLATES.find(t => t.id === 'letterhead');
  const items = buildPaperTemplateItems(lh, company);
  const overlapped = items.map(i => ({ ...i, y: i.y * 0.5 })); // old legacy layout
  const print = { width: 21, height: 29.7, frameGrow: 1, frameWidth: 900,
    orientationStates: { horizontal: { frameGrow: 1, frameWidth: 900,
      geom: Object.fromEntries(overlapped.map(i => [i.id,
        { x: i.x, y: i.y, width: i.width, height: i.height, fontSize: i.fontSize }])) } } };
  const r = switchBoardOrientation(print, items, 'horizontal');
  assertNoOverlap(r.items, r.canvasHeight, 'old overlapped snapshot restored clean');
}

const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
assert.ok(app.includes('switchBoardOrientation(print,items,target)'), 'orientation switch wired');

console.log('PASS template orientation: 44 templates x both orientations, no text overlap, inside frame; letterhead horizontal company name clear of address line; old snapshot de-overlapped');
