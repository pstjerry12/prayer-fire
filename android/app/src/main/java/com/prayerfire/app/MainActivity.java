package com.prayerfire.app;

import android.content.res.Configuration;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.ViewGroup;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import com.prayerfire.app.alarmengine.AlarmEnginePlugin;
import com.prayerfire.app.speech.SpeechEnginePlugin;

public class MainActivity extends BridgeActivity {
    // Times the page engine was lost recently, so a page that keeps crashing cannot restart the screen forever.
    private static long firstLossAt = 0L;
    private static int recentLosses = 0;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AlarmEnginePlugin.class);
        registerPlugin(SpeechEnginePlugin.class);
        super.onCreate(savedInstanceState);
        // The web view starts out white. Paint it the start-up colour (beige by day, midnight navy at night) so the
        // moment between the system splash and the app's boot animation is the same plain colour, not a white flash.
        try {
            boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
            getBridge().getWebView().setBackgroundColor(night ? 0xFF0E1628 : 0xFFF0E9DA);
        } catch (Exception ignored) {
            // the web view is not ready yet: the theme's window background (same colour) still shows
        }

        // Android sometimes stops the web page's engine (the "renderer") to free memory, usually while the app is in
        // the background on phones with little memory, and the engine can also crash on its own. If the app does not
        // handle that, Android closes the WHOLE app ("Prayer Fire keeps stopping"). Instead, throw away the dead page
        // and rebuild this screen, which loads the app again.
        try {
            getBridge().addWebViewListener(new WebViewListener() {
                @Override
                public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                    return recoverFromLostPage(view);
                }
            });
        } catch (Exception ignored) {
            // no bridge: nothing to watch
        }
    }

    private boolean recoverFromLostPage(WebView view) {
        long now = SystemClock.elapsedRealtime();
        if (now - firstLossAt > 60_000L) {
            firstLossAt = now;
            recentLosses = 0;
        }
        recentLosses++;
        try {
            ViewGroup parent = (ViewGroup) view.getParent();
            if (parent != null) parent.removeView(view);
        } catch (Exception ignored) {
            // already detached
        }
        if (recentLosses > 3) {
            // Lost again and again within a minute: close quietly rather than loop. The next open starts fresh.
            finish();
        } else {
            recreate();
        }
        return true; // handled: Android must not close the app
    }
}
