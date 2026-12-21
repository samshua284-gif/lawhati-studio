import { useEffect, useRef, useState } from 'react';
import { tr } from '../i18n.js';
import { SIGNATURE_PAD, renderSignaturePng } from './signature.js';

// Finger signature pad: draw with finger/mouse, pen colour + width,
// undo stroke, clear, then add as a transparent image element.
export default function SignaturePad({ initialStrokes, onAdd }) {
  const canvasRef = useRef(null);
  const drawing = useRef(null);
  const [strokes, setStrokes] = useState(() => initialStrokes || []);
  const [color, setColor] = useState('#1a2a6b');
  const [penWidth, setPenWidth] = useState(5);

  const redraw = (all) => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const s of all) {
      if (!s.points.length) continue;
      ctx.strokeStyle = s.color; ctx.lineWidth = s.width;
      ctx.beginPath();
      s.points.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      if (s.points.length === 1) ctx.lineTo(s.points[0].x + 0.1, s.points[0].y);
      ctx.stroke();
    }
  };
  useEffect(() => { redraw(strokes); }, [strokes]);

  const point = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return { x: (e.clientX - rect.left) / rect.width * SIGNATURE_PAD.width,
      y: (e.clientY - rect.top) / rect.height * SIGNATURE_PAD.height };
  };
  const start = (e) => {
    e.preventDefault();
    canvasRef.current.setPointerCapture?.(e.pointerId);
    drawing.current = { color, width: penWidth, points: [point(e)] };
    setStrokes(prev => [...prev, drawing.current]);
  };
  const move = (e) => {
    if (!drawing.current) return;
    e.preventDefault();
    drawing.current.points.push(point(e));
    redraw([...strokes.slice(0, -1), drawing.current]);
  };
  const end = () => {
    if (!drawing.current) return;
    const done = drawing.current; drawing.current = null;
    setStrokes(prev => [...prev.slice(0, -1), { ...done, points: [...done.points] }]);
  };
  const add = () => {
    const rendered = renderSignaturePng(strokes,
      () => document.createElement('canvas'));
    if (rendered) onAdd(strokes, rendered);
  };

  return <div>
    <canvas ref={canvasRef} width={SIGNATURE_PAD.width} height={SIGNATURE_PAD.height}
      data-lawhati-signature-pad
      style={{ width: '100%', aspectRatio: '900 / 360', touchAction: 'none',
        background: 'repeating-conic-gradient(#3a3a3a 0% 25%,#2a2a2a 0% 50%) 50%/16px 16px',
        border: '1px dashed var(--border,#888)', borderRadius: 12 }}
      onPointerDown={start} onPointerMove={move}
      onPointerUp={end} onPointerCancel={end} onPointerLeave={end} />
    <label>{tr("لون القلم")}</label>
    <div className="color-row">
      {['#1a2a6b', '#111111', '#7a1f1f', '#14532d'].map(c =>
        <button key={c} type="button" aria-label={c} onClick={() => setColor(c)}
          style={{ width: 36, height: 36, borderRadius: '50%', background: c,
            border: color === c ? '3px solid #e9b94f' : '1px solid #888' }} />)}
      <input type="color" value={color} onChange={e => setColor(e.target.value)} />
      <code>{color}</code>
    </div>
    <label>{tr("سماكة القلم:")} {penWidth}</label>
    <input type="range" min="2" max="14" step="1" value={penWidth}
      onChange={e => setPenWidth(+e.target.value)} />
    <div className="shape-list">
      <button type="button" disabled={!strokes.length}
        onClick={() => setStrokes(prev => prev.slice(0, -1))}>{tr("تراجع عن خط")}</button>
      <button type="button" disabled={!strokes.length}
        onClick={() => setStrokes([])}>{tr("مسح التوقيع")}</button>
    </div>
    <button type="button" className="primary full" style={{ marginTop: 10 }}
      disabled={!strokes.length} onClick={add}>
      {tr("إضافة التوقيع إلى التصميم")}
    </button>
    <small className="muted tiny">{tr("يُضاف التوقيع صورة شفافة فوق الاسم، ويمكن تحريكه وتكبيره وتدويره وتجميده كأي صورة.")}</small>
  </div>;
}
