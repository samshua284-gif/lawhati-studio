// 0.2.94, Hilal: «واختلاط العنوان بالموقع الالكتروني» — the
// letterhead header line mixed العنوان / phone / email / website
// into a jumbled RTL order. Every company field is now its own
// bidi-isolated segment (Unicode FSI U+2068 … PDI U+2069) behind
// its Arabic label, joined in a clear RTL order:
// العنوان: … · الهاتف: … · البريد: … · الموقع: …
// Latin email/URL/phone values stay intact LTR inside their
// isolate and can never pull neighbouring Arabic segments around.
export const FSI = '\u2068';
export const RLI = '\u2067';
export const PDI = '\u2069';
export function isolateValue(value) {
  return FSI + String(value ?? '').trim() + PDI;
}
// fields: [{label, value}] in display order; empty values dropped.
export function companyLine(fields) {
  return fields
    .filter(f => f && String(f.value ?? '').trim())
    .map(f => `${RLI}${f.label} ${isolateValue(f.value)}${PDI}`)
    .join('  ·  '); // 0.3.8 wider gap: address/phone segments looked overlapped
}
