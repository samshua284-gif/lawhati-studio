import {tr} from '../i18n.js';
// Graded print-resolution guidance.
//
// The old check compared every image with the user-selected DPI
// (usually 300) and painted everything below 100 DPI red, so a
// 300x100 cm sign viewed from metres away showed six identical red
// lines. Visual need falls with viewing distance: a pixel pitch of
// about 1 arc-minute is at the edge of normal acuity, which is
// roughly 290 DPI at 30 cm, 87 DPI at 1 m, 29 DPI at 3 m and
// 17 DPI at 5 m. The targets below keep a comfortable margin above
// that floor (about 2-2.5x on large formats) while staying strict
// for small close-viewed prints.
//
// This never changes the user-selected DPI or the effective-DPI
// calculation; it only grades and explains.

// 0.2.62, Hilal's order: the print dialog recommends the DPI
// automatically from the print size, so the user need not know
// which of 150/200/300 fits. Declared limits by longest side:
//   <= 50 cm  -> 300 DPI (card/paper, read up close)
//   <= 150 cm -> 200 DPI (medium poster/board)
//   >  150 cm -> 150 DPI (large sign, viewed from afar; lighter file)
// The user can still change it manually; the dialog then keeps
// the manual choice for the rest of the session.
export function recommendedDpi({ widthCm, heightCm }) {
  const longest = Math.max(Number(widthCm) || 0, Number(heightCm) || 0);
  if (longest <= 50) return { dpi: 300, tier: 'small', longestCm: longest };
  if (longest <= 150) return { dpi: 200, tier: 'medium', longestCm: longest };
  return { dpi: 150, tier: 'large', longestCm: longest };
}

export function resolutionGuidance({ widthCm, heightCm, selectedDpi }) {
  const longest = Math.max(Number(widthCm) || 0, Number(heightCm) || 0);
  const selected = Number(selectedDpi) > 0 ? Number(selectedDpi) : 300;
  let distanceM;
  let visualDpi;
  if (longest <= 60) {
    distanceM = 0.5;
    visualDpi = 300;
  } else if (longest <= 120) {
    distanceM = 1;
    visualDpi = 150;
  } else if (longest <= 200) {
    distanceM = 2;
    visualDpi = 100;
  } else if (longest <= 400) {
    distanceM = 3;
    visualDpi = 72;
  } else {
    distanceM = 5;
    visualDpi = 50;
  }
  // Never demand more than the user selected; on large formats the
  // visual need at the assumed distance is the honest yardstick.
  const targetDpi = Math.min(selected, visualDpi);
  return { longestCm: longest, distanceM, visualDpi, selectedDpi: selected, targetDpi };
}

export function gradeImageResolution(dpi, guidance) {
  if (dpi === null || dpi === undefined || !Number.isFinite(Number(dpi))) {
    return { level: 'warning', verdict: tr("بيانات أبعاد الصورة غير متاحة"), ratio: null };
  }
  const ratio = Number(dpi) / guidance.targetDpi;
  if (ratio >= 1) {
    return { level: 'ok', verdict: tr("مناسبة لهذا المقاس ومسافة المشاهدة المفترضة"), ratio };
  }
  if (ratio >= 0.6) {
    return {
      level: 'warning',
      verdict: tr("مقبولة من مسافة المشاهدة المفترضة، وقد تلين عند الاقتراب منها"),
      ratio,
    };
  }
  if (ratio >= 0.35) {
    return {
      level: 'warning',
      verdict: tr("منخفضة لهذا المقاس؛ قد تظهر ليّنة أو مبكسلة، ويُفضّل تحسينها أو تصغيرها على اللوحة"),
      ratio,
    };
  }
  return {
    level: 'error',
    verdict: tr("منخفضة جدًا لهذا المقاس؛ خطر واضح على الوضوح حتى من مسافة المشاهدة المفترضة"),
    ratio,
  };
}

// 0.2.63, Hilal's order: "Reset to defaults" at the bottom of the
// print dialog. Print settings alone return to automatic/default:
// DPI is recommended again for the CURRENT size (manual lock is
// cleared by the caller), and kind/material/finish/bleed/notes go
// back to the app defaults. The design and the chosen size
// (width/height/printSizeW/H/frame state) are untouched.
export const PRINT_DEFAULTS = { kind: 'sign', material: 'Flex', finish: 'Satin', bleed: true, bleedMm: 10, notes: '' };
export function resetPrintDefaults(print, { widthCm, heightCm }) {
  return { ...print, ...PRINT_DEFAULTS, dpi: recommendedDpi({ widthCm, heightCm }).dpi };
}
