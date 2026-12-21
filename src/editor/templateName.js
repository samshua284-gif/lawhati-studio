// Current template/design name shown OUTSIDE the editor canvas frame
// (Hilal 2026-12-21: «يجب ان يكون له اسم خارج إطار المحرر» — he asked
// how to know the current template is the letterhead). The name lives
// in the editor heading above the canvas, never inside the design, so
// it is not exported to PNG/PDF/SVG or print.
import { tr } from '../i18n.js';

const STYLE_NAMES = {
  classic: tr('كلاسيكي'),
  light: tr('فاتح وأنيق'),
  modern: tr('عصري وجريء'),
};

// Resolve the display name for the design currently in the editor.
// activeTemplateId is persisted (lawhati-active-template) so the name
// survives closing and reopening the app; when it is missing (older
// saved design) the template is inferred from the design items.
export function resolveTemplateDisplay({ activeTemplateId, items, paperTemplates, activityVariants, inferTemplateId } = {}) {
  const paper = paperTemplates || [];
  const variants = activityVariants || [];
  const id = activeTemplateId
    || (typeof inferTemplateId === 'function' ? inferTemplateId(items, paper, variants) : null);
  if (id) {
    const p = paper.find((t) => t.id === id);
    if (p) return { id, kind: 'paper', name: p.name };
    const v = variants.find((t) => t.id === id);
    if (v) {
      const style = STYLE_NAMES[id.split('-').pop()];
      return { id, kind: 'activity', name: style ? `${v.name} · ${style}` : v.name };
    }
  }
  if (!Array.isArray(items) || items.length === 0) {
    return { id: null, kind: 'blank', name: tr('لوحة فارغة') };
  }
  return { id: null, kind: 'custom', name: tr('تصميم حر (بدون قالب)') };
}
