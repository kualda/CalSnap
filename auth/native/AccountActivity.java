package app.calsnap.auth;

import android.app.*;
import android.content.*;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.ResultReceiver;
import android.view.*;
import android.widget.*;
import java.util.concurrent.*;

import org.json.JSONObject;

public final class AccountActivity extends Activity {
    static final ExecutorService IO = AuthWorker.create();
    private Vault vault;
    private LinearLayout panel;
    private volatile SignInAttempt pending;
    private volatile int generation;
    public static void open(Activity source, String title, android.webkit.WebView view) {
        if (title!=null && title.startsWith("CalSnap.Meal.")) MealBridge.receive(source,view,title);
        if (title!=null && title.matches("CalSnap[.]Label[.][0-9]{1,16}"))
            LabelActivity.open(source,view,title.substring(14));
        if ("CalSnap.Account".equals(title))
            source.startActivity(new Intent(source,AccountActivity.class));
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        requestWindowFeature(Window.FEATURE_NO_TITLE);

        getWindow().setStatusBarColor(0xff21202f);
        vault = new Vault(this);
        ScrollView root = new ScrollView(this);
        root.setBackgroundColor(0xff21202f);
        panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setPadding(dp(20),dp(24),dp(20),dp(32));
        root.addView(panel);
        setContentView(root);
        load("");
    }

