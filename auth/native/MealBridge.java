package app.calsnap.auth;

import android.app.Activity;
import android.webkit.WebView;
import java.io.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

final class MealBridge {
    private static volatile Plan running;
    private static String runningId;
    private static String client, subject, ticket;
    private static List<Plan.Model> available = Collections.emptyList();
    private static final String LOCAL = "file:///android_asset/index.html";

    static void receive(Activity owner, WebView view, String title) {
        if (title==null || !title.matches("CalSnap[.]Meal[.](media|models|send|stop)[.][0-9]{1,16}") ||
                !LOCAL.equals(view.getUrl())) return;
        String[] parts=title.split("[.]");
        String id=parts[3], op=parts[2];
        if ("stop".equals(op)) {
            if (id.equals(runningId) && running!=null) running.cancel();
            return;
        }
        view.evaluateJavascript("window.takeMeal && window.takeMeal('"+id+"')", value -> {
            if (!LOCAL.equals(view.getUrl()) || owner.isFinishing() || owner.isDestroyed() || value==null || value.equals("null")) return;
            if ("media".equals(op)) {
                if(value.matches("\"(camera|gallery|voice)\""))
                    LabelActivity.media(owner,view,id,value.substring(1,value.length()-1));
                return;
            }
            Plan task=new Plan();
            runningId=id; running=task;
            AccountActivity.IO.execute(() -> {
                try {
                    if (task.cancelled) return;
                    JSONObject args=new JSONObject(value);
                    boolean catalog="models".equals(op);
                    Vault vault=new Vault(owner);
                    JSONObject account=LabelActivity.session(vault,!catalog,client,subject);
                    String token=account.getString("access_token");
                    if (catalog) {
                        available=Plan.models(new JSONObject(task.request(token,null)));
                        if(ticket==null || !account.getString("client_id").equals(client) ||
                                !account.getString("sub").equals(subject)) ticket=UUID.randomUUID().toString();
                        client=account.getString("client_id"); subject=account.getString("sub");
                        JSONArray choices=new JSONArray();
                        for (Plan.Model m:available) choices.put(new JSONObject().put("id",m.id).put("name",m.name));
                        finish(view,id,task,new JSONObject().put("choices",choices).put("ticket",ticket)
                            .put("selected",account.optString("model","")).toString(),false);
                        return;
                    }
                    if (!args.getString("ticket").equals(ticket)) throw new Plan.Problem("Обновите список моделей.");
                    Plan.Model chosen=null;
                    for (Plan.Model m:available) if(m.id.equals(args.getString("model"))) chosen=m;
                    if(chosen==null) throw new Plan.Problem("Выберите доступную модель.");
                    if (task.cancelled) return;
                    String prompt;
                    try(Scanner sc=new Scanner(owner.getAssets().open("meal.txt"),"UTF-8")) {
                        prompt=sc.useDelimiter("\\A").next();
                    }
                    JSONObject body=Plan.meal(chosen.id,prompt,args.getJSONObject("input"),args.getJSONArray("photos"));
                    account.put("model",chosen.id).put("modelName",chosen.name);
                    vault.save(account);
                    finish(view,id,task,task.request(token,body),false);
                } catch(Exception | OutOfMemoryError error) {
                    finish(view,id,task,error instanceof Plan.Problem ? error.getMessage() :
                        "Не удалось получить ответ. Проверьте сеть и повторите попытку.",true);
                } finally {
                    view.post(() -> { if(running==task) running=null; });
                }
            });
        });
    }

    static void finish(WebView view,String id,Plan task,String result,boolean failed) {
        if(view==null || !id.matches("[0-9]{1,16}")) return;
        String encoded=Base64.getEncoder().encodeToString(result.getBytes(StandardCharsets.UTF_8));
        view.post(() -> {
            if((task==null || !task.cancelled) && LOCAL.equals(view.getUrl()))
                view.evaluateJavascript("window.mealReply && window.mealReply('"+id+"','"+encoded+"',"+failed+")",null);
        });
    }
}
