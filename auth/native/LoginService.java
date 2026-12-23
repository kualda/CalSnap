package app.calsnap.auth;

import android.app.*;
import android.content.Intent;
import android.os.*;

/** Keep the app process active only during an explicit browser sign-in. */
public final class LoginService extends Service {
    private static final String CHANNEL = "calsnap.signin";
    private final Handler main = new Handler(Looper.getMainLooper());
    private int latest;
    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        latest = startId;
        ResultReceiver ready = intent == null ? null : intent.getParcelableExtra("ready");
        try {
            NotificationManager manager = getSystemService(NotificationManager.class);
            manager.createNotificationChannel(new NotificationChannel(CHANNEL,"Вход в ChatGPT",
                NotificationManager.IMPORTANCE_LOW));
            Notification notice = new Notification.Builder(this,CHANNEL)
                .setSmallIcon(android.R.drawable.ic_lock_idle_lock)
                .setContentTitle("CalSnap · Вход в ChatGPT")
                .setContentText("Ожидаем завершения входа в браузере")
                .setOngoing(true).setOnlyAlertOnce(true).build();
            startForeground(61,notice);
            main.removeCallbacksAndMessages(null);
            main.postDelayed(() -> finish(startId),165000);
            if (ready != null) ready.send(startId,null);
            else finish(startId);
        } catch (RuntimeException unavailable) {
            finish(startId);
            if (ready != null) ready.send(0,null);
        }
        return START_NOT_STICKY;
    }

    private void finish(int id) {
        if (latest != id) return;
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf(id);
    }
    @Override public void onTimeout(int id) { finish(id); }
    @Override public void onTimeout(int id,int type) { finish(id); }
    @Override public void onDestroy() {
        main.removeCallbacksAndMessages(null);
        super.onDestroy();
    }
}
