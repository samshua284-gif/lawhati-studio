import { useMemo, useState } from 'react';
import { Printer, ImagePlus, Type, Shapes, Layers, Download, Undo2, Redo2, Sparkles, Ruler, Palette, ChevronDown, Check, Store, Shirt, Sticker, FileImage, Menu } from 'lucide-react';

const presets = {
  sign: { label: 'لافتات ولوحات', material: 'Flex', width: 300, height: 100, finish: 'Satin', dpi: 300, bleed: true, unit: 'cm' },
  banner: { label: 'بنرات وإعلانات', material: 'Flex', width: 300, height: 100, finish: 'Matte', dpi: 150, bleed: true, unit: 'cm' },
  fabric: { label: 'أقمشة وملابس', material: 'قماش بوليستر', width: 100, height: 100, finish: 'حسب الخامة', dpi: 150, bleed: true, unit: 'cm' },
  sticker: { label: 'استيكر وملصقات', material: 'Vinyl', width: 100, height: 50, finish: 'Glossy', dpi: 300, bleed: true, unit: 'cm' },
  paper: { label: 'مطبوعات ورقية', material: 'ورق', width: 21, height: 29.7, finish: 'Matte', dpi: 300, bleed: true, unit: 'cm' }
};

export default function App() {
  const [kind, setKind] = useState('sign');
  const [preset, setPreset] = useState(presets.sign);
  const [title, setTitle] = useState('لوحتي');
  const [subtitle, setSubtitle] = useState('للتصميم والطباعة الاحترافية');
  const [tagline, setTagline] = useState('أفكارك ... تصاميم مميزة');
  const [bg, setBg] = useState('#111014');
  const [gold, setGold] = useState('#e9b94f');
  const [activeTool, setActiveTool] = useState('text');
  const [showPrint, setShowPrint] = useState(false);
  const [layers, setLayers] = useState(true);

  const pixelSize = useMemo(() => ({
    w: Math.round(preset.width / 2.54 * preset.dpi),
    h: Math.round(preset.height / 2.54 * preset.dpi)
  }), [preset]);

  function chooseKind(key) {
    setKind(key);
    setPreset(presets[key]);
  }

  function updatePreset(key, value) {
    setPreset(p => ({ ...p, [key]: value }));
  }

  function exportPreview() {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="600" viewBox="0 0 1800 600"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#fff0b5"/><stop offset=".45" stop-color="${gold}"/><stop offset="1" stop-color="#9b6417"/></linearGradient></defs><rect width="1800" height="600" fill="${bg}"/><rect x="24" y="24" width="1752" height="552" rx="34" fill="none" stroke="url(#g)" stroke-width="12"/><path d="M70 90 H1730 M70 510 H1730" stroke="url(#g)" stroke-width="3"/><text x="900" y="285" text-anchor="middle" font-size="190" font-weight="bold" fill="url(#g)" font-family="Arial,sans-serif">${title}</text><text x="900" y="390" text-anchor="middle" font-size="58" fill="#fff4d6" font-family="Arial,sans-serif">${subtitle}</text><text x="900" y="475" text-anchor="middle" font-size="34" fill="${gold}" font-family="Arial,sans-serif">${tagline}</text></svg>`;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'lawhati-preview.svg'; a.click();
    URL.revokeObjectURL(url);
  }

  const categories = [
    ['sign', Store], ['banner', FileImage], ['fabric', Shirt], ['sticker', Sticker], ['paper', Printer]
  ];

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><div className="brand-mark">ل</div><div><b>لوحتي</b><small>استوديو التصميم والطباعة</small></div></div>
      <div className="top-actions"><span className="save-state"><Check size={15}/> تم حفظ التعديلات محلياً</span><button className="primary" onClick={() => setShowPrint(true)}><Printer size={17}/> تجهيز للطباعة</button><button className="icon-btn" aria-label="القائمة"><Menu/></button></div>
    </header>

    <main className="workspace">
      <aside className="rail">
        <button className={activeTool==='text'?'selected':''} onClick={()=>setActiveTool('text')}><Type/><span>النصوص</span></button>
        <button className={activeTool==='images'?'selected':''} onClick={()=>setActiveTool('images')}><ImagePlus/><span>الصور</span></button>
        <button className={activeTool==='shapes'?'selected':''} onClick={()=>setActiveTool('shapes')}><Shapes/><span>الأشكال</span></button>
        <button className={activeTool==='layers'?'selected':''} onClick={()=>{setActiveTool('layers');setLayers(!layers)}}><Layers/><span>الطبقات</span></button>
        <button className={activeTool==='style'?'selected':''} onClick={()=>setActiveTool('style')}><Palette/><span>الألوان</span></button>
      </aside>

      <section className="editor-area">
        <div className="editor-heading"><div><span className="eyebrow">مساحة العمل</span><h1>تصميم لافتتك</h1></div><div className="history"><button title="تراجع"><Undo2/></button><button title="إعادة"><Redo2/></button><span className="divider-v"/><button onClick={exportPreview}><Download size={17}/> تصدير معاينة SVG</button></div></div>
        <div className="canvas-stage">
          <div className="canvas-wrap" style={{aspectRatio:'3 / 1'}}>
            <div className="sign-preview" style={{'--bg':bg,'--gold':gold}}>
              <div className="corner-pattern">✧ ❖ ✧</div>
              <div className="sign-logo">✦</div>
              <div className="sign-title">{title}</div>
              <div className="gold-rule"/>
              <div className="sign-subtitle">{subtitle}</div>
              <div className="sign-services"><span>لافتات ولوحات</span><span>بنرات وإعلانات</span><span>أقمشة وملابس</span><span>استيكرات وملصقات</span><span>مطبوعات ورقية</span></div>
              <div className="sign-tagline">{tagline}</div>
              <div className="bottom-swoosh"/>
            </div>
          </div>
          <div className="canvas-caption"><span>معاينة التصميم · نسبة 3:1</span><span>{preset.width} × {preset.height} {preset.unit}</span></div>
        </div>
        <div className="quick-bar"><button onClick={()=>setShowPrint(true)}><Ruler/> مقاس وتجهيز الطباعة</button><button onClick={()=>setActiveTool('style')}><Palette/> تخصيص الألوان</button><button onClick={()=>setActiveTool('text')}><Type/> تحرير النصوص</button></div>
      </section>

      <aside className="properties">
        <div className="panel-title"><div><span className="eyebrow">لوحة التحكم</span><h2>خصائص التصميم</h2></div><Sparkles className="spark"/></div>
        <section className="property-section"><h3>نوع التصميم</h3><div className="category-grid">{categories.map(([key,Icon])=><button key={key} className={kind===key?'category active':''} onClick={()=>chooseKind(key)}><Icon size={18}/><span>{presets[key].label}</span></button>)}</div></section>
        {activeTool==='text' && <section className="property-section"><h3>تحرير النصوص</h3><label>العنوان الرئيسي</label><input value={title} onChange={e=>setTitle(e.target.value)}/><label>العنوان الفرعي</label><input value={subtitle} onChange={e=>setSubtitle(e.target.value)}/><label>العبارة التسويقية</label><input value={tagline} onChange={e=>setTagline(e.target.value)}/></section>}
        {activeTool==='style' && <section className="property-section"><h3>الألوان</h3><label>لون الخلفية</label><div className="color-row"><input type="color" value={bg} onChange={e=>setBg(e.target.value)}/><code>{bg}</code></div><label>اللون الذهبي</label><div className="color-row"><input type="color" value={gold} onChange={e=>setGold(e.target.value)}/><code>{gold}</code></div></section>}
        {activeTool==='images' && <section className="property-section"><h3>الصور والشعار</h3><div className="upload-placeholder"><ImagePlus/><b>إضافة صورة أو شعار</b><small>سيتم تفعيل رفع الصور في المرحلة التالية</small></div></section>}
        {activeTool==='shapes' && <section className="property-section"><h3>الأشكال والزخارف</h3><div className="shape-list"><button>إطار ذهبي</button><button>خط فاصل</button><button>زخرفة عربية</button></div></section>}
        {activeTool==='layers' && <section className="property-section"><h3>الطبقات</h3><div className="layer-row">النص الرئيسي <span>مرئية</span></div><div className="layer-row">الخلفية <span>مرئية</span></div><div className="layer-row">الزخارف <span>مرئية</span></div></section>}
        <section className="property-section"><div className="section-line"><h3>إعداد الطباعة</h3><button className="text-btn" onClick={()=>setShowPrint(true)}>تعديل</button></div><div className="preset-card"><div className="preset-icon"><Printer/></div><div><b>{kind==='sign'?'لافتة فلكس – 3 متر':preset.label}</b><small>{preset.material} · {preset.finish}</small></div><Check className="check"/></div><div className="spec-grid"><div><small>المقاس</small><b>{preset.width} × {preset.height} سم</b></div><div><small>الدقة</small><b>{preset.dpi} DPI</b></div><div><small>هوامش القص</small><b>{preset.bleed?'مفعّلة':'متوقفة'}</b></div><div><small>الأبعاد بالبكسل</small><b>{pixelSize.w.toLocaleString('en')} × {pixelSize.h.toLocaleString('en')}</b></div></div></section>
        <button className="print-cta" onClick={()=>setShowPrint(true)}><Printer size={18}/> إعداد ملف المطبعة <span>←</span></button>
      </aside>
    </main>

    {showPrint && <div className="modal-backdrop" onClick={()=>setShowPrint(false)}><div className="print-modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><span className="eyebrow">إعدادات الإنتاج</span><h2>تجهيز ملف الطباعة</h2></div><button className="icon-btn" onClick={()=>setShowPrint(false)}>×</button></div><label>الخامة</label><input value={preset.material} onChange={e=>updatePreset('material',e.target.value)}/><div className="two-fields"><div><label>العرض (سم)</label><input type="number" value={preset.width} onChange={e=>updatePreset('width',Number(e.target.value))}/></div><div><label>الارتفاع (سم)</label><input type="number" value={preset.height} onChange={e=>updatePreset('height',Number(e.target.value))}/></div></div><div className="two-fields"><div><label>التشطيب</label><select value={preset.finish} onChange={e=>updatePreset('finish',e.target.value)}><option>Satin</option><option>Matte</option><option>Glossy</option><option>حسب الخامة</option></select></div><div><label>الدقة</label><select value={preset.dpi} onChange={e=>updatePreset('dpi',Number(e.target.value))}><option value="150">150 DPI</option><option value="200">200 DPI</option><option value="300">300 DPI</option></select></div></div><label className="checkline"><input type="checkbox" checked={preset.bleed} onChange={e=>updatePreset('bleed',e.target.checked)}/> تفعيل هوامش القص (Bleed)</label><div className="pixel-note">الأبعاد الاسمية بالبكسل: <b>{pixelSize.w.toLocaleString('en')} × {pixelSize.h.toLocaleString('en')}</b><small>تأكيد إعدادات الدقة والقص النهائية يكون مع المطبعة حسب جهاز الطباعة والخامة.</small></div><button className="primary full" onClick={()=>setShowPrint(false)}><Check size={17}/> اعتماد الإعدادات</button></div></div>}
    <footer className="footer">لوحتي © 2026 <span>استوديو التصميم والطباعة الاحترافية</span><span>الإصدار الأولي · قيد التطوير</span></footer>
  </div>;
}