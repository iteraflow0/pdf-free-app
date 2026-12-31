package br.com.iteraflow.pdffree;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.content.FileProvider;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static class PendingPdf {
        final String path;
        final String name;
        PendingPdf(String path, String name) {
            this.path = path;
            this.name = name;
        }
    }

    private static final String PREFS_NAME = "pdffree_prefs";
    private static final String PREF_DARK_THEME = "dark_theme";
    private static final int MAX_BASE64_CHARS = 70_000_000; // ~50 MB em PDF binario
    private static final long MAX_INCOMING_BYTES = 100L * 1024L * 1024L; // 100 MB
    private static final int MAX_PDF_NAME_LEN = 100;

    private final AtomicReference<PendingPdf> pendingPdf = new AtomicReference<>(null);
    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();
    private boolean bridgeAttached = false;
    private String lastHandledIntentKey = null;
    private volatile Boolean lastAppliedDark = null;
    private volatile String lastIncomingPath = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        EdgeToEdge.enable(this);
        super.onCreate(savedInstanceState);

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        boolean systemDark = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        boolean initialDark = prefs.contains(PREF_DARK_THEME) ? prefs.getBoolean(PREF_DARK_THEME, systemDark) : systemDark;
        applyWindowColors(initialDark, false);
        attachBridge();

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getSafeWebView();
                if (webView == null) {
                    finish();
                    return;
                }
                webView.evaluateJavascript(
                    "(function(){if(typeof window.__pdffreeHandleBack==='function'){return window.__pdffreeHandleBack();}return false;})()",
                    result -> {
                        if ("true".equals(result)) {
                            return;
                        }
                        if (webView.canGoBack()) {
                            webView.goBack();
                        } else {
                            finish();
                        }
                    }
                );
            }
        });

        handleIncomingIntent(getIntent(), false);
    }

    @Override
    public void load() {
        super.load();
        attachBridge();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        attachBridge();
        handleIncomingIntent(intent, true);
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        // Reaplica o tema manual DEPOIS do post() interno do SystemBars do Capacitor
        getWindow().getDecorView().post(() ->
            getWindow().getDecorView().post(() -> {
                Boolean dark = lastAppliedDark;
                if (dark == null) {
                    SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
                    boolean sysDark = (newConfig.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
                    dark = prefs.contains(PREF_DARK_THEME) ? prefs.getBoolean(PREF_DARK_THEME, sysDark) : sysDark;
                }
                applyWindowColors(dark, false);
            })
        );
    }

    @Override
    public void onDestroy() {
        ioExecutor.shutdownNow();
        super.onDestroy();
    }

    private WebView getSafeWebView() {
        if (getBridge() != null && getBridge().getWebView() != null) {
            return getBridge().getWebView();
        }
        return null;
    }

    private synchronized void attachBridge() {
        if (bridgeAttached) return;
        WebView webView = getSafeWebView();
        if (webView != null) {
            webView.addJavascriptInterface(new PdfFreeBridge(), "PdfFreeAndroid");
            bridgeAttached = true;
        }
    }

    private void dispatchJsEvent(String jsCode) {
        WebView webView = getSafeWebView();
        if (webView != null) {
            webView.post(() -> webView.evaluateJavascript(jsCode, null));
        }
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

        // Evita copiar o mesmo Intent duas vezes no cold start (BridgeActivity.onCreate -> onNewIntent)
        final String intentKey = action + "|" + uri.toString() + "|" + System.identityHashCode(intent);
        if (intentKey.equals(lastHandledIntentKey)) {
            return;
        }
        lastHandledIntentKey = intentKey;

        final Uri targetUri = uri;
        ioExecutor.execute(() -> {
            String displayName = resolveDisplayName(targetUri);
            File copied = copyUriToCache(targetUri);
            if (copied == null) {
                dispatchJsEvent("window.dispatchEvent(new CustomEvent('pdffree-incoming-error',{detail:'Não foi possível ler o PDF recebido.'}));");
                return;
            }

            lastIncomingPath = copied.getAbsolutePath();
            pendingPdf.set(new PendingPdf(copied.getAbsolutePath(), displayName));
            if (notifyWeb) {
                dispatchJsEvent("window.dispatchEvent(new Event('pdffree-incoming'));");
            } else {
                // Tambem notifica caso a pagina ja tenha carregado antes da copia terminar
                dispatchJsEvent("window.dispatchEvent(new Event('pdffree-incoming'));");
            }
        });
    }

    private String sanitizePdfName(String raw) {
        String name = (raw == null || raw.trim().isEmpty()) ? "documento.pdf" : raw;
        name = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (name.isEmpty()) name = "documento.pdf";
        if (name.toLowerCase().endsWith(".pdf")) {
            name = name.substring(0, name.length() - 4);
        }
        if (name.isEmpty()) name = "documento";
        if (name.length() > MAX_PDF_NAME_LEN - 4) {
            name = name.substring(0, MAX_PDF_NAME_LEN - 4).trim();
        }
        return name + ".pdf";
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
        return sanitizePdfName(name);
    }

    private File copyUriToCache(Uri uri) {
        File incomingDir = new File(getCacheDir(), "incoming");
        if (!incomingDir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            incomingDir.mkdirs();
        }
        // Mantem apenas os 2 arquivos mais recentes para evitar 404 por exclusao prematura
        File[] old = incomingDir.listFiles((dir, n) -> n.startsWith("incoming_pdf_"));
        if (old != null && old.length > 2) {
            java.util.Arrays.sort(old, (a, b) -> Long.compare(a.lastModified(), b.lastModified()));
            for (int i = 0; i < old.length - 1; i++) {
                //noinspection ResultOfMethodCallIgnored
                old[i].delete();
            }
        }

        File out = new File(incomingDir, "incoming_pdf_" + System.currentTimeMillis() + ".pdf");
        try (InputStream in = getContentResolver().openInputStream(uri);
             FileOutputStream fos = new FileOutputStream(out)) {
            if (in == null) {
                //noinspection ResultOfMethodCallIgnored
                out.delete();
                return null;
            }
            byte[] buf = new byte[16384];
            int len;
            long totalBytes = 0;
            while ((len = in.read(buf)) > 0) {
                totalBytes += len;
                if (totalBytes > MAX_INCOMING_BYTES) {
                    //noinspection ResultOfMethodCallIgnored
                    out.delete();
                    notifyToast("Este PDF ultrapassa o limite de 100 MB.");
                    return null;
                }
                fos.write(buf, 0, len);
            }
            fos.flush();
            if (out.length() == 0) {
                //noinspection ResultOfMethodCallIgnored
                out.delete();
                return null;
            }
            return out;
        } catch (Exception e) {
            //noinspection ResultOfMethodCallIgnored
            out.delete();
            return null;
        }
    }

    private void applyWindowColors(boolean dark, boolean persist) {
        lastAppliedDark = dark;
        if (persist) {
            try {
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putBoolean(PREF_DARK_THEME, dark).apply();
            } catch (Exception ignored) {
            }
        }
        int bgColor = dark ? Color.parseColor("#111113") : Color.parseColor("#F6F5F1");
        try {
            getWindow().getDecorView().setBackgroundColor(bgColor);
            WebView webView = getSafeWebView();
            if (webView != null) {
                webView.setBackgroundColor(bgColor);
            }
            WindowInsetsControllerCompat ctrl = new WindowInsetsControllerCompat(
                getWindow(),
                getWindow().getDecorView()
            );
            ctrl.setAppearanceLightStatusBars(!dark);
            ctrl.setAppearanceLightNavigationBars(!dark);
        } catch (Exception ignored) {
        }
    }

    private void deleteDirFiles(File dir, String keepAbsolutePath) {
        if (dir == null || !dir.exists()) return;
        File[] files = dir.listFiles();
        if (files == null) return;
        for (File f : files) {
            if (f.isFile() && (keepAbsolutePath == null || !f.getAbsolutePath().equals(keepAbsolutePath))) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
        }
    }

    private void notifyToast(String message) {
        String safe = JSONObject.quote(message);
        dispatchJsEvent("window.dispatchEvent(new CustomEvent('pdffree-native-toast',{detail:" + safe + "}));");
    }

    private File writeSharedFile(String safeName, byte[] data) throws Exception {
        File sharedDir = new File(getCacheDir(), "shared");
        if (!sharedDir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            sharedDir.mkdirs();
        }
        // Limpa arquivos compartilhados com mais de 1 hora
        long cutoff = System.currentTimeMillis() - 3600_000L;
        File[] old = sharedDir.listFiles();
        if (old != null) {
            for (File f : old) {
                if (f.lastModified() < cutoff) {
                    //noinspection ResultOfMethodCallIgnored
                    f.delete();
                }
            }
        }
        File out = new File(sharedDir, safeName);
        try (FileOutputStream fos = new FileOutputStream(out)) {
            fos.write(data);
            fos.flush();
        }
        return out;
    }

    public class PdfFreeBridge {
        @JavascriptInterface
        public String takePendingPdf() {
            PendingPdf item = pendingPdf.getAndSet(null);
            if (item == null) return "";
            try {
                // Codifica cada segmento do caminho para espacos/acentos nao quebrarem o fetch()
                String[] parts = item.path.split("/");
                StringBuilder encoded = new StringBuilder();
                for (String p : parts) {
                    if (p.isEmpty()) continue;
                    encoded.append('/').append(Uri.encode(p));
                }
                JSONObject obj = new JSONObject();
                obj.put("url", "https://localhost/_capacitor_file_" + encoded);
                obj.put("name", item.name != null ? item.name : "documento.pdf");
                return obj.toString();
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void sharePdfBase64(String fileName, String base64Data) {
            ioExecutor.execute(() -> {
                try {
                    if (base64Data == null || base64Data.isEmpty() || base64Data.length() > MAX_BASE64_CHARS) {
                        notifyToast("PDF muito grande para compartilhar diretamente (limite ~50 MB).");
                        return;
                    }
                    String safeName = sanitizePdfName(fileName);
                    byte[] data = Base64.decode(base64Data, Base64.DEFAULT);
                    File out = writeSharedFile(safeName, data);
                    Uri contentUri = FileProvider.getUriForFile(
                        MainActivity.this,
                        getPackageName() + ".fileprovider",
                        out
                    );
                    Intent shareIntent = new Intent(Intent.ACTION_SEND);
                    shareIntent.setType("application/pdf");
                    shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                    shareIntent.putExtra(Intent.EXTRA_SUBJECT, safeName);
                    shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                    Intent chooser = Intent.createChooser(shareIntent, "Compartilhar PDF");
                    chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    runOnUiThread(() -> startActivity(chooser));
                } catch (OutOfMemoryError oom) {
                    notifyToast("Memória insuficiente para compartilhar este PDF.");
                } catch (Exception e) {
                    notifyToast("Não foi possível compartilhar este PDF.");
                }
            });
        }

        @JavascriptInterface
        public void savePdfToDownloads(String fileName, String base64Data) {
            ioExecutor.execute(() -> {
                Uri itemUri = null;
                ContentResolver resolver = getContentResolver();
                try {
                    if (base64Data == null || base64Data.isEmpty() || base64Data.length() > MAX_BASE64_CHARS) {
                        notifyToast("PDF muito grande para salvar por esta rota (limite ~50 MB).");
                        return;
                    }
                    String safeName = sanitizePdfName(fileName);
                    byte[] data = Base64.decode(base64Data, Base64.DEFAULT);

                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        ContentValues values = new ContentValues();
                        values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                        values.put(MediaStore.Downloads.MIME_TYPE, "application/pdf");
                        values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                        values.put(MediaStore.Downloads.IS_PENDING, 1);

                        itemUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                        if (itemUri == null) throw new Exception("MediaStore retornou null");

                        try (OutputStream os = resolver.openOutputStream(itemUri)) {
                            if (os == null) throw new Exception("OutputStream null");
                            os.write(data);
                            os.flush();
                        }
                        values.clear();
                        values.put(MediaStore.Downloads.IS_PENDING, 0);
                        int updated = resolver.update(itemUri, values, null, null);
                        if (updated <= 0) throw new Exception("MediaStore não publicou o arquivo");
                        itemUri = null; // publicado com sucesso, nao apagar
                        notifyToast("Salvo em Downloads: " + safeName);
                    } else {
                        // Android 8/9: abre menu de compartilhar/salvar
                        sharePdfBase64(safeName, base64Data);
                    }
                } catch (OutOfMemoryError oom) {
                    if (itemUri != null) {
                        try { resolver.delete(itemUri, null, null); } catch (Exception ignored) {}
                    }
                    notifyToast("Memória insuficiente para salvar este PDF.");
                } catch (Exception e) {
                    if (itemUri != null) {
                        try { resolver.delete(itemUri, null, null); } catch (Exception ignored) {}
                    }
                    notifyToast("Não foi possível salvar em Downloads.");
                }
            });
        }

        @JavascriptInterface
        public void clearTempCaches() {
            ioExecutor.execute(() -> {
                try {
                    deleteDirFiles(new File(getCacheDir(), "shared"), null);
                    // Limpar historico so esta disponivel na home (nenhum PDF aberto)
                    String keep = (pendingPdf.get() != null) ? lastIncomingPath : null;
                    deleteDirFiles(new File(getCacheDir(), "incoming"), keep);
                    if (keep == null) {
                        lastIncomingPath = null;
                    }
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void setSystemBarStyle(boolean dark) {
            runOnUiThread(() -> applyWindowColors(dark, true));
        }
    }
}
