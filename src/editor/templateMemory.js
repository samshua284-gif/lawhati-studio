// Per-template last-edit memory (0.3.7, Hilal's order): every one of
// the 44 templates remembers its last written state automatically.
// Leaving a template and returning shows that last edit, not a fresh
// template. A text reset inside a template is itself an edit, so the
// reset state is what returning shows. Fresh start is explicit only
// («بدء القالب من جديد» / delete project).

export const TEMPLATE_MEMORY_VERSION = 1;

const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));

// A snapshot carries everything that makes the template look as Hilal
// left it: elements (texts incl. prices, signature/logo images),
// print settings (size + orientation states), colours and baseline.
export function makeTemplateSnapshot(templateId, state, savedAt = Date.now()) {
  return {
    version: TEMPLATE_MEMORY_VERSION,
    templateId,
    savedAt,
    items: clone(state.items || []),
    print: clone(state.print || null),
    background: state.background || null,
    primaryColor: state.primaryColor || null,
    colorBaseline: clone(state.colorBaseline || null),
    selected: state.selected || null,
    projectName: state.projectName || '',
  };
}

export function isTemplateSnapshot(record, templateId) {
  return !!record && record.version === TEMPLATE_MEMORY_VERSION &&
    record.templateId === templateId && Array.isArray(record.items);
}

// Which template does an existing design belong to? Used once after
// upgrade so the design Hilal already has (e.g. his edited menu) is
// adopted as that template's last edit instead of being overwritten
// by a fresh template when he taps it.
export function inferTemplateIdFromItems(items, paperTemplates, activityVariants, fieldTemplates) {
  if (!Array.isArray(items) || !items.length) return null;
  const ids = new Set(items.map((x) => x?.id));
  // 0.6.3 field templates carry unique element ids prefixed with
  // the template id; two or more identify the design's template.
  for (const t of fieldTemplates || []) {
    const own = [...ids].filter((id) => typeof id === 'string' && id.startsWith(`${t.id}-`));
    if (own.length >= 2) return t.id;
  }
  for (const t of paperTemplates || []) {
    const own = (t.items || []).map((x) => x.id);
    // Paper templates have unique element ids; two or more of them
    // present (company/signature additions aside) identifies it.
    if (own.filter((id) => ids.has(id)).length >= Math.min(2, own.length)) return t.id;
  }
  const brand = items.find((x) => x?.id === 'brand');
  const sub = items.find((x) => x?.id === 'sub');
  const offer = items.find((x) => x?.id === 'offer');
  if (brand && sub && offer) {
    const hit = (activityVariants || []).find((t) =>
      t.title === brand.text && t.sub === sub.text && t.offer === offer.text);
    if (hit) return hit.id;
  }
  return null;
}

// Baseline of a just-opened fresh design, used to tell "still
// unedited fresh" apart from "edited after fresh open".
export function freshBaselineFor(templateId, items) {
  return { templateId, json: JSON.stringify(items || []) };
}
export function isUneditedFresh(baseline, templateId, items) {
  return !!baseline && baseline.templateId === templateId &&
    baseline.json === JSON.stringify(items || []);
}
