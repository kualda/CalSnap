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
    private static final ExecutorService IO = Executors.newSingleThreadExecutor();
    private Vault vault;
    private LinearLayout panel;
    private volatile SignInAttempt pending;
    private volatile int generation;
    private static final String[] NAMES = {"Google Chrome","Samsung Internet","Браузер по умолчанию"};
    private static final String[] PACKAGES = {"com.android.chrome","com.sec.android.app.sbrowser",null};
    private int selected = 0;

    public static void open(Activity source, String title) {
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
        label("CalSnap  /  Аккаунт",23,0xfffcfaff);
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
        if (saved != null) {
            label("Аккаунт ChatGPT",19,0xffffffff);
            boolean valid = saved.optLong("expires") > System.currentTimeMillis()/1000;
            label(!valid ? "Срок доступа истёк. Войдите повторно." :
                  SignInAttempt.permitsPlan(saved.optString("scope")) ?
                  "Разрешение на использование лимита получено." :
                  "Вход выполнен. Доступ к лимиту плана не предоставлен.",16,0xffccc8dc);
        }
        label("Тест входа через браузер. CalSnap запросит разрешение использовать лимит вашего плана. В этой версии фотографии и дневник не отправляются, запросы к моделям не выполняются.",16,0xffccc8dc);
        RadioGroup browsers = new RadioGroup(this);
        for (int i=0; i<NAMES.length; i++) {
            final int choice = i;
            String name = NAMES[choice];
            RadioButton option = new RadioButton(this);
            option.setText(name);
            option.setTextColor(0xfff0ecff);
            option.setId(View.generateViewId());

            browsers.addView(option);
            option.setChecked(selected == choice);
            option.setOnCheckedChangeListener((btn,checked) -> { if (checked) selected = choice; });
        }
        panel.addView(browsers);
        button(saved == null ? "Continue with ChatGPT" : "Войти повторно",0xff6650c4,() -> start(saved,false));
        button("Проверить связь с браузером",0xff403c53,() -> start(null,true));
        if (saved != null) button("Отключить ChatGPT",0xff873f56,() -> disconnect(saved));
        button("В дневник",0xff403c53,this::finish);
    }

    private void waiting(int id, boolean test, long until, JSONObject previous, int choice) {
        if (generation != id || isFinishing() || isDestroyed()) return;
        page("");
        label(NAMES[choice],18,0xffffffff);
        if (!test && pending != null)
            label("Приём ответа активен · порт " + pending.port(),14,0xffccc8dc);
        TextView timer = new TextView(this);
        timer.setTextSize(16);
        timer.setTextColor(0xffd0c3ff);
        panel.addView(timer);
        Runnable countdown = new Runnable() {
            @Override public void run() {
                SignInAttempt current = pending;
                if (id != generation || pendingClosed || current == null || isDestroyed()) return;
                long left = Math.max(0,until-android.os.SystemClock.elapsedRealtime());
                timer.setText((test ? "Тест · " : "Шаг 1 из 3 · ") + "Ждём ответ браузера · " + ((left+999)/1000) + " с" + (test ? "" : "\n\n"+current.diagnosticText()));
                if (left > 0) timer.postDelayed(this,1000);
            }
        };
        countdown.run();
        label(test ? "Откроется локальная страница без входа в аккаунт. Затем вернитесь в CalSnap." :
            "Если разрешение зависло, сообщите код B0–B5. Можно начать новую попытку в другом браузере.",16,0xffccc8dc);
        if (!test) {
            int alternative = choice == 0 ? 1 : 0;
            button("Повторить через " + NAMES[alternative],0xff6650c4,() -> {
                cancel();
                selected = alternative;
                start(previous,false);
            });
        }
        button("Отменить",0xff403c53,() -> { cancel(); load("Попытка отменена."); });
    }

    private volatile boolean pendingClosed;

    private void start(JSONObject previous, boolean test) {
        int id = ++generation;
        int choice = selected;
        page("Готовим подключение…");
        if (test) {
            connect(previous,true,id,choice);
            return;
        }
        Intent service = new Intent(this,LoginService.class);
        service.putExtra("ready",new ResultReceiver(new Handler(getMainLooper())) {
            @Override protected void onReceiveResult(int token,Bundle data) {
                if (generation != id || isFinishing() || isDestroyed()) return;
                if (token <= 0) {
                    load("Android не разрешил фоновое ожидание. Повторите вход.");
                    return;
                }
                connect(previous,false,id,choice);
            }
        });
        try {
            serviceOwner = id;
            startForegroundService(service);
        } catch (RuntimeException failed) {
            load("Не удалось запустить службу входа. Откройте CalSnap и повторите попытку.");
        }
    }

    private volatile int serviceOwner = -1;
    private void stopLogin() {
        serviceOwner = -1;
        stopService(new Intent(this,LoginService.class));
    }

    private void connect(JSONObject previous, boolean test, int id, int choice) {
        int timeout = test ? 20000 : 150000;
        IO.execute(() -> {
            String error = "Не удалось открыть локальный порт.";
            try (SignInAttempt attempt = new SignInAttempt(vault.host(),
                    previous == null ? null : previous.getString("client_id"),timeout)) {
                pending = attempt;
                pendingClosed = false;
                if (generation != id) return;
                Intent browser = new Intent(Intent.ACTION_VIEW,Uri.parse(
                    (test ? attempt.probeUri() : attempt.browserUri()).toString()));
                browser.addCategory(Intent.CATEGORY_BROWSABLE);
                if (PACKAGES[choice] != null) browser.setPackage(PACKAGES[choice]);
                browser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                error = NAMES[choice] + " не открылся. Выберите другой браузер.";
                startActivity(browser);
                long until = android.os.SystemClock.elapsedRealtime()+timeout;
                show(id,() -> waiting(id,test,until,previous,choice));
                error = test ? "Тест · Браузер не вернулся в приложение. Попробуйте другой браузер." :
                    "Шаг 1 · CalSnap не получил ответ браузера. Проверьте связь и повторите вход.";
                if (test) {
                    attempt.awaitProbe();
                    pendingClosed = true;
                    show(id,() -> load("Браузер связался с CalSnap. Это проверка связи без входа в аккаунт."));
                    return;
                }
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
                show(id,() -> load("Аккаунт подтверждён."));
            } catch (SignInAttempt.Rejected e) {
                show(id,() -> load(e.denied ? "Вы отказали в доступе." : "Ответ авторизации отклонён."));
            } catch (Exception e) {
                SignInAttempt current = pending;
                final String status = (!test && current != null && error.startsWith("Шаг 1"))
                    ? NAMES[choice] + " · " + current.diagnosticCode() + " · Время ожидания истекло. Попробуйте другой браузер." : error;
                show(id,() -> load(status));
            } finally {
                pending = null;
                if (!test) runOnUiThread(() -> { if (serviceOwner == id) stopLogin(); });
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
