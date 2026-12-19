package com.lawhati.studio.plugins;

import android.content.ContentResolver;
import android.content.ContentValues;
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

@CapacitorPlugin(name = "PublicMedia")
public class PublicMediaPlugin extends Plugin {
    @PluginMethod
    public void saveImage(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.reject("الحفظ في مجلد الصور العام يتطلب Android 10 أو أحدث.");
            return;
        }

        String base64 = call.getString("base64");
        String mimeType = call.getString("mimeType", "image/jpeg");
        String requestedName = call.getString("fileName", "lawhati-image.jpg");
        if (base64 == null || base64.isEmpty()) {
            call.reject("بيانات الصورة فارغة.");
            return;
        }
        if (!"image/jpeg".equals(mimeType) && !"image/png".equals(mimeType) && !"image/webp".equals(mimeType)) {
            call.reject("صيغة الصورة غير مدعومة.");
            return;
        }

        String safeName = requestedName.replaceAll("[^A-Za-z0-9._-]", "_");
        String extension = "image/png".equals(mimeType) ? ".png" : ("image/webp".equals(mimeType) ? ".webp" : ".jpg");
        if (!safeName.toLowerCase(Locale.ROOT).endsWith(extension)) {
            safeName += extension;
        }

        Uri imageUri = null;
        ContentResolver resolver = getContext().getContentResolver();
        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            ContentValues values = new ContentValues();
            values.put(MediaStore.Images.Media.DISPLAY_NAME, safeName);
            values.put(MediaStore.Images.Media.MIME_TYPE, mimeType);
            values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Lawhati Studio");
            values.put(MediaStore.Images.Media.IS_PENDING, 1);

            Uri collection = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            imageUri = resolver.insert(collection, values);
            if (imageUri == null) {
                throw new IllegalStateException("تعذر إنشاء ملف في معرض الصور.");
            }

            try (OutputStream output = resolver.openOutputStream(imageUri, "w")) {
                if (output == null) {
                    throw new IllegalStateException("تعذر فتح ملف الصورة للكتابة.");
                }
                output.write(bytes);
                output.flush();
            }

            ContentValues published = new ContentValues();
            published.put(MediaStore.Images.Media.IS_PENDING, 0);
            if (resolver.update(imageUri, published, null, null) < 1) {
                throw new IllegalStateException("تعذر إظهار الصورة في معرض الصور.");
            }

            JSObject result = new JSObject();
            result.put("uri", imageUri.toString());
            result.put("fileName", safeName);
            result.put("relativePath", Environment.DIRECTORY_PICTURES + "/Lawhati Studio");
            call.resolve(result);
        } catch (Exception error) {
            if (imageUri != null) {
                try { resolver.delete(imageUri, null, null); } catch (Exception ignored) {}
            }
            String message = error.getMessage() == null ? "تعذر حفظ الصورة في معرض الصور." : error.getMessage();
            call.reject(message, error);
        }
    }
}
