package app.juder.pulsedj;
import android.app.Activity;
import android.os.Bundle;
import android.net.Uri;
import android.content.Intent;
import android.webkit.*;
import android.view.*;
import java.io.IOException;
import java.util.ArrayList;

public final class Main extends Activity {
    private ValueCallback<Uri[]> pending;
    private WebView web;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xff0c0d10);
        web.setKeepScreenOn(true);
        web.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            public WindowInsets onApplyWindowInsets(View v, WindowInsets i) {
            v.setPadding(i.getSystemWindowInsetLeft(), i.getSystemWindowInsetTop(),
                i.getSystemWindowInsetRight(), i.getSystemWindowInsetBottom());
            return i; }
        });
        setContentView(web);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                Uri uri = req.getUrl();
                if (!"https".equals(uri.getScheme())) return true;
                if (!req.isForMainFrame()) return false;
                String host = uri.getHost();
                if (host != null && (host.equals("soundcloud.com") || host.endsWith(".soundcloud.com"))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
                    catch (android.content.ActivityNotFoundException ignored) {}
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                if ("https".equals(u.getScheme()) && !"pulse.invalid".equals(u.getHost())
                        && !req.isForMainFrame()) return null;
                String name = u.getLastPathSegment();
                if ("pulse.invalid".equals(u.getHost()) && name != null && name.matches("[a-z0-9.-]+")) {
                    String type = name.endsWith(".js") ? "application/javascript" :
                        name.endsWith(".css") ? "text/css" :
                        name.endsWith(".woff2") ? "font/woff2" : "text/html";
                    try { return new WebResourceResponse(type, null, getAssets().open(name)); }
                    catch (IOException ignored) {}
                }
                return new WebResourceResponse("text/plain", "UTF-8", null);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (pending != null) pending.onReceiveValue(null);
                pending = cb;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                boolean video = false;
                for(String type : params.getAcceptTypes()) if(type.startsWith("video/")) video = true;
                i.setType(video ? "video/*" : "audio/*");
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                startActivityForResult(i, 1);
                return true;
            }
        });
        web.loadUrl("https://pulse.invalid/index.html");
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != 1 || pending == null) return;
        ArrayList<Uri> files = new ArrayList<>();
        if (result == RESULT_OK && data != null) {
            if (data.getClipData() != null) {
                for (int i=0; i<data.getClipData().getItemCount(); i++)
                    files.add(data.getClipData().getItemAt(i).getUri());
            } else if (data.getData() != null) files.add(data.getData());
        }
        pending.onReceiveValue(files.isEmpty() ? null : files.toArray(new Uri[0]));
        pending = null;
    }
}
