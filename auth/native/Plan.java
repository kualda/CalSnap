package app.calsnap.auth;

import org.json.*;
import java.util.*;
import java.io.*;
import java.net.*;
import javax.net.ssl.HttpsURLConnection;
import java.nio.charset.StandardCharsets;

final class Plan {
    static final class Problem extends IOException {
        Problem(String text) { super(text); }
    }
    static final class Model {
        final String id, name;
        Model(String id,String name) { this.id=id; this.name=name; }
        @Override public String toString() { return name; }
    }

    static List<Model> models(JSONObject catalog) throws Exception {
        List<Model> available = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        JSONArray entries = catalog.optJSONArray("models");
        if (entries == null) throw new Problem("Неизвестный формат списка моделей.");
        for (int i=0;i<entries.length();i++) {
            JSONObject m = entries.optJSONObject(i);
            if (m == null || !"list".equals(m.opt("visibility"))) continue;
            JSONArray modes = m.optJSONArray("input_modalities");
            if (modes == null) modes = m.optJSONArray("supported_input_modalities");
            boolean image = m.optBoolean("supports_image_input",false);
            if (modes != null) {
                image = false;
                for(int j=0;j<modes.length();j++) if ("image".equals(modes.opt(j))) image=true;
            }
            String slug = m.optString("slug","");
            if (!image || slug.isEmpty() || !seen.add(slug)) continue;
            available.add(new Model(slug,m.optString("display_name",slug)));
        }
        if (available.isEmpty()) throw new Problem("В каталоге нет доступных моделей с подтверждённой поддержкой фото.");
        return available;
    }

    static JSONObject payload(String id,String prompt,String jpeg) throws Exception {
        JSONArray content = new JSONArray()
            .put(new JSONObject().put("type","input_text").put("text","Прочитай этикетку на фото."))
            .put(new JSONObject().put("type","input_image").put("image_url","data:image/jpeg;base64,"+jpeg));
        return new JSONObject().put("model",id).put("store",false).put("stream",true)
            .put("instructions",prompt).put("input",new JSONArray().put(new JSONObject()
            .put("role","user").put("content",content)));
    }

    static JSONObject meal(String id,String instructions,JSONObject input,JSONArray images) throws Exception {
        if(images.length()>5 || input.toString().length()>24000) throw new Problem("Слишком много данных для оценки.");
        String kind=input.getString("task");
        if(!Arrays.asList("meal_estimate","dishware","palm").contains(kind)) throw new Problem("Неизвестный запрос.");
        if(images.length()==0 && (!kind.equals("meal_estimate") || input.optString("description","").trim().isEmpty()))
            throw new Problem("Добавьте фото или описание.");
        JSONArray parts=new JSONArray().put(new JSONObject().put("type","input_text").put("text",input.toString()));
        for(int i=0;i<images.length();i++) {
            String jpg=images.getString(i);
            if(!jpg.startsWith("/9j/") || jpg.length()>1300000) throw new Problem("Проверьте выбранное фото.");
            parts.put(new JSONObject().put("type","input_image").put("image_url","data:image/jpeg;base64,"+jpg));
        }
        return new JSONObject().put("model",id).put("store",false).put("stream",true)
            .put("instructions",instructions).put("input",new JSONArray().put(new JSONObject()
            .put("role","user").put("content",parts)));
    }

    private static Problem failure(int http,String code) {
        if (http==429 || code.startsWith("subscription_sharing_usage_"))
            return new Problem("Лимит ChatGPT временно недоступен. Повторите позже или введите данные вручную.");
        if (http==401) return new Problem("Истёк доступ к ChatGPT. Войдите повторно в профиле.");
        if (http==403) return new Problem("Нет разрешения. Проверьте подключение и доступ к плану ChatGPT.");
        if (http==400 || http==404) return new Problem("Запрос отклонён. Проверьте модель и фото. HTTP "+http);
        return new Problem(http>0 ? "ChatGPT не завершил запрос. HTTP "+http : "ChatGPT не завершил ответ. Повторите вручную.");
    }

