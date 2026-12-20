import {tr} from '../i18n.js';
// Saving a file so it actually reaches the phone's Downloads folder.
//
// A Blob anchor download inside the Android WebView goes nowhere: no file
// appears in Downloads or the file manager (Hilal pressed «حفظ المشروع»
// and found no lawhati-project.json). On native, the bytes go through the
// PublicDownload plugin, which writes them into MediaStore Downloads.
// On the web the ordinary anchor download is correct and stays.
export async function blobToBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  // Encode in 3-byte-aligned chunks so no single giant binary
  // string is built beside the base64 result on a weak phone.
  const parts = [];
  const CHUNK = 0x8000 - (0x8000 % 3);
  for (let i = 0; i < bytes.length; i += CHUNK) {
    parts.push(btoa(String.fromCharCode(...bytes.subarray(i, i + CHUNK))));
  }
  return parts.join('');
}

export async function saveBlobToDownloads({ blob, name, isNative, plugin, fallbackDownload }) {
  if (isNative) {
    const saved = await plugin.saveFile({
      base64: await blobToBase64(blob),
      mimeType: blob.type || 'application/octet-stream',
      fileName: name,
    });
    if (!saved?.uri) throw new Error(tr("لم يُرجع نظام التنزيلات مساراً صالحاً للملف المحفوظ."));
    return { uri: saved.uri, fileName: saved.fileName || name, relativePath: saved.relativePath || 'Download' };
  }
  fallbackDownload(blob, name);
  return { uri: null, fileName: name, relativePath: 'Download' };
}
