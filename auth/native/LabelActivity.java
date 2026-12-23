package app.calsnap.auth;

import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.media.ExifInterface;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.view.*;
import android.webkit.WebView;
import android.widget.*;
import java.io.*;
import java.lang.ref.WeakReference;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

public final class LabelActivity extends Activity {
    private static WeakReference<WebView> destination = new WeakReference<>(null);
    private static String activeId;
    private static final String LOCAL = "file:///android_asset/index.html";
    private String id,client,subject,selection,mode;
    private boolean returned;
    static void media(Activity source,WebView view,String request,String what) {
        activeId=request;
        destination=new WeakReference<>(view);
        source.startActivity(new Intent(source,LabelActivity.class).putExtra("request",request).putExtra("mode",what));
    }
    private void deliver(String value,boolean failure) {
        if(returned || !id.equals(activeId)) return;
        returned=true;
        MealBridge.finish(destination.get(),id,null,value,failure);
        finish();
    }
    private void external() {
        try {
            if ("camera".equals(mode)) { camera(); return; }
            if ("voice".equals(mode)) {
                startActivityForResult(new Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                    .putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL,android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    .putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE,"ru-RU")
                    .putExtra(android.speech.RecognizerIntent.EXTRA_PREFER_OFFLINE,true),3);
            } else startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"),2);
        } catch(Exception e) { deliver("Нет доступного приложения для этого действия.",true); }
    }
    private Vault vault;
    private Uri camera;
    private LinearLayout panel;
    private ImageView preview;
    private TextView status;
    private Button send,shoot,pick;
    private Spinner selector;
    private byte[] image;
    private Plan pending;
    private boolean ready, decoding;
    private final List<Plan.Model> models = new ArrayList<>();

    static void open(Activity source,WebView view,String requestId) {
        if (!LOCAL.equals(view.getUrl())) return;
        activeId=requestId;
        destination=new WeakReference<>(view);
        source.startActivity(new Intent(source,LabelActivity.class).putExtra("request",requestId));
    }

    private int dp(int value) { return Math.round(value*getResources().getDisplayMetrics().density); }
    private TextView text(String value,int size,int color) {
        TextView t=new TextView(this);
        t.setText(value); t.setTextSize(size); t.setTextColor(color);
        t.setPadding(0,dp(8),0,dp(8));
        panel.addView(t);
        return t;
    }
    private Button button(String value,int color,Runnable click) {
        Button b=new Button(this);
        b.setText(value); b.setTextColor(Color.WHITE); b.setTextSize(16); b.setAllCaps(false);
        b.setMinHeight(dp(50));
        GradientDrawable bg=new GradientDrawable();
        bg.setColor(color); bg.setCornerRadius(dp(15)); b.setBackground(bg);
        b.setOnClickListener(v -> click.run());
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);
        lp.topMargin=dp(9); panel.addView(b,lp);
        return b;
    }
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        id=getIntent().getStringExtra("request");
        if(id==null || !id.equals(activeId) || destination.get()==null) { finish(); return; }
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setStatusBarColor(0xff211f2e);
        vault=new Vault(this);
        camera=Uri.parse("content://"+getPackageName()+".shot/barcode.jpg");
        ScrollView root=new ScrollView(this);
        root.setBackgroundColor(0xff211f2e);
        panel=new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setPadding(dp(20),dp(15),dp(20),dp(28));
        root.addView(panel); setContentView(root);
        mode=getIntent().getStringExtra("mode");
        if(mode!=null) {
            status=text("voice".equals(mode)?"Диктовка…":"Выбор фотографии…",18,Color.WHITE);
            if(state==null) external();
            return;
        }
        text("Фото этикетки",24,Color.WHITE);
        text("Снимите таблицу КБЖУ целиком, включая вес порции. Избегайте бликов.",15,0xffcbc7dc);
        preview=new ImageView(this);
        preview.setScaleType(ImageView.ScaleType.FIT_CENTER);
        panel.addView(preview,-1,dp(200)); preview.setVisibility(View.GONE);
        shoot=button("Сфотографировать",0xff443d60,this::camera);
        pick=button("Выбрать из галереи",0xff443d60,() -> {
            try {
                startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"),2);
            } catch (Exception e) { status.setText("Не удалось открыть галерею."); }
        });
        text("Модель ChatGPT",15,0xffc7baff);
        selector=new Spinner(new ContextThemeWrapper(this,android.R.style.Theme_Material),Spinner.MODE_DIALOG);
        selector.setPrompt("Модель для фото");
        panel.addView(selector,-1,dp(54));
        selector.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            public void onNothingSelected(AdapterView<?> v) { selection=null; update(); }
            public void onItemSelected(AdapterView<?> v,View row,int pos,long key) {
                selection=pos>0 ? models.get(pos-1).id : null;
                update();
            }
        });
        status=text("",15,0xffffd097);
        text("По нажатию «Распознать» в OpenAI уйдут это фото без метаданных и инструкция. Используется лимит вашего плана ChatGPT.",14,0xffcbc7dc);
        send=button("Распознать",0xff765dea,this::submit);
        button("Обновить список моделей",0xff403c53,() -> { if(pending==null) catalog(); });
        button("Назад",0xff403c53,this::finish);
        catalog();
    }

    private void update() {
        boolean idle=pending==null && !decoding;
        boolean canSend=idle && ready && image!=null && selection!=null;
        send.setEnabled(canSend); send.setAlpha(canSend?1f:0.45f);
        selector.setEnabled(idle && ready);
        pick.setEnabled(!decoding && (idle || !ready)); shoot.setEnabled(pick.isEnabled());
    }
    private void camera() {
        if(checkSelfPermission(android.Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{android.Manifest.permission.CAMERA},7); return;
        }
        try {
            clean();
            Intent intent=new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT,camera);
            intent.setClipData(ClipData.newRawUri("label",camera));
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            startActivityForResult(intent,1);
        } catch(Exception e) { clean(); if(mode!=null) { deliver("Камера недоступна.",true); return; } status.setText("Камера недоступна. Выберите готовый снимок."); }
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants) {
        if(code==7 && grants.length>0 && grants[0]==PackageManager.PERMISSION_GRANTED) camera();
        else if(mode!=null) deliver("Разрешите доступ к камере или выберите снимок.",true);
        else status.setText("Разрешите камеру или выберите снимок из галереи.");
    }
    private void clean() {
        if(camera==null) return;
        revokeUriPermission(camera,Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION);
        new File(getCacheDir(),"barcode.jpg").delete();
    }
    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if(result!=RESULT_OK) { if(request==1) clean(); if(mode!=null) deliver("",true); return; }
        if (request==3 && mode!=null) {
            ArrayList<String> words=data==null?null:data.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS);
            if(words==null || words.isEmpty()) deliver("Не удалось разобрать речь.",true);
            else deliver(words.get(0),false);
            return;
        }
        Uri uri=request==1?camera:data==null?null:data.getData();
        if(uri==null || !"content".equals(uri.getScheme())) { if(mode!=null) deliver("Фото недоступно.",true); return; }
        if(mode!=null) {
            AccountActivity.IO.execute(() -> {
                try {
                    Bitmap b=readPhoto(uri);
                    ByteArrayOutputStream out=new ByteArrayOutputStream();
                    if(!b.compress(Bitmap.CompressFormat.JPEG,84,out) || out.size()>950000) throw new IOException();
                    String encoded=Base64.getEncoder().encodeToString(out.toByteArray());
                    runOnUiThread(() -> deliver(encoded,false));
                } catch(Exception | OutOfMemoryError e) {
                    runOnUiThread(() -> deliver("Не удалось прочитать фото. Попробуйте меньший снимок.",true));
                } finally { if(request==1) clean(); }
            });
            return;
        }
        decoding=true; image=null; preview.setImageDrawable(null); preview.setVisibility(View.GONE);
        update();
        pick.setEnabled(false); shoot.setEnabled(false);
        AccountActivity.IO.execute(() -> {
            try {
                Bitmap bitmap=readPhoto(uri);
                ByteArrayOutputStream out=new ByteArrayOutputStream();
                if(!bitmap.compress(Bitmap.CompressFormat.JPEG,90,out) || out.size()>4000000) throw new IOException();
                byte[] jpg=out.toByteArray();
                runOnUiThread(() -> {
                    if(isFinishing() || isDestroyed()) return;
                    decoding=false; image=jpg; preview.setImageBitmap(bitmap); preview.setVisibility(View.VISIBLE);
                    shoot.setText("Переснять");
                    if(ready) status.setText("");
                    update();
                });
            } catch(Exception | OutOfMemoryError error) {
                runOnUiThread(() -> { decoding=false; status.setText("Не удалось прочитать фото. Попробуйте JPEG меньшего размера."); update(); });
            } finally { if(request==1) clean(); }
        });
    }
    private Bitmap readPhoto(Uri uri) throws Exception {
        ContentResolver resolver=getContentResolver();
        BitmapFactory.Options opts=new BitmapFactory.Options(); opts.inJustDecodeBounds=true;
        try(InputStream in=resolver.openInputStream(uri)) { BitmapFactory.decodeStream(in,null,opts); }
        int side=Math.max(opts.outWidth,opts.outHeight);
        if(side<=0 || side>32768) throw new IOException();
        int rotation=1;
        try(InputStream in=resolver.openInputStream(uri)) {
            rotation=new ExifInterface(in).getAttributeInt(ExifInterface.TAG_ORIENTATION,1);
        } catch(IOException ignored) {}
        opts.inJustDecodeBounds=false; opts.inSampleSize=1;
        while(side/opts.inSampleSize>2800) opts.inSampleSize*=2;
        Bitmap raw;
        try(InputStream in=resolver.openInputStream(uri)) { raw=BitmapFactory.decodeStream(in,null,opts); }
        if(raw==null) throw new IOException();
        Matrix m=new Matrix();
        if(rotation==2 || rotation==5 || rotation==7) m.setScale(-1,1);
        if(rotation==3) m.postRotate(180);
        if(rotation==4) m.setScale(1,-1);
        if(rotation==5 || rotation==8) m.postRotate(-90);
        if(rotation==6 || rotation==7) m.postRotate(90);
        float scale=Math.min(1f,(mode==null?1800f:1280f)/Math.max(raw.getWidth(),raw.getHeight()));
        m.postScale(scale,scale);
        Bitmap result=Bitmap.createBitmap(raw,0,0,raw.getWidth(),raw.getHeight(),m,true);
        if(raw!=result) raw.recycle();
        return result;
    }

    private JSONObject session(boolean sending) throws Exception {
        return session(vault,sending,client,subject);
    }
    static JSONObject session(Vault vault,boolean sending,String client,String subject) throws Exception {
        JSONObject r=vault.read();
        if(r==null) throw new Plan.Problem("Подключите ChatGPT в профиле.");
        if(sending && (!r.getString("client_id").equals(client) || !r.getString("sub").equals(subject)))
            throw new Plan.Problem("Аккаунт изменился. Откройте распознавание заново.");
        if(!SignInAttempt.permitsPlan(r.optString("scope"))) throw new Plan.Problem("Разрешите использование плана в профиле.");
        if(r.getLong("expires")<=System.currentTimeMillis()/1000+90) {
            try { r=Session.refresh(r); vault.save(r); }
            catch(Exception e) { throw new Plan.Problem("Не удалось обновить доступ. Проверьте сеть или войдите повторно."); }
        }
        if(!SignInAttempt.permitsPlan(r.optString("scope"))) throw new Plan.Problem("Нет разрешения на использование лимита.");
        return r;
    }
    private void done(Plan task,Runnable action) {
        runOnUiThread(() -> {
            if(isDestroyed() || isFinishing() || task!=pending || task.cancelled) return;
            pending=null; action.run(); update();
        });
    }
    private void error(Plan task,Exception e) {
        done(task,() -> status.setText(e instanceof Plan.Problem ? e.getMessage() :
                "Не удалось получить ответ. Проверьте интернет и повторите попытку."));
    }
    private void catalog() {
        ready=false; selection=null;
        Plan task=new Plan(); pending=task; update();
        status.setText("Загружаем модели для фото…");
        AccountActivity.IO.execute(() -> {
            try {
                JSONObject r=session(false);
                List<Plan.Model> list=Plan.models(new JSONObject(task.request(r.getString("access_token"),null)));
                done(task,() -> {
                    client=r.optString("client_id"); subject=r.optString("sub");
                    models.clear(); models.addAll(list);
                    List<String> names=new ArrayList<>(); names.add("Выберите модель");
                    int selected=0;
                    for(Plan.Model model:models) {
                        names.add(model.name);
                        if(model.id.equals(r.optString("model"))) selected=names.size()-1;
                    }
                    selector.setAdapter(new ArrayAdapter<String>(selector.getContext(),android.R.layout.simple_spinner_dropdown_item,names));
                    selector.setSelection(selected);
                    selection=selected==0?null:models.get(selected-1).id;
                    ready=true; status.setText("");
                });
            } catch(Exception e) { error(task,e); }
        });
    }

    private void submit() {
        if(!ready || pending!=null || image==null || selection==null) return;
        byte[] jpeg=image;
        int pos=selector.getSelectedItemPosition()-1;
        if(pos<0 || pos>=models.size()) return;
        Plan.Model chosen=models.get(pos);
        if(!chosen.id.equals(selection)) return;
        Plan task=new Plan(); pending=task; update();
        status.setText("Читаем таблицу… Закрытие экрана остановит ожидание.");
        AccountActivity.IO.execute(() -> {
            try {
                JSONObject r=session(true);
                if(task.cancelled) return;
                r.put("model",chosen.id).put("modelName",chosen.name); vault.save(r);
                String prompt;
                try(Scanner sc=new Scanner(getAssets().open("label.txt"),"UTF-8")) { prompt=sc.useDelimiter("\\A").next(); }
                JSONObject body=Plan.payload(chosen.id,prompt,Base64.getEncoder().encodeToString(jpeg));
                String answer=task.request(r.getString("access_token"),body);
                done(task,() -> {
                    WebView target=destination.get();
                    if(target==null || !id.equals(activeId) || !LOCAL.equals(target.getUrl())) {
                        status.setText("Окно дневника закрыто. Повторите вручную."); return;
                    }
                    String encoded=Base64.getEncoder().encodeToString(answer.getBytes(StandardCharsets.UTF_8));
                    target.evaluateJavascript("window.calLabelResult && window.calLabelResult('"+id+"','"+encoded+"')",null);
                    finish();
                });
            } catch(Exception e) { error(task,e); }
        });
    }
    @Override protected void onDestroy() {
        if(mode!=null && !returned && !isChangingConfigurations() && id.equals(activeId))
            MealBridge.finish(destination.get(),id,null,"",true);
        if(pending!=null) pending.cancel();
        image=null;
        if(!isChangingConfigurations() && id!=null && id.equals(activeId)) { destination.clear(); activeId=null; }
        super.onDestroy();
    }
}