    private int dp(int value) { return Math.round(value*getResources().getDisplayMetrics().density); }
    private void label(String value,int size,int color) {
        TextView text = new TextView(this);
        text.setText(value);
        text.setTextColor(color);
        text.setTextSize(size);
        text.setPadding(0,dp(8),0,dp(12));
        panel.addView(text);
    }
    private void button(String value,int color,Runnable click) {
        Button b = new Button(this);
        b.setText(value);
        b.setAllCaps(false);
        b.setTextSize(16);
        b.setTextColor(0xffffffff);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(color);
        bg.setCornerRadius(dp(16));
        b.setBackground(bg);
        b.setMinHeight(dp(54));
        b.setOnClickListener(v -> click.run());
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1,-2);
        lp.topMargin = dp(12);
        panel.addView(b,lp);
    }
    private void page(String message) {
        panel.removeAllViews();
        label("Подключение ChatGPT",23,0xfffcfaff);
        if (!message.isEmpty()) label(message,16,0xffd0c3ff);
    }
    private void show(int id,Runnable action) {
        runOnUiThread(() -> { if (id == generation && !isFinishing() && !isDestroyed()) action.run(); });
    }

    private void load(String message) {
        int id = ++generation;
        page("Проверяем подключение…");
        IO.execute(() -> {
            try {
                JSONObject saved = vault.read();
                show(id,() -> render(saved,message));
            } catch (Exception e) {
                show(id,() -> {
                    page("Не удалось прочитать подключение. После сброса удалите разрешение в настройках ChatGPT.");
                    button("Сбросить подключение",0xff873f56,() -> disconnect(null));
                    button("В дневник",0xff403c53,this::finish);
                });
            }
        });
    }

    private void render(JSONObject saved,String message) {
        page(message);
        if (saved == null) {
            label("Войдите через браузер и разрешите CalSnap использовать лимит вашего плана ChatGPT.",16,0xffccc8dc);
            button("Continue with ChatGPT",0xff785de8,() -> start(null));
        } else {
            boolean valid = saved.optLong("expires") > System.currentTimeMillis()/1000;
            boolean renewable = saved.has("refresh_token");
            boolean allowed = SignInAttempt.permitsPlan(saved.optString("scope"));
            LinearLayout card = new LinearLayout(this);
            card.setOrientation(LinearLayout.VERTICAL);
            card.setPadding(dp(18),dp(18),dp(18),dp(18));
            GradientDrawable bg = new GradientDrawable();
            bg.setColor(0xff302d42);
            bg.setCornerRadius(dp(20));
            card.setBackground(bg);
            panel.addView(card);
            row(card,valid ? "●  Аккаунт подключён" : renewable ? "●  Подключение сохранено" : "●  Войдите повторно",17,valid ? 0xff7ee3bf : 0xffffc477);
            String mail = saved.optString("email","").trim();
            int split = mail.lastIndexOf('@');
            if (split > 0) {
                String masked = mail.substring(0,mail.offsetByCodePoints(0,1))+"•••"+mail.substring(split);
                TextView email = row(card,masked,19,0xffffffff);
                email.setTextDirection(View.TEXT_DIRECTION_LTR);
                TextView reveal = row(card,"Показать почту",15,0xffc6b7ff);
                reveal.setMinHeight(dp(44));
                reveal.setGravity(Gravity.CENTER_VERTICAL);
                reveal.setOnClickListener(v -> {
                    boolean show = !mail.contentEquals(email.getText());
                    email.setText(show ? mail : masked);
                    reveal.setText(show ? "Скрыть почту" : "Показать почту");
                });
            }
            row(card,"Лимит плана ChatGPT",14,0xffb7b2cc);
            row(card,!valid ? (renewable ? "Проверим при следующем запросе" : "Доступ истёк") : allowed ? "Использование разрешено" : "Разрешение не выдано",16,0xfffcfaff);
            if (saved.has("modelName")) row(card,"Модель · "+saved.optString("modelName"),15,0xffd0c3ff);
            long last = saved.optLong("connected",0);
            if (last > 0) {
                String when = new java.text.SimpleDateFormat("dd.MM.yyyy, HH:mm",java.util.Locale.getDefault())
                    .format(new java.util.Date(last*1000));
                row(card,"Последний вход · "+when,14,0xffb7b2cc);
            }
            button("Войти повторно",valid ? 0xff403c53 : 0xff785de8,() -> start(saved));
            button("Отключить ChatGPT",0xff703950,() -> disconnect(saved));
        }
        label("Через «+» можно оценить блюдо или прочитать этикетку. Отправка в OpenAI только по вашей команде.",15,0xffb7b2cc);
        button("В дневник",0xff403c53,this::finish);
    }

    private TextView row(LinearLayout card,String value,int size,int color) {
        TextView t = new TextView(this);
        t.setText(value);
        t.setTextSize(size);
        t.setTextColor(color);
        t.setPadding(0,dp(5),0,dp(5));
        card.addView(t);
        return t;
    }

    private void waiting(int id, long until) {
        if (generation != id || isFinishing() || isDestroyed()) return;
        page("");
        TextView timer = new TextView(this);
        timer.setTextSize(16);
        timer.setTextColor(0xffd0c3ff);
        panel.addView(timer);
        Runnable countdown = new Runnable() {
            @Override public void run() {
                SignInAttempt current = pending;
                if (id != generation || pendingClosed || current == null || isDestroyed()) return;
                long left = Math.max(0,until-android.os.SystemClock.elapsedRealtime());
                timer.setText("Ждём ответ браузера · " + ((left+999)/1000) + " с");
                if (left > 0) timer.postDelayed(this,1000);
            }
        };
        countdown.run();
        label("Завершите вход в браузере и вернитесь в CalSnap.",16,0xffccc8dc);
        button("Отменить",0xff403c53,() -> { cancel(); load("Попытка отменена."); });
    }

    private volatile boolean pendingClosed;

    private void start(JSONObject previous) {
        int id = ++generation;
        page("Готовим подключение…");
        Intent service = new Intent(this,LoginService.class);
        service.putExtra("ready",new ResultReceiver(new Handler(getMainLooper())) {
            @Override protected void onReceiveResult(int token,Bundle data) {
                if (generation != id || isFinishing() || isDestroyed()) return;
                if (token <= 0) {
                    stopLogin();
                    load("Android не разрешил фоновое ожидание. Повторите вход.");
                    return;
                }
                connect(previous,id);
            }
        });
        try {
            serviceOwner = id;
            startForegroundService(service);
        } catch (RuntimeException failed) {
            stopLogin();
            load("Не удалось запустить службу входа. Откройте CalSnap и повторите попытку.");
        }
    }

    private volatile int serviceOwner = -1;
    private void stopLogin() {
        if (serviceOwner < 0) return;
        serviceOwner = -1;
        stopService(new Intent(this,LoginService.class));
    }

    private void connect(JSONObject previous, int id) {
        int timeout = 150000;
        IO.execute(() -> {
            String error = "Не удалось открыть локальный порт.";
            try (SignInAttempt attempt = new SignInAttempt(vault.host(),
                    previous == null ? null : previous.getString("client_id"),timeout)) {
                pending = attempt;
                pendingClosed = false;
                if (generation != id) return;
                Intent browser = new Intent(Intent.ACTION_VIEW,Uri.parse(attempt.browserUri().toString()));
                browser.addCategory(Intent.CATEGORY_BROWSABLE);
                browser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                error = "Не удалось открыть браузер.";
                startActivity(browser);
                long until = android.os.SystemClock.elapsedRealtime()+timeout;
                show(id,() -> waiting(id,until));
                error = "Шаг 1 · Не удалось получить ответ браузера.";
                SignInAttempt.Exchange x = attempt.await();
                pendingClosed = true;
                if (generation != id) return;
                show(id,() -> page("Шаг 2 из 3 · Ответ получен. Проверяем аккаунт…"));
                error = "Шаг 2 · Ответ получен, но вход не подтверждён. Проверьте сеть и время на устройстве.";
                JSONObject record = Session.exchange(x,previous == null ? null : previous.getString("sub"));
                if (generation != id) {
                    Session.revoke(record);
                    return;
                }
                show(id,() -> page("Шаг 3 из 3 · Сохраняем подключение…"));
                error = "Шаг 3 · Не удалось сохранить подключение на устройстве.";
                vault.save(record);
                show(id,() -> load(""));
            } catch (SignInAttempt.Rejected e) {
                show(id,() -> load(e.denied ? "Вы отказали в доступе." : "Ответ авторизации отклонён."));
            } catch (Exception e) {
                SignInAttempt current = pending;
                final String status = (current != null && error.startsWith("Шаг 1"))
                    ? current.diagnosticCode() + " · Не удалось получить ответ браузера. Повторите вход." : error;
                show(id,() -> load(status));
            } finally {
                pending = null;
                runOnUiThread(() -> { if (serviceOwner == id) stopLogin(); });
            }
        });
    }

    private void disconnect(JSONObject record) {
        int id = ++generation;
        page("Отключаем аккаунт…");
        IO.execute(() -> {
            boolean revoked = false;
            try {
                if (record != null) { Session.revoke(record); revoked = true; }
            } catch (Exception ignored) {}
            final String result = revoked ? "Аккаунт отключён." :
                "Данные удалены с телефона. Отзыв доступа не подтверждён. Проверьте разрешения в ChatGPT.";
            try { vault.clear(); show(id,() -> load(result)); }
            catch (Exception e) { show(id,() -> load("Не удалось завершить очистку.")); }
        });
    }

    private void cancel() {
        ++generation;
        stopLogin();
        SignInAttempt a = pending;
        if (a != null) try { a.close(); } catch (Exception ignored) {}
    }
    @Override protected void onDestroy() { cancel(); super.onDestroy(); }
}
