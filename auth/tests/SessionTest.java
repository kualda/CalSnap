package app.calsnap.auth;

import org.json.*;
import java.util.Base64;
import java.security.*;
import java.security.interfaces.RSAPublicKey;
import java.nio.charset.StandardCharsets;

public class SessionTest {
    static final Base64.Encoder ENC = Base64.getUrlEncoder().withoutPadding();
    static KeyPair pair;
    static JSONObject keys, claims;
    static String sign(JSONObject data) throws Exception {
        String input = ENC.encodeToString("{\"kid\":\"test\",\"alg\":\"RS256\"}".getBytes(StandardCharsets.UTF_8))
                  +"."+ENC.encodeToString(data.toString().getBytes(StandardCharsets.UTF_8));
        Signature s = Signature.getInstance("SHA256withRSA");
        s.initSign(pair.getPrivate());
        s.update(input.getBytes(StandardCharsets.US_ASCII));
        return input+"."+ENC.encodeToString(s.sign());
    }
    static void reject(String jwt,String previous) throws Exception {
        try {
            Session.verify(jwt,keys,"client","nonce",previous,100);
            throw new AssertionError();
        } catch (GeneralSecurityException expected) {}
    }
    public static void main(String[] args) throws Exception {
        KeyPairGenerator g = KeyPairGenerator.getInstance("RSA");
        g.initialize(2048);
        pair = g.generateKeyPair();
        RSAPublicKey pub = (RSAPublicKey)pair.getPublic();
        JSONObject key = new JSONObject().put("kid","test").put("kty","RSA")
            .put("n",ENC.encodeToString(pub.getModulus().toByteArray()))
            .put("e",ENC.encodeToString(pub.getPublicExponent().toByteArray()));
        keys = new JSONObject().put("keys",new JSONArray().put(key));
        claims = new JSONObject().put("iss",Session.ISSUER).put("sub","subject")
            .put("aud","client").put("nonce","nonce").put("iat",90).put("exp",200);
        String jwt = sign(claims);
        Session.verify(jwt,keys,"client","nonce","subject",100);
        reject(jwt,"someone");
        for (String name : new String[]{"iss","aud","nonce","azp"})
            reject(sign(new JSONObject(claims.toString()).put(name,"other")),null);
        for (String name : new String[]{"iat","nbf","exp"})
            reject(sign(new JSONObject(claims.toString()).put(name,name.equals("exp")?100:201)),null);
        int start = jwt.lastIndexOf('.')+1;
        reject(jwt.substring(0,start)+(jwt.charAt(start)=='A'?"B":"A")+jwt.substring(start+1),null);
        JSONObject t = new JSONObject().put("access_token","fake").put("id_token",jwt)
            .put("expires_in",3600).put("token_type","Bearer").put("scope","openid");
        JSONObject record = Session.record(t,claims,"client",100);
        if (record.getLong("connected") != 100 || record.getLong("expires") != 3700 || SignInAttempt.permitsPlan(record.getString("scope")))
            throw new AssertionError();
        System.out.println("OK identity, expiry, account binding, signature, plan permission");
    }
}
