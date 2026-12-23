package app.calsnap.auth;

import java.io.*;
import java.util.*;
import org.json.*;

public class PlanTest {
    static void check(boolean ok) { if(!ok) throw new AssertionError(); }
    static String read(String s) throws Exception { return Plan.stream(new ByteArrayInputStream(s.getBytes("UTF-8"))); }
    static void reject(String s) throws Exception {
        try { read(s); throw new AssertionError(); } catch(Plan.Problem expected) {}
    }
    public static void main(String[] args) throws Exception {
        JSONArray catalog=new JSONArray();
        for(String slug:new String[]{"hidden","b","a","b","text","unknown"}) {
            JSONObject m=new JSONObject().put("slug",slug).put("visibility",slug.equals("hidden")?"hide":"list")
                .put("display_name","Name "+slug);
            if(!slug.equals("unknown")) m.put("input_modalities",new JSONArray().put(slug.equals("text")?"text":"image"));
            catalog.put(m);
        }
        List<Plan.Model> models=Plan.models(new JSONObject().put("models",catalog));
        check(models.size()==2 && models.get(0).id.equals("b") && models.get(1).name.equals("Name a"));
        JSONObject body=Plan.payload("b","label","AAAA");
        check(body.length()==5 && !body.getBoolean("store") && body.getBoolean("stream"));
        check(body.getJSONArray("input").getJSONObject(0).getJSONArray("content").getJSONObject(1)
            .getString("image_url").equals("data:image/jpeg;base64,AAAA"));
        JSONObject input=new JSONObject().put("task","meal_estimate").put("description","soup");
        JSONObject meal=Plan.meal("x","prompt",input,new JSONArray());
        check(meal.getJSONArray("input").getJSONObject(0).getJSONArray("content").length()==1);
        JSONArray pics=new JSONArray();
        for(int i=0;i<5;i++)pics.put("/9j/test");
        check(Plan.meal("x","prompt",input,pics).getJSONArray("input").getJSONObject(0).getJSONArray("content").length()==6);
        try { Plan.meal("x","prompt",input,pics.put("/9j/test")); throw new AssertionError(); }
        catch(Plan.Problem ok) {}
        try { Plan.meal("x","prompt",input.put("description"," "),new JSONArray()); throw new AssertionError(); }
        catch(Plan.Problem ok) {}
        String d="event: response.output_text.delta\ndata: {\"type\":\"response.output_text.delta\",\"delta\":\"тест\"}\n\n";
        String done="data: {\"type\":\"response.completed\",\"response\":{\"status\":\"completed\"}}\n\n";
        check(read(d+d+done).equals("тесттест"));
        reject(d); reject(d+"data: [DONE]\n\n"); reject(done);
        reject(d+"data: {\"type\":\"response.incomplete\"}\n\n"+done);
        reject(d+"data: {\"type\":\"response.failed\",\"response\":{\"error\":{\"code\":\"subscription_sharing_usage_limit_exceeded\"}}}\n\n"+done);
        JSONObject old=new JSONObject().put("sub","user").put("refresh_token","previous").put("scope","openid");
        JSONObject fresh=new JSONObject().put("access_token","new").put("token_type","Bearer").put("expires_in",300)
            .put("refresh_token","rotated").put("sub","other").put("scope","limited");
        JSONObject next=Session.rotated(old,fresh,100);
        check(next.getLong("expires")==400 && next.getString("sub").equals("user") &&
              next.getString("refresh_token").equals("rotated") && next.getString("scope").equals("limited"));
        check(old.getString("refresh_token").equals("previous"));
        System.out.println("OK catalog, photo-only payload, stream completion, plan limits and session rotation");
    }
}