    static String stream(InputStream input) throws Exception {
        BufferedReader reader = new BufferedReader(new InputStreamReader(input,StandardCharsets.UTF_8));
        StringBuilder text = new StringBuilder(), data = new StringBuilder();
        int total = 0;
        for (;;) {
            String line = reader.readLine();
            if (line != null && (total+=line.length()+1)>4000000) throw new Problem("Ответ слишком большой.");
            if (line!=null && !line.isEmpty()) {
                if (line.startsWith("data:")) data.append(line.substring(5).trim()).append('\n');
                continue;
            }
            if (data.length()>0) {
                String raw = data.toString().trim();
                data.setLength(0);
                if (raw.equals("[DONE]")) break;
                JSONObject event = new JSONObject(raw);
                String type = event.optString("type");
                JSONObject result = event.optJSONObject("response");
                if ("response.output_text.delta".equals(type)) {
                    text.append(event.getString("delta"));
                    if (text.length()>12000) throw new Problem("Слишком длинный ответ. Снимите одну таблицу.");
                } else if ("response.completed".equals(type)) {
                    if (result==null || !"completed".equals(result.opt("status")) || !result.isNull("error"))
                        throw failure(0,"");
                    if (text.length()==0) {
                        JSONArray out = result.optJSONArray("output");
                        for (int i=0;out!=null && i<out.length();i++) {
                            JSONObject item=out.getJSONObject(i);
                            if (!"message".equals(item.opt("type"))) continue;
                            JSONArray parts=item.getJSONArray("content");
                            for(int j=0;j<parts.length();j++) {
                                JSONObject part=parts.getJSONObject(j);
                                if ("output_text".equals(part.opt("type"))) text.append(part.getString("text"));
                            }
                        }
                    }
                    if (text.length()==0 || text.length()>12000) throw failure(0,"");
                    return text.toString();
                } else if ("error".equals(type) || "response.failed".equals(type) || "response.incomplete".equals(type)) {
                    JSONObject e = (result==null?event:result).optJSONObject("error");
                    throw failure(0,(e==null?event:e).optString("code",""));
                }
            }
            if (line==null) break;
        }
        throw new Problem("Связь прервалась. Частичный ответ не сохранён.");
    }

    private volatile HttpsURLConnection active;
    volatile boolean cancelled;
    void cancel() {
        cancelled=true;
        HttpsURLConnection c=active;
        if(c!=null) new Thread(c::disconnect,"CalSnap-Cancel").start();
    }
    String request(String token,JSONObject body) throws Exception {
        boolean photo=body!=null;
        HttpsURLConnection c=(HttpsURLConnection)new URL("https://api.openai.com/v1/"+(photo?"responses":"models")).openConnection();
        active=c;
        try {
            if(cancelled) throw new InterruptedIOException();
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(photo?90000:20000);
            c.setRequestProperty("Connection","close");
            c.setRequestProperty("Authorization","Bearer "+token);
            c.setRequestProperty("Accept",photo?"text/event-stream":"application/json");
            if(photo) {
                byte[] json=body.toString().getBytes(StandardCharsets.UTF_8);
                c.setDoOutput(true);
                c.setRequestMethod("POST");
                c.setRequestProperty("Content-Type","application/json");
                c.setFixedLengthStreamingMode(json.length);
                if(cancelled) throw new InterruptedIOException();
                try(OutputStream out=c.getOutputStream()) {
                    if(cancelled) throw new InterruptedIOException();
                    out.write(json);
                }
            }
            int status=c.getResponseCode();
            if(status!=200) throw failure(status,"");
            try(InputStream in=c.getInputStream()) {
                if(photo) return stream(in);
                ByteArrayOutputStream data=new ByteArrayOutputStream();
                byte[] buf=new byte[8192];
                for(int n;(n=in.read(buf))!=-1;) {
                    if(data.size()+n>4000000) throw new IOException();
                    data.write(buf,0,n);
                }
                return data.toString("UTF-8");
            }
        } finally { active=null; c.disconnect(); }
    }
}
