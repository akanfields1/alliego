package com.alliego.systemfailure;

import android.app.Activity;
import android.content.res.AssetFileDescriptor;
import android.graphics.Color;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Display;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebSettings;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Offline web game in a dedicated, secure local origin; no network permission. */
public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/game/index.html";
    private FrameLayout root;
    private WebView web;
    private boolean foreground;

    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        // Avoid forcing a 90/120 Hz display to keep a 60 fps canvas active.
        // Only request a mode at the identical physical resolution.
        Display display = getWindowManager().getDefaultDisplay();
        Display.Mode current = display.getMode();
        if (current.getRefreshRate() > 61f) {
            for (Display.Mode option : display.getSupportedModes()) {
                if (option.getPhysicalWidth() == current.getPhysicalWidth()
                        && option.getPhysicalHeight() == current.getPhysicalHeight()
                        && Math.abs(option.getRefreshRate() - 60f) < 1f) {
                    WindowManager.LayoutParams attrs = getWindow().getAttributes();
                    attrs.preferredDisplayModeId = option.getModeId();
                    getWindow().setAttributes(attrs);
                    break;
                }
            }
        }
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams attrs = getWindow().getAttributes();
            attrs.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(attrs);
        }
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(8, 11, 22));
        // Keep all controls and game pixels inside the physical display safe area.
        // Transient system bars overlay rather than cause a distracting resize.
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            int l = 0, t = 0, r = 0, b = 0;
            if (Build.VERSION.SDK_INT >= 28 && insets.getDisplayCutout() != null) {
                android.view.DisplayCutout cutout = insets.getDisplayCutout();
                l = cutout.getSafeInsetLeft(); t = cutout.getSafeInsetTop();
                r = cutout.getSafeInsetRight(); b = cutout.getSafeInsetBottom();
            }
            if (view.getPaddingLeft()!=l || view.getPaddingTop()!=t ||
                    view.getPaddingRight()!=r || view.getPaddingBottom()!=b) view.setPadding(l,t,r,b);
            return insets;
        });

        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(8, 11, 22));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setHorizontalScrollBarEnabled(false);
        web.setVerticalScrollBarEnabled(false);
        web.setKeepScreenOn(true);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setSupportZoom(false);
        settings.setSupportMultipleWindows(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(false);
        settings.setTextZoom(100);
        settings.setUserAgentString(settings.getUserAgentString() + " SystemFailureAndroid/1.0.2");

        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                if (START.equals(url) && foreground) resumeGameAudio();
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return !local(req.getUrl());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return serve(req);
            }
        });
        root.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);
        root.requestApplyInsets();
        immersive();
        web.loadUrl(START);
    }

    private static boolean local(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) &&
                (uri.getPort() == -1 || uri.getPort() == 443) && uri.getPath() != null &&
                uri.getPath().startsWith("/game/");
    }

    /** Serves only packaged static content, including seekable music ranges. */
    private WebResourceResponse serve(WebResourceRequest req) {
        Uri uri = req.getUrl();
        if (!local(uri) || !"GET".equalsIgnoreCase(req.getMethod()))
            return response(403, "Forbidden");
        String path = uri.getPath().substring(1);
        if (path.contains("..") || path.contains("\\") || path.contains("\0"))
            return response(403, "Forbidden");
        String type = mime(path);
        boolean text = type.startsWith("text/") || type.endsWith("javascript") || type.endsWith("json");
        String encoding = text ? "UTF-8" : null;
        Map<String,String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-cache");
        headers.put("X-Content-Type-Options", "nosniff");
        if (type.startsWith("audio/")) {
            headers.put("Accept-Ranges", "bytes");
            // Asset entries are uncompressed in Gradle, so music gets reliable
            // length and seek support even when HTMLMediaElement falls back.
            try (AssetFileDescriptor fd = getAssets().openFd(path)) {
                long size = fd.getLength();
                String range = null;
                for (Map.Entry<String,String> h : req.getRequestHeaders().entrySet())
                    if ("Range".equalsIgnoreCase(h.getKey())) range = h.getValue();
                if (range != null && range.startsWith("bytes=") && !range.contains(",")) {
                    String[] span = range.substring(6).split("-", -1);
                    if (span.length != 2) return invalidRange(size);
                    long start, end;
                    if (span[0].isEmpty()) {
                        long count = Long.parseLong(span[1]);
                        if (count <= 0) return invalidRange(size);
                        start = Math.max(0,size-count); end=size-1;
                    } else {
                        start=Long.parseLong(span[0]);
                        end=span[1].isEmpty()?size-1:Math.min(size-1,Long.parseLong(span[1]));
                    }
                    if(start<0 || start>=size || end<start) return invalidRange(size);
                    InputStream stream = getAssets().open(path);
                    try {
                        long left=start;
                        while(left>0) {
                            long skipped=stream.skip(left);
                            if(skipped<=0) {
                                if(stream.read()<0) throw new IOException("Invalid range");
                                skipped=1;
                            }
                            left-=skipped;
                        }
                    } catch(IOException e) { stream.close(); throw e; }
                    long length=end-start+1;
                    headers.put("Content-Range", "bytes "+start+"-"+end+"/"+size);
                    headers.put("Content-Length", Long.toString(length));
                    return new WebResourceResponse(type, null, 206, "Partial Content",headers,new LimitedStream(stream,length));
                }
                headers.put("Content-Length",Long.toString(size));
            } catch (NumberFormatException e) { return response(416,"Range Not Satisfiable"); }
              catch (IOException e) { /* A compressed asset can still use a full stream. */ }
        }
        try {
            return new WebResourceResponse(type,encoding,200,"OK",headers,getAssets().open(path));
        } catch(IOException e) { return response(404,"Not Found"); }
    }

    private static WebResourceResponse invalidRange(long size) {
        Map<String,String> headers=new HashMap<>();
        headers.put("Content-Range","bytes */"+size);
        return new WebResourceResponse("text/plain","UTF-8",416,"Range Not Satisfiable",headers,new ByteArrayInputStream(new byte[0]));
    }

    private static WebResourceResponse response(int code,String reason) {
        return new WebResourceResponse("text/plain","UTF-8",code,reason,new HashMap<>(),
                new ByteArrayInputStream(reason.getBytes(StandardCharsets.UTF_8)));
    }

    private static String mime(String path) {
        path=path.toLowerCase(Locale.ROOT);
        if(path.endsWith(".html"))return "text/html";
        if(path.endsWith(".css"))return "text/css";
        if(path.endsWith(".js"))return "application/javascript";
        if(path.endsWith(".json"))return "application/json";
        if(path.endsWith(".webp"))return "image/webp";
        if(path.endsWith(".png"))return "image/png";
        if(path.endsWith(".jpg")||path.endsWith(".jpeg"))return "image/jpeg";
        if(path.endsWith(".mp3"))return "audio/mpeg";
        if(path.endsWith(".m4a"))return "audio/mp4";
        if(path.endsWith(".wav"))return "audio/wav";
        return "application/octet-stream";
    }

    private static final class LimitedStream extends FilterInputStream {
        private long remaining;
        LimitedStream(InputStream in,long remaining) { super(in);this.remaining=remaining; }
        @Override public int read() throws IOException {
            if(remaining<=0)return -1;
            int v=super.read();if(v>=0)remaining--;return v;
        }
        @Override public int read(byte[] buffer,int offset,int len)throws IOException {
            if(len==0)return 0;
            if(remaining<=0)return -1;
            int count=super.read(buffer,offset,(int)Math.min(len,remaining));
            if(count>0)remaining-=count;
            return count;
        }
        @Override public long skip(long n)throws IOException {
            long skipped=super.skip(Math.min(n,remaining));remaining-=skipped;return skipped;
        }
        @Override public int available() throws IOException {return (int)Math.min(super.available(),remaining);}
    }

    private void immersive() {
        if(Build.VERSION.SDK_INT>=30) {
            WindowInsetsController controller=getWindow().getInsetsController();
            if(controller!=null) {
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY|View.SYSTEM_UI_FLAG_FULLSCREEN|
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_LAYOUT_STABLE|
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN|View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);if(focus)immersive();
    }
    private void resumeGameAudio() {
        if(web!=null)web.evaluateJavascript("window.gameAppPaused=false;try{if(typeof gameMusicUnlock==='function')gameMusicUnlock()}catch(e){}",null);
    }
    @Override protected void onPause() {
        foreground=false;
        if(web!=null) {
            web.evaluateJavascript("window.gameAppPaused=true;try{if(state==='play')pause();if(musicCurrent?.media)musicCurrent.media.pause();if(audio?.state==='running')audio.suspend()}catch(e){}",null);
            web.onPause();
        }
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        foreground=true;
        if(web!=null) {
            web.onResume();
            resumeGameAudio();
        }
        immersive();
    }
    @Override public void onBackPressed() {
        if(web==null){super.onBackPressed();return;}
        web.evaluateJavascript("(()=>{try{if(state==='play'){pause();return true}if(state==='paused'){resume();return true}if(state==='title'&&menuKind){campaignCloseMenus();return true}if(state==='story'||state==='talk'||state==='results')return true}catch(e){}return false})()", consumed -> {
            if(!"true".equals(consumed))finish();
        });
    }
    @Override protected void onDestroy() {
        if(web!=null){root.removeView(web);web.destroy();web=null;}
        super.onDestroy();
    }
}
