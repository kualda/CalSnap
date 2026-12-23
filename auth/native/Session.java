package app.calsnap.auth;

import org.json.*;
import javax.net.ssl.HttpsURLConnection;
import java.io.*;
import java.util.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.spec.RSAPublicKeySpec;
import java.math.BigInteger;

final class Session {
    static final String ISSUER = "https://auth.openai.com";
    private static final String KEYS = ISSUER + "/.well-known/jwks.json";
    private static final String REVOKE = ISSUER + "/api/accounts/oauth/revoke";
    private static final Base64.Decoder URL64 = Base64.getUrlDecoder();

    private static void require(boolean value) throws GeneralSecurityException {
        if (!value) throw new GeneralSecurityException();
    }

    static String field(JSONObject obj, String name) throws Exception {
        Object v = obj.get(name);
        require(v instanceof String && !((String)v).trim().isEmpty());
        return (String)v;
    }

    static long number(JSONObject obj, String name) throws Exception {
        Object v = obj.get(name);
        require(v instanceof Long || v instanceof Integer);
        return ((Number)v).longValue();
    }

    private static JSONObject decode(String encoded) throws Exception {
        return new JSONObject(new String(URL64.decode(encoded), StandardCharsets.UTF_8));
    }

    static JSONObject verify(String jwt, JSONObject jwks, String client, String nonce,
                             String previousSubject, long now) throws Exception {
        String[] parts = jwt.split("\\.", -1);
        require(parts.length == 3 && jwt.matches("[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+"));
        JSONObject header = decode(parts[0]);
        require("RS256".equals(field(header, "alg")) && !header.has("crit") && !header.has("b64"));
        String kid = field(header, "kid");
        JSONArray keys = jwks.getJSONArray("keys");
        JSONObject key = null;
        for (int i=0; i<keys.length(); i++) {
            JSONObject item = keys.getJSONObject(i);
            if (!kid.equals(item.opt("kid"))) continue;
            require(key == null);
            key = item;
        }
        require(key != null && "RSA".equals(field(key, "kty")));
        require(!key.has("alg") || "RS256".equals(field(key,"alg")));
        require(!key.has("use") || "sig".equals(field(key,"use")));
        BigInteger n = new BigInteger(1, URL64.decode(field(key,"n")));
        BigInteger e = new BigInteger(1, URL64.decode(field(key,"e")));
        require(n.bitLength() >= 2048);
        Signature sig = Signature.getInstance("SHA256withRSA");
        sig.initVerify(KeyFactory.getInstance("RSA").generatePublic(new RSAPublicKeySpec(n,e)));
        sig.update((parts[0]+"."+parts[1]).getBytes(StandardCharsets.US_ASCII));
        require(sig.verify(URL64.decode(parts[2])));
        JSONObject claims = decode(parts[1]);
        require(ISSUER.equals(field(claims,"iss")));
        Object aud = claims.get("aud");
        if (aud instanceof JSONArray) {
            JSONArray a = (JSONArray)aud;
            require(a.length() == 1 && client.equals(a.get(0)));
        } else require(client.equals(aud));
        require(!claims.has("azp") || client.equals(field(claims,"azp")));
        require(nonce.equals(field(claims,"nonce")));
        long issued = number(claims,"iat"), expires = number(claims,"exp");
        require(expires > now && issued <= now+60 && issued > 0 && issued < expires);
        require(!claims.has("nbf") || number(claims,"nbf") <= now);
        String subject = field(claims,"sub");
        require(previousSubject == null || previousSubject.equals(subject));
        return claims;
    }

