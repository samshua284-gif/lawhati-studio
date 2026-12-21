import { tr } from '../i18n.js';

// 0.3.0, Hilal: pressing a layer row jumped to the images/text section
// («عند الضغط عليه يخرجني الى قائمة الصور») instead of selecting the
// element in the editor. Selecting from الطبقات now stays in الطبقات;
// the caller scrolls the editor into view so the handles are visible.
export function layerSelect(item) {
  return { selectedId: item?.id ?? null, tool: 'layers' };
}

// Clear layer names: a shape frame is «إطار», never «صورة / شعار».
export function layerLabelKey(item) {
  if (!item) return tr('صورة / شعار');
  if (item.type === 'text') return item.text;
  if (item.signature) return tr('التوقيع');
  if (item.type === 'shape') {
    return {
      rectangle: tr('إطار'),
      ellipse: tr('دائرة / بيضاوي'),
      triangle: tr('مثلث'),
      star: tr('نجمة'),
      line: tr('خط'),
      arrow: tr('سهم'),
    }[item.shapeKind] || tr('شكل');
  }
  return tr('صورة / شعار');
}
