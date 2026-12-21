import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './style.css';
import { clearSavedDesign } from './editor/designStorage.js';
import {tr,applyDocumentLang,getLang} from './i18n.js';

applyDocumentLang();
if ('serviceWorker' in navigator && import.meta.env.PROD) { window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {})); }

// Never leave the user on a black screen: if rendering ever throws
// (e.g. a corrupt/oversized saved design), offer a clean restart.
class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.error(error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div dir={getLang()==='en'?'ltr':'rtl'} style={{ minHeight: '100vh', background: '#171411', color: '#fff1d1', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, fontFamily: 'Tahoma, Arial, sans-serif', textAlign: 'center' }}>
        <h1 style={{ fontSize: 22, margin: 0 }}>{tr("حدث خطأ غير متوقع")}</h1>
        <p style={{ margin: 0, lineHeight: 1.8 }}>{tr("أعد فتح التطبيق، وإن تكرر الخطأ فابدأ بتصميم جديد (سيُحذف التصميم المحفوظ الحالي فقط).")}</p>
        <button onClick={() => location.reload()} style={{ padding: '12px 28px', borderRadius: 10, border: 0, background: '#e9b94f', color: '#171411', fontSize: 16, fontWeight: 700 }}>{tr("إعادة فتح التطبيق")}</button>
        <button onClick={async () => { try { await clearSavedDesign(); } catch { try { localStorage.removeItem('lawhati-design'); } catch {} } location.reload(); }} style={{ padding: '12px 28px', borderRadius: 10, border: '1px solid #e9b94f', background: 'transparent', color: '#fff1d1', fontSize: 16 }}>{tr("بدء تصميم جديد")}</button>
      </div>
    );
  }
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode><ErrorBoundary><App /></ErrorBoundary></React.StrictMode>
);

requestAnimationFrame(()=>requestAnimationFrame(()=>document.getElementById('boot')?.remove()));