    private static byte[] send(String endpoint, byte[] form) throws Exception {
        HttpsURLConnection c = (HttpsURLConnection)new URL(endpoint).openConnection();
        try {
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setRequestProperty("Connection","close");
            c.setConnectTimeout(10000);
            c.setReadTimeout(15000);
            c.setRequestProperty("Accept","application/json");
            if (form != null) {
                c.setRequestMethod("POST");
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(form.length);
                c.setRequestProperty("Content-Type","application/x-www-form-urlencoded");
                try (OutputStream out = c.getOutputStream()) { out.write(form); }
            }
            if (c.getResponseCode() != 200) throw new IOException();
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream data = new ByteArrayOutputStream();
                byte[] buf = new byte[4096];
                for (int k; (k=in.read(buf)) != -1;) {
                    if (data.size()+k > 262144) throw new IOException();
                    data.write(buf,0,k);
                }
                return data.toByteArray();
            }
        } finally {
            if (form != null) Arrays.fill(form,(byte)0);
            c.disconnect();
        }
    }

    static JSONObject exchange(SignInAttempt.Exchange x, String previousSubject) throws Exception {
        byte[] response = send(SignInAttempt.Exchange.ENDPOINT, x.takeForm());
        long received = System.currentTimeMillis()/1000;
        JSONObject tokens = new JSONObject(new String(response, StandardCharsets.UTF_8));
        JSONObject keys = new JSONObject(new String(send(KEYS,null), StandardCharsets.UTF_8));
        JSONObject claims = verify(field(tokens,"id_token"),keys,x.clientId,x.expectedNonce,
                                   previousSubject,System.currentTimeMillis()/1000);
        return record(tokens,claims,x.clientId,received);
    }

    static JSONObject record(JSONObject tokens, JSONObject claims, String id, long received) throws Exception {
        require("Bearer".equalsIgnoreCase(field(tokens,"token_type")));
        long seconds = number(tokens,"expires_in");
        require(seconds > 0 && seconds < Long.MAX_VALUE-received);
        JSONObject result = new JSONObject();
        result.put("client_id",id).put("sub",field(claims,"sub"))
              .put("connected",received).put("expires",received+seconds).put("scope",field(tokens,"scope"))
              .put("access_token",field(tokens,"access_token")).put("id_token",field(tokens,"id_token"));
        if (tokens.has("refresh_token")) result.put("refresh_token",field(tokens,"refresh_token"));
        if (claims.opt("email") instanceof String) result.put("email",claims.get("email"));
        return result;
    }

    static JSONObject refresh(JSONObject current) throws Exception {
        String form="grant_type=refresh_token&client_id="+URLEncoder.encode(field(current,"client_id"),"UTF-8")
            +"&refresh_token="+URLEncoder.encode(field(current,"refresh_token"),"UTF-8")
            +"&resource=https%3A%2F%2Fapi.openai.com%2Fv1";
        byte[] response=send(SignInAttempt.Exchange.ENDPOINT,form.getBytes(StandardCharsets.US_ASCII));
        return rotated(current,new JSONObject(new String(response,StandardCharsets.UTF_8)),System.currentTimeMillis()/1000);
    }

    static JSONObject rotated(JSONObject current,JSONObject update,long now) throws Exception {
        require("Bearer".equalsIgnoreCase(field(update,"token_type")));
        long duration=number(update,"expires_in");
        require(duration>0 && duration<Long.MAX_VALUE-now);
        JSONObject next=new JSONObject(current.toString());
        next.put("expires",now+duration).put("access_token",field(update,"access_token"));
        for(String k:new String[]{"scope","refresh_token"}) if(update.has(k)) next.put(k,field(update,k));
        // Identity remains bound to the initial verified ID token and client.
        return next;
    }

    static void revoke(JSONObject saved) throws Exception {
        boolean refresh = saved.has("refresh_token");
        String type = refresh ? "refresh_token" : "access_token";
        String form = "client_id="+URLEncoder.encode(field(saved,"client_id"),"UTF-8")
                +"&token_type_hint="+type+"&token="+URLEncoder.encode(field(saved,type),"UTF-8");
        send(REVOKE,form.getBytes(StandardCharsets.US_ASCII));
    }
}
