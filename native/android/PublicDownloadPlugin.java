package com.lawhati.studio.plugins;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.OutputStream;
import java.util.Locale;

// Writes a file into the shared Downloads collection (MediaStore.Downloads),
// so «حفظ المشروع» and the PNG/SVG exports are visible in Downloads and the
// file manager. A Blob anchor download inside the WebView never lands there.
@CapacitorPlugin(name = "PublicDownload")
public class PublicDownloadPlugin extends Plugin {
    // Only characters forbidden in file names are replaced. Arabic letters,
    // spaces and the «- عمودي» / «- أفقي» suffix stay exactly as written,
    // so the project name is readable in the file manager.
    static String safeFileName(String requestedName) {
        String safeName = requestedName == null ? ""
                : requestedName.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (safeName.isEmpty() || safeName.replace(".", "").isEmpty()) {
            return "lawhati-file";
        }
        return safeName;
    }

    @PluginMethod
    public void saveFile(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.reject("الحفظ في مجلد التنزيلات يتطلب Android 10 أو أحدث.");
            return;
        }

        String base64 = call.getString("base64");
        String mimeType = call.getString("mimeType", "application/octet-stream");
        String requestedName = call.getString("fileName", "lawhati-file");
        if (base64 == null || base64.isEmpty()) {
            call.reject("بيانات الملف فارغة.");
            return;
        }
        if (!"application/json".equals(mimeType)
                && !"application/pdf".equals(mimeType)
                && !"image/png".equals(mimeType)
                && !"image/svg+xml".equals(mimeType)) {
            call.reject("صيغة الملف غير مدعومة.");
            return;
        }

        String safeName = safeFileName(requestedName);
        String extension = "application/json".equals(mimeType) ? ".json"
                : ("application/pdf".equals(mimeType) ? ".pdf"
                : ("image/png".equals(mimeType) ? ".png" : ".svg"));
        if (!safeName.toLowerCase(Locale.ROOT).endsWith(extension)) {
            safeName += extension;
        }

        Uri fileUri = null;
        ContentResolver resolver = getContext().getContentResolver();
        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
            values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
            values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            values.put(MediaStore.Downloads.IS_PENDING, 1);

            Uri collection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            fileUri = resolver.insert(collection, values);
            if (fileUri == null) {
                throw new IllegalStateException("تعذر إنشاء ملف في التنزيلات.");
            }

            try (OutputStream output = resolver.openOutputStream(fileUri, "w")) {
                if (output == null) {
                    throw new IllegalStateException("تعذر فتح ملف التنزيلات للكتابة.");
                }
                output.write(bytes);
                output.flush();
            }

            ContentValues published = new ContentValues();
            published.put(MediaStore.Downloads.IS_PENDING, 0);
            if (resolver.update(fileUri, published, null, null) < 1) {
                throw new IllegalStateException("تعذر إظهار الملف في التنزيلات.");
            }

            // Verify what MediaStore actually stored: a duplicate display
            // name is silently renamed by Android (e.g. "name (1).json"),
            // so reporting the requested name would send the user looking
            // for a file that is not there under that name. Read back the
            // real DISPLAY_NAME and SIZE and only then claim success.
            String actualName = safeName;
            long actualSize = -1;
            try (Cursor cursor = resolver.query(fileUri,
                    new String[]{MediaStore.Downloads.DISPLAY_NAME, MediaStore.Downloads.SIZE},
                    null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) {
                    String queried = cursor.getString(0);
                    if (queried != null && !queried.isEmpty()) actualName = queried;
                    if (!cursor.isNull(1)) actualSize = cursor.getLong(1);
                }
            }
            if (actualSize != bytes.length) {
                throw new IllegalStateException("تعذر التحقق من ملف التنزيلات بعد حفظه.");
            }

            JSObject result = new JSObject();
            result.put("uri", fileUri.toString());
            result.put("fileName", actualName);
            result.put("size", actualSize);
            result.put("relativePath", Environment.DIRECTORY_DOWNLOADS);
            call.resolve(result);
        } catch (Exception error) {
            if (fileUri != null) {
                try { resolver.delete(fileUri, null, null); } catch (Exception ignored) {}
            }
            String message = error.getMessage() == null ? "تعذر حفظ الملف في التنزيلات." : error.getMessage();
            call.reject(message, error);
        }
    }
}
