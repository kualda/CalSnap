package app.calsnap.test;

import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.widget.Button;
import app.calsnap.auth.AccountActivity;
import java.net.*;
import java.util.concurrent.*;

/** Isolated emulator-only instrumentation. Never package this class in CalSnap. */
public final class ServiceCheck extends Instrumentation {
    private final BlockingQueue<Uri> opened = new ArrayBlockingQueue<>(1);
    private Activity screen;

    @Override public void onCreate(Bundle args) { super.onCreate(args); start(); }

    private boolean running() {
        ActivityManager m = getTargetContext().getSystemService(ActivityManager.class);
        for (ActivityManager.RunningServiceInfo s : m.getRunningServices(50))
            if (s.service.getClassName().equals("app.calsnap.auth.LoginService")) return true;
        return false;
    }

    private boolean press(View v, String text) {
        if (v instanceof Button && text.contentEquals(((Button)v).getText())) return v.performClick();
        if (v instanceof ViewGroup) {
            ViewGroup group = (ViewGroup)v;
            for (int i=0;i<group.getChildCount();i++)
                if (press(group.getChildAt(i),text)) return true;
        }
        return false;
    }

    private void press(String text) {
        boolean[] hit = {false};
        for (int n=0;n<100;n++) {
            runOnMainSync(() -> hit[0]=press(screen.getWindow().getDecorView(),text));
            if (hit[0]) return;
            SystemClock.sleep(100);
        }
        throw new AssertionError("button unavailable");
    }

    private void attempt(boolean cancel) throws Exception {
        press("Continue with ChatGPT");
        Uri intent = opened.poll(15,TimeUnit.SECONDS);
        if (intent == null || !running()) throw new AssertionError("service missing");
        Uri back = Uri.parse(intent.getQueryParameter("redirect_uri"));
        if (!"127.0.0.1".equals(back.getHost())) throw new AssertionError("host");
        if (cancel) press("Отменить");
        else {
            Uri denial = back.buildUpon().appendQueryParameter("state",intent.getQueryParameter("state"))
                .appendQueryParameter("error","access_denied").build();
            HttpURLConnection c = (HttpURLConnection)new URL(denial.toString()).openConnection(Proxy.NO_PROXY);
            c.setConnectTimeout(5000);
            c.setReadTimeout(5000);
            try { if (c.getResponseCode()!=400) throw new AssertionError("unexpected reply"); }
            finally { c.disconnect(); }
        }
        for (int n=0;n<100 && running();n++) SystemClock.sleep(100);
        if (running()) throw new AssertionError("service still active");
        try (Socket retry = new Socket()) {
            retry.connect(new InetSocketAddress(back.getHost(),back.getPort()),1000);
            throw new AssertionError("listener still active");
        } catch (ConnectException expected) {}
    }

    @Override public void onStart() {
        Bundle report = new Bundle();
        try {
            addMonitor(new ActivityMonitor() {
                @Override public ActivityResult onStartActivity(Intent i) {
                    if (Intent.ACTION_VIEW.equals(i.getAction())) {
                        opened.offer(i.getData());
                        return new ActivityResult(Activity.RESULT_CANCELED,null);
                    }
                    return null;
                }
            });
            screen = startActivitySync(new Intent(getTargetContext(),AccountActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            attempt(false);
            attempt(true);
            SystemClock.sleep(2500);
            for (Thread t : Thread.getAllStackTraces().keySet())
                if (t.isAlive() && t.getName().equals("CalSnap-Auth")) throw new AssertionError("worker active");
            report.putString("result","CLEANUP_OK");
            finish(Activity.RESULT_OK,report);
        } catch (Throwable problem) {
            report.putString("result",problem instanceof AssertionError ?
                problem.getMessage() : problem.getClass().getName());
            finish(Activity.RESULT_CANCELED,report);
        }
    }
}
