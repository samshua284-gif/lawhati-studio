// 0.2.61: Hilal saw the editor's yellow side edges in the PDF and
// asked if they harm — yes, they would print as yellow lines. The
// gold editor frame must stay in the editor but never appear in
// PDF, PNG or SVG export.
import { readFileSync } from 'node:fs';
import assert from 'node:assert';

const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const canvas = readFileSync(new URL('../src/editor/DesignCanvas.jsx', import.meta.url), 'utf8');

// Editor keeps its gold frame.
assert.ok(canvas.includes('id="lawhati-editor-frame"'), 'editor frame rect is named');
assert.ok(/lawhati-editor-frame[^>]*stroke="#e9b94f"/.test(canvas), 'editor frame stays gold in the editor');

// SVG (and PDF, which renders buildSvg) carries no frame rect:
// no inset rect with gold stroke appended after the body.
const buildSvg = app.slice(app.indexOf('const buildSvg'), app.indexOf('const exportSvg'));
assert.ok(!buildSvg.includes('stroke-width="5"'), 'buildSvg has no gold frame stroke');
assert.ok(!/x=\\"10\\" y=\\"10\\"/.test(buildSvg), 'buildSvg has no inset frame rect');
assert.ok(buildSvg.includes("+'</g></svg>';"), 'buildSvg ends after the clipped design body (0.2.91)');

// PNG export hides the editor frame and restores it afterwards.
const exportPng = app.slice(app.indexOf('const exportPng'), app.indexOf('const buildSvg'));
assert.ok(exportPng.includes("stage.findOne('#lawhati-editor-frame')"), 'PNG export finds the editor frame');
assert.ok(exportPng.includes('frameRect.hide()'), 'PNG export hides the editor frame');
assert.ok(exportPng.includes('frameRect.show()'), 'PNG export restores the editor frame');

console.log('export-no-frame ok: gold editor frame stays in editor, absent from PDF/PNG/SVG export');
