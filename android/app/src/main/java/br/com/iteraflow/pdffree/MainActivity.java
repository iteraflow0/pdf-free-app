package br.com.iteraflow.pdffree;

import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private volatile String pendingPath = null;
    private volatile String pendingName = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.addJavascriptInterface(new PdfFreeBridge(), "PdfFreeAndroid");
        }

        handleIncomingIntent(getIntent(), false);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingIntent(intent, true);
    }

    private void handleIncomingIntent(Intent intent, boolean notifyWeb) {
        if (intent == null) return;
        String action = intent.getAction();
        Uri uri = null;

        if (Intent.ACTION_VIEW.equals(action)) {
            uri = intent.getData();
        } else if (Intent.ACTION_SEND.equals(action)) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                uri = intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class);
            } else {
                @SuppressWarnings("deprecation")
                Uri legacy = intent.getParcelableExtra(Intent.EXTRA_STREAM);
                uri = legacy;
            }
        }

        if (uri == null) return;

        String displayName = resolveDisplayName(uri);
        File copied = copyUriToCache(uri);
        if (copied == null) return;

        pendingPath = copied.getAbsolutePath();
        pendingName = displayName;

        if (notifyWeb && getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().post(() ->
                getBridge().getWebView().evaluateJavascript(
                    "window.dispatchEvent(new Event('pdffree-incoming'));",
                    null
                )
            );
        }
    }

    private String resolveDisplayName(Uri uri) {
        String name = null;
        if ("content".equals(uri.getScheme())) {
            try (Cursor cursor = getContentResolver().query(uri, null, null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) {
                    int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                    if (idx >= 0) name = cursor.getString(idx);
                }
            } catch (Exception ignored) {
            }
        }
        if (name == null || name.trim().isEmpty()) {
            String last = uri.getLastPathSegment();
            name = (last != null && !last.trim().isEmpty()) ? last : "documento.pdf";
        }
        name = name.replaceAll("[\\\\/:*?\"<>|]", "_").trim();
        if (!name.toLowerCase().endsWith(".pdf")) {
            name += ".pdf";
        }
        return name;
    }

    private File copyUriToCache(Uri uri) {
        File cacheDir = getCacheDir();
        // Limpa cópias temporárias anteriores para não acumular lixo
        File[] old = cacheDir.listFiles((dir, n) -> n.startsWith("incoming_pdf_"));
        if (old != null) {
            for (File f : old) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
        }

        File out = new File(cacheDir, "incoming_pdf_" + System.currentTimeMillis() + ".pdf");
        try (InputStream in = getContentResolver().openInputStream(uri);
             FileOutputStream fos = new FileOutputStream(out)) {
            if (in == null) return null;
            byte[] buf = new byte[16384];
            int len;
            while ((len = in.read(buf)) > 0) {
                fos.write(buf, 0, len);
            }
            fos.flush();
            return out.length() > 0 ? out : null;
        } catch (Exception e) {
            return null;
        }
    }

    public class PdfFreeBridge {
        @JavascriptInterface
        public boolean isNativeAndroid() {
            return true;
        }

        @JavascriptInterface
        public String takePendingPdf() {
            String path = pendingPath;
            String name = pendingName;
            if (path == null) return "";
            pendingPath = null;
            pendingName = null;
            try {
                JSONObject obj = new JSONObject();
                obj.put("url", "https://localhost/_capacitor_file_" + path);
                obj.put("name", name != null ? name : "documento.pdf");
                return obj.toString();
            } catch (Exception e) {
                return "";
            }
        }
    }
}
