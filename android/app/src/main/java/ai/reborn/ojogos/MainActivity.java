package ai.reborn.ojogos;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * O Jogos Reborn — app Android.
 *
 * O site completo vai embutido em assets/www e é servido em http://www.ojogos.com.br
 * por shouldInterceptRequest, para que os caminhos relativos e o fetch() do catálogo
 * funcionem como no navegador. Os jogos continuam vindo do embed oficial do provedor,
 * que carrega direto da internet dentro do WebView.
 *
 * Os jogos abrem em uma segunda WebView em tela cheia, com controles virtuais nativos:
 * como o jogo roda em um iframe de outra origem, só é possível mandar teclas por
 * KeyEvent do sistema (o mesmo caminho de um teclado USB).
 */
public class MainActivity extends Activity {

    public static final String VERSION = "1.1.1";

    private static final String APP_HOST = "http://www.ojogos.com.br";
    private static final Map<String, String> MIME = new HashMap<>();

    static {
        MIME.put("html", "text/html");
        MIME.put("js", "text/javascript");
        MIME.put("css", "text/css");
        MIME.put("json", "application/json");
        MIME.put("webmanifest", "application/manifest+json");
        MIME.put("png", "image/png");
        MIME.put("jpg", "image/jpeg");
        MIME.put("jpeg", "image/jpeg");
        MIME.put("gif", "image/gif");
        MIME.put("svg", "image/svg+xml");
        MIME.put("ico", "image/x-icon");
        MIME.put("woff2", "font/woff2");
        MIME.put("xml", "application/xml");
        MIME.put("txt", "text/plain");
    }

    private FrameLayout root;
    private WebView web;          // o site
    private FrameLayout gameLayer; // o jogo por cima
    private WebView game;
    private GamepadView pad;
    private String gameSlug = "";
    private String gameTitle = "";

    private View customView;
    private WebChromeClient.CustomViewCallback customCallback;

