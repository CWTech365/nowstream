package app.nowstream;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.URL;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/** Shows the NowStream server running on a computer in the same home. */
public class MainActivity extends Activity {
    private static final int PORT = 1560;

    private SharedPreferences settings;
    private FrameLayout root;
    private WebView web;
    private View fullscreen;
    private WebChromeClient.CustomViewCallback fullscreenDone;
    private long lastBack;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        settings = getPreferences(MODE_PRIVATE);
        root = new FrameLayout(this);
        setContentView(root);

        String server = settings.getString("server", null);

        if (server == null) {
            showSetup("");
        } else {
            showPlayer(server);
        }
    }

    private void showSetup(String message) {
        closePlayer();
        int gap = dp(16);

        TextView title = new TextView(this);
        title.setText("Connect to NowStream");
        title.setTextSize(26);

        TextView help = new TextView(this);
        help.setText("Start NowStream on your computer and turn on \u201cShare on home network\u201d. Then find it here.");
        help.setTextSize(16);
        help.setPadding(0, gap / 2, 0, gap);

        final TextView status = new TextView(this);
        status.setText(message);
        status.setTextSize(16);

        final Button find = new Button(this);
        find.setText("Find my computer");

        final EditText address = new EditText(this);
        address.setHint("Or type its address, like 192.168.1.20");
        address.setSingleLine(true);
        address.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        address.setImeOptions(EditorInfo.IME_ACTION_GO);

        final Button connect = new Button(this);
        connect.setText("Connect");

        find.setOnClickListener(view -> {
            find.setEnabled(false);
            status.setText("Looking on your network\u2026");

            new Thread(() -> {
                final String found = findServer();

                runOnUiThread(() -> {
                    find.setEnabled(true);

                    if (found == null) {
                        status.setText("No computer running NowStream was found. Check that both devices are on the same Wi-Fi.");
                    } else {
                        remember(found);
                    }
                });
            }).start();
        });

        connect.setOnClickListener(view -> {
            String typed = address.getText().toString().trim().replaceFirst("^https?://", "").replaceFirst("/.*$", "");

            if (typed.isEmpty()) {
                status.setText("Type the address first.");
            } else {
                remember("http://" + (typed.contains(":") ? typed : typed + ":" + PORT));
            }
        });
        address.setOnEditorActionListener((view, action, event) -> connect.performClick());

        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(gap * 2, gap, gap * 2, gap);

        for (View view : new View[] {title, help, find, address, connect, status}) {
            form.addView(view);
        }

        FrameLayout.LayoutParams place = new FrameLayout.LayoutParams(
            Math.min(dp(480), getResources().getDisplayMetrics().widthPixels), ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER);
        root.removeAllViews();
        root.addView(form, place);
        find.requestFocus();
    }

    private void remember(String server) {
        settings.edit().putString("server", server).apply();
        showPlayer(server);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void showPlayer(final String server) {
        // Close the keyboard left open by typing an address.
        getSystemService(InputMethodManager.class).hideSoftInputFromWindow(root.getWindowToken(), 0);
        root.removeAllViews();
        web = new WebView(this);
        web.setBackgroundColor(0xFF041A3A);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // This window is only for the home server.
                return !Uri.parse(server).getAuthority().equals(request.getUrl().getAuthority());
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    root.post(() -> showSetup("NowStream did not answer at " + server + "."));
                }
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public Bitmap getDefaultVideoPoster() {
                // Otherwise Android draws a large grey play button before the first channel.
                return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888);
            }

            @Override
            public void onShowCustomView(View view, CustomViewCallback done) {
                fullscreen = view;
                fullscreenDone = done;
                view.setBackgroundColor(0xFF000000);
                root.addView(view);
                root.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
            }

            @Override
            public void onHideCustomView() {
                root.removeView(fullscreen);
                root.setSystemUiVisibility(0);
                fullscreen = null;
            }
        });

        root.addView(web);
        web.requestFocus();
        web.loadUrl(server + "/");
    }

    private void closePlayer() {
        if (web != null) {
            root.removeView(web);
            web.destroy();
            web = null;
        }
    }

    /** Asks every address on this network whether it is NowStream. */
    private String findServer() {
        String own = ownAddress();

        if (own == null) {
            return null;
        }

        final String network = own.substring(0, own.lastIndexOf('.') + 1);
        final AtomicReference<String> found = new AtomicReference<>();
        ExecutorService pool = Executors.newFixedThreadPool(48);

        for (int host = 1; host < 255; host++) {
            final String server = "http://" + network + host + ":" + PORT;

            pool.execute(() -> {
                if (found.get() == null && isNowStream(server)) {
                    found.compareAndSet(null, server);
                }
            });
        }

        pool.shutdown();

        try {
            pool.awaitTermination(15, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }

        return found.get();
    }

    private static boolean isNowStream(String server) {
        HttpURLConnection connection = null;

        try {
            connection = (HttpURLConnection) new URL(server + "/manifest.webmanifest").openConnection();
            connection.setConnectTimeout(800);
            connection.setReadTimeout(2000);

            try (InputStream in = connection.getInputStream()) {
                byte[] start = new byte[200];
                int length = in.read(start);

                return length > 0 && new String(start, 0, length, "UTF-8").contains("\"NowStream\"");
            }
        } catch (IOException e) {
            return false;
        } finally {
            if (connection != null) {
                connection.disconnect();
            }
        }
    }

    private static String ownAddress() {
        try {
            for (NetworkInterface adapter : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                for (InetAddress address : Collections.list(adapter.getInetAddresses())) {
                    if (address instanceof Inet4Address && address.isSiteLocalAddress()) {
                        return address.getHostAddress();
                    }
                }
            }
        } catch (IOException e) {
            // No network; the caller says so.
        }

        return null;
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event.getKeyCode() != KeyEvent.KEYCODE_BACK || web == null) {
            return super.dispatchKeyEvent(event);
        }

        if (event.getAction() == KeyEvent.ACTION_UP) {
            long now = System.currentTimeMillis();

            if (fullscreen != null) {
                fullscreenDone.onCustomViewHidden();
            } else if (now - lastBack < 1500) {
                finish();
            } else {
                // Back opens and closes the guide; pressing it twice leaves.
                web.evaluateJavascript("window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}))", null);
            }

            lastBack = now;
        }

        return true;
    }

    @Override
    protected void onPause() {
        super.onPause();

        if (web != null) {
            web.onPause();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();

        if (web != null) {
            web.onResume();
        }
    }

    @Override
    protected void onDestroy() {
        closePlayer();
        super.onDestroy();
    }

    private int dp(int size) {
        return Math.round(size * getResources().getDisplayMetrics().density);
    }
}