    /* ------------------------------------------------------------- ciclo */

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN, WindowManager.LayoutParams.FLAG_FULLSCREEN);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            getWindow().getAttributes().layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }

        root = new FrameLayout(this);

        web = new WebView(this);
        configure(web, false);
        web.setBackgroundColor(Color.parseColor("#ffffff"));
        web.addJavascriptInterface(new Bridge(), "OJNative");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String method = request.getMethod();
                if ("GET".equals(method) || "HEAD".equals(method)) {
                    WebResourceResponse response = serve(request.getUrl().toString());
                    if (response != null) return response;
                }
                return null;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                String host = u.getHost() == null ? "" : u.getHost();
                String scheme = u.getScheme() == null ? "" : u.getScheme();
                if (!"http".equals(scheme) && !"https".equals(scheme)) return true;
                if (host.equals("www.ojogos.com.br")) return false;
                openExternal(u);
                return true;
            }
        });
        web.setWebChromeClient(new ChromeClient());
        root.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        gameLayer = new FrameLayout(this);
        gameLayer.setBackgroundColor(Color.BLACK);
        gameLayer.setVisibility(View.GONE);
        root.addView(gameLayer, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        pad = new GamepadView(this, (action, keyCode) -> sendKey(action, keyCode));
        pad.setOnExit(this::stopGame);
        pad.setOnReload(this::restartGame);
        pad.setOnBrowser(this::openGameInBrowser);

        setContentView(root);

        String startUrl = getIntent() == null ? null : getIntent().getStringExtra("url");
        if (getIntent() != null && getIntent().getBooleanExtra("selftest", false)) {
            startSelfTest();
        } else {
            web.loadUrl(APP_HOST + (startUrl == null ? "/index.html" : startUrl));
        }
    }

    private void configure(WebView view, boolean isGame) {
        WebSettings s = view.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportMultipleWindows(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            s.setSafeBrowsingEnabled(true);
        }
        s.setUserAgentString(s.getUserAgentString() + " OJogosReborn/" + VERSION);
        view.setBackgroundColor(Color.BLACK);
        view.setFocusable(true);
        view.setFocusableInTouchMode(true);
        view.setVerticalScrollBarEnabled(!isGame);
        view.setHorizontalScrollBarEnabled(!isGame);
        view.setOverScrollMode(View.OVER_SCROLL_NEVER);
        view.setLayerType(View.LAYER_TYPE_HARDWARE, null);
    }

    /* --------------------------------------------------------------- jogo */

    /** Cria (ou reaproveita) a WebView do jogo e mostra os controles. */
    private void startGame(String url, String slug, String name, String preset) {
        if (game == null) {
            game = new WebView(this);
            configure(game, true);
            game.setWebViewClient(new WebViewClient() {
                @Override
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    String scheme = request.getUrl().getScheme() == null ? "" : request.getUrl().getScheme();
                    return !("http".equals(scheme) || "https".equals(scheme));
                }

                @Override
                public void onPageFinished(WebView view, String url) {
                    // Dá foco ao jogo assim que ele carrega: as teclas seguem o foco.
                    view.evaluateJavascript(
                            "(function(){try{window.focus();var f=document.getElementById('game')" +
                            "||document.querySelector('iframe');if(f){f.focus();if(f.contentWindow)f.contentWindow.focus();}" +
                            "}catch(e){}})()", null);
                }
            });
            game.setWebChromeClient(new ChromeClient());
            gameLayer.addView(game, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        }

        gameSlug = slug == null ? "" : slug;
        gameTitle = name == null ? "" : name;

        int suggested = GamepadView.PRESET_ARROWS;
        String p = preset == null ? "" : preset.toLowerCase();
        if ("wasd".equals(p)) suggested = GamepadView.PRESET_WASD;
        else if ("dpad".equals(p)) suggested = GamepadView.PRESET_DPAD;

        if (gameLayer.indexOfChild(pad) < 0) {
            gameLayer.addView(pad, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        }
        pad.bindGame(gameSlug, suggested);
        if ("none".equals(p) || "mouse".equals(p)) pad.hideControls();
        gameLayer.bringChildToFront(pad);
        gameLayer.setVisibility(View.VISIBLE);

        String current = game.getUrl();
        boolean blank = current == null || current.startsWith("about:");
        if (url != null && (blank || !current.equals(url))) {
            game.loadUrl(url);
        } else {
            game.reload();
        }
        game.requestFocus();
    }

    private void stopGame() {
        if (gameLayer.getVisibility() != View.VISIBLE) return;
        if (customView != null) hideCustomView();
        gameLayer.setVisibility(View.GONE);
        pad.closeSettings();
        if (game != null) {
            game.stopLoading();
            game.loadUrl("about:blank");
        }
        web.onResume();
        web.requestFocus();
        web.evaluateJavascript(
                "document.dispatchEvent(new CustomEvent('oj:game-exit'))", null);
    }

    private void openGameInBrowser() {
        if (game != null && game.getUrl() != null) openExternal(Uri.parse(game.getUrl()));
    }

    private void restartGame() {
        if (game != null && gameLayer.getVisibility() == View.VISIBLE) game.reload();
    }

    /** Entrega uma tecla ao jogo pelo caminho nativo do WebView (keydown/keyup reais). */
    private void sendKey(int action, int keyCode) {
        if (game == null || gameLayer.getVisibility() != View.VISIBLE) return;
        game.requestFocus();
        long now = SystemClock.uptimeMillis();
        KeyEvent event = new KeyEvent(now, now, action, keyCode, 0);
        game.dispatchKeyEvent(event);
    }

    /* ------------------------------------------------------- autoteste de QA */

    /** Abre uma página local que mostra as teclas recebidas (verificação dos controles). */
    private void startSelfTest() {
        if (game == null) {
            game = new WebView(this);
            configure(game, true);
        }
        startGame(APP_HOST + "/player/selftest.html", "selftest", "Autoteste", "arrows");
    }

    /* ------------------------------------------------------------ navegação */

    @Override
    public void onBackPressed() {
        if (customView != null) {
            hideCustomView();
            return;
        }
        if (gameLayer.getVisibility() == View.VISIBLE) {
            if (pad.closeSettings()) return;
            stopGame();
            return;
        }
        if (web.canGoBack()) {
            web.goBack();
            return;
        }
        super.onBackPressed();
    }

    private void openExternal(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (Throwable t) {
            Toast.makeText(this, "Não foi possível abrir o link", Toast.LENGTH_SHORT).show();
        }
    }

    /* -------------------------------------------------------------- assets */

    /** Entrega os arquivos do site que vão dentro do APK (assets/www). */
    private WebResourceResponse serve(String rawUrl) {
        if (rawUrl == null || !rawUrl.startsWith(APP_HOST)) return null;
        String path = rawUrl.substring(APP_HOST.length());
        int q = path.indexOf('?');
        if (q >= 0) path = path.substring(0, q);
        int h = path.indexOf('#');
        if (h >= 0) path = path.substring(0, h);
        if (path.startsWith("/")) path = path.substring(1);
        if (path.isEmpty()) path = "index.html";
        if (path.endsWith("/")) path += "index.html";

        try {
            InputStream asset = getAssets().open("www/" + path);
            return new WebResourceResponse(mimeOf(path), "utf-8", asset);
        } catch (IOException notFound) {
            return null;
        }
    }

    private String mimeOf(String path) {
        int dot = path.lastIndexOf('.');
        String ext = dot >= 0 ? path.substring(dot + 1).toLowerCase() : "html";
        String mime = MIME.get(ext);
        return mime != null ? mime : "application/octet-stream";
    }

    /* --------------------------------------------------------- tela cheia */

    private class ChromeClient extends WebChromeClient {
        @Override
        public void onShowCustomView(View view, CustomViewCallback callback) {
            if (customView != null) {
                callback.onCustomViewHidden();
                return;
            }
            customView = view;
            customCallback = callback;
            root.addView(view, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            pad.setVisibility(View.GONE);
        }

        @Override
        public void onHideCustomView() {
            hideCustomView();
        }
    }

    private void hideCustomView() {
        if (customView == null) return;
        root.removeView(customView);
        customView = null;
        if (customCallback != null) {
            customCallback.onCustomViewHidden();
            customCallback = null;
        }
        pad.setVisibility(View.VISIBLE);
    }

    /* ------------------------------------------------- canal site -> app */

    public class Bridge {
        @JavascriptInterface
        public boolean isApp() {
            return true;
        }

        @JavascriptInterface
        public String version() {
            return VERSION;
        }

        @JavascriptInterface
        public void play(final String url, final String slug, final String name, final String preset) {
            runOnUiThread(() -> startGame(url, slug, name, preset));
        }

        @JavascriptInterface
        public void exit() {
            runOnUiThread(MainActivity.this::stopGame);
        }

        @JavascriptInterface
        public void restart() {
            runOnUiThread(MainActivity.this::restartGame);
        }

        @JavascriptInterface
        public void pad() {
            runOnUiThread(() -> {
                if (pad.isControlsHidden()) pad.applyPreset(GamepadView.PRESET_ARROWS, true);
                pad.toggleSettings();
            });
        }

        @JavascriptInterface
        public void open(final String url) {
            runOnUiThread(() -> {
                if (url != null) openExternal(Uri.parse(url));
            });
        }

        @JavascriptInterface
        public String game() {
            return gameTitle;
        }
    }

    /* -------------------------------------------------------------- ciclo */

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) web.onPause();
        if (game != null) game.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        if (game != null) game.onResume();
    }

    @Override
    protected void onDestroy() {
        if (game != null) {
            gameLayer.removeAllViews();
            game.destroy();
            game = null;
        }
        if (web != null) {
            root.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
