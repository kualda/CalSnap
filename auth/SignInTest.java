package app.calsnap.auth;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;

public final class SignInTest {
    static final UUID INSTALL = UUID.randomUUID();
    static final ThreadPoolExecutor WORKER = AuthWorker.create();

    static Map<String,String> decode(String form) throws IOException {
        Map<String,String> data = new HashMap<>();
        for (String item : form.split("&")) {
            String[] pair = item.split("=", 2);
            data.put(pair[0], URLDecoder.decode(pair[1], "UTF-8"));
        }
        return data;
    }

    static void check(boolean ok) {
        if (!ok) throw new AssertionError();
    }

    static void request(URI url, String path, String host, boolean success) throws IOException {
        try (Socket s = new Socket(url.getHost(), url.getPort())) {
            s.setSoTimeout(3000);
            String req = "GET " + path + " HTTP/1.1\r\nHost: " + host + "\r\n\r\n";
            s.getOutputStream().write(req.getBytes(StandardCharsets.US_ASCII));
            BufferedReader reader = new BufferedReader(new InputStreamReader(s.getInputStream(), StandardCharsets.UTF_8));
            check(reader.readLine().startsWith(success ? "HTTP/1.1 200" : "HTTP/1.1 400"));
            String line;
            StringBuilder page = new StringBuilder();
            while ((line = reader.readLine()) != null) page.append(line);
            String html = page.toString();
            check(!html.contains("exampleCode") && !html.contains("?state=") && !html.contains("client_id"));
            check(html.contains("text/html") && html.contains("Cache-Control: no-store"));
            check(html.contains("default-src 'none'") && html.contains("history.replaceState"));
            check(html.contains("CalSnap") && !html.contains("https://"));
        }
    }

    static void closed(int port) throws Exception {
        try (Socket retry = new Socket()) {
            retry.connect(new InetSocketAddress("127.0.0.1",port),500);
            throw new AssertionError("Listener survived attempt");
        } catch (ConnectException refused) { /* expected */ }
    }

    static void cancelPartial() throws Exception {
        try (SignInAttempt a = new SignInAttempt(INSTALL,null);
             Socket partial = new Socket("127.0.0.1",a.port())) {
            int port = a.port();
            Future<SignInAttempt.Exchange> result = WORKER.submit(a::await);
            partial.getOutputStream().write("GET /auth".getBytes(StandardCharsets.US_ASCII));
            for (int i=0; i<100 && a.diagnosticCode().equals("B0"); i++) Thread.sleep(5);
            check(a.diagnosticCode().equals("B1"));
            a.close();
            try { result.get(1,TimeUnit.SECONDS); throw new AssertionError(); }
            catch (ExecutionException e) { check(e.getCause() instanceof SocketException); }
            closed(port);
            partial.setSoTimeout(500);
            try { check(partial.getInputStream().read() == -1); }
            catch (SocketException reset) { /* also closed */ }
        }
    }

    static void scenario(String saved, String suffix, String expected) throws Exception {
        try (SignInAttempt a = new SignInAttempt(INSTALL, saved, 5000)) {
            Map<String,String> q = decode(a.browserUri().getRawQuery());
            URI url = URI.create(q.get("redirect_uri"));
            check(a.port() == url.getPort());
            check("127.0.0.1".equals(url.getHost()) && "/auth/callback".equals(url.getPath()));
            check(("urn:uuid:" + INSTALL).equals(q.get("ext_agent_host_id")));
            check(saved == null ? "CalSnap".equals(q.get("agent_name_hint")) : !q.containsKey("agent_name_hint"));
            check((saved == null ? "dynamic_agent_client" : saved).equals(q.get("client_id")));
            check("S256".equals(q.get("code_challenge_method")) && !q.containsKey("code_verifier"));
            Future<SignInAttempt.Exchange> result = WORKER.submit(a::await);
            String path = url.getPath() + "?state=" + q.get("state") + "&code=exampleCode%2B%3D" + suffix;
            check("B0".equals(a.diagnosticCode()));
            request(url,"/favicon.ico",url.getAuthority(),false);
            check("B3".equals(a.diagnosticCode()));
            request(url,a.probeUri().getRawPath()+"?"+a.probeUri().getRawQuery(),url.getAuthority(),false);
            check("B4".equals(a.diagnosticCode()));
            request(url, "/other" + path, url.getAuthority(), false);
            request(url, path, "localhost", false);
            request(url, path + "&%73tate=again", url.getAuthority(), false);
            request(url, path.replace(q.get("state"), "bad"), url.getAuthority(), false);
            check("B5".equals(a.diagnosticCode()));
            check(!a.diagnosticText().contains(q.get("state")));
            request(url, path, url.getAuthority(), expected != null);
            try {
                SignInAttempt.Exchange x = result.get(3, TimeUnit.SECONDS);
                check(expected != null && expected.equals(x.clientId) && q.get("nonce").equals(x.expectedNonce));
                Map<String,String> body = decode(new String(x.takeForm(), StandardCharsets.US_ASCII));
                check(expected.equals(body.get("client_id")) && "exampleCode+=".equals(body.get("code")));
                check(q.get("redirect_uri").equals(body.get("redirect_uri")));
                check(q.get("resource").equals(body.get("resource")) && !body.containsKey("client_secret"));
                check(SignInAttempt.challenge(body.get("code_verifier")).equals(q.get("code_challenge")));
                try { x.takeForm(); throw new AssertionError(); } catch (IllegalStateException ok) {}
            } catch (ExecutionException e) {
                check(expected == null && e.getCause() instanceof SignInAttempt.Rejected);
                check(((SignInAttempt.Rejected)e.getCause()).denied == suffix.contains("access_denied"));
            }
            closed(url.getPort());
            try { a.await(); throw new AssertionError(); } catch (IllegalStateException ok) {}
        }
    }

    public static void main(String[] args) throws Exception {
        try {
            try (SignInAttempt probe = new SignInAttempt(INSTALL,null,5000)) {
                URI u = probe.probeUri();
                check(!u.toString().contains("state=") && !u.toString().contains("client_id"));
                Future<?> f = WORKER.submit(() -> { probe.awaitProbe(); return null; });
                request(u,u.getPath()+"?check=wrong",u.getAuthority(),false);
                request(u,u.getPath()+"?"+u.getQuery(),u.getAuthority(),true);
                f.get(3,TimeUnit.SECONDS);
                closed(u.getPort());
                try { probe.await(); throw new AssertionError(); } catch (IllegalStateException ok) {}
            }
            scenario(null, "&client_id=issued", "issued");
            scenario("issued", "", "issued");
            scenario("issued", "&client_id=issued", "issued");
            scenario("issued", "&client_id=other", null);
            scenario(null, "", null);
            scenario(null, "&client_id=dynamic_agent_client", null);
            scenario(null, "&client_id=issued&error=access_denied", null);
            scenario(null, "&client_id=issued&iss=invalid", null);
            check(SignInAttempt.permitsPlan("openid chatgpt.tokens.use.direct email"));
            check(!SignInAttempt.permitsPlan(null) && !SignInAttempt.permitsPlan("chatgpt.tokens.use.direct.extra"));
            try (SignInAttempt a = new SignInAttempt(INSTALL, null, 50);
                 SignInAttempt b = new SignInAttempt(INSTALL, null)) {
                for (String k : Arrays.asList("state", "nonce", "code_challenge"))
                    check(!decode(a.browserUri().getRawQuery()).get(k).equals(decode(b.browserUri().getRawQuery()).get(k)));
                Future<SignInAttempt.Exchange> cancelled = WORKER.submit(b::await);
                int portA=a.port(), portB=b.port();
                b.close();
                try { cancelled.get(3, TimeUnit.SECONDS); throw new AssertionError(); }
                catch (ExecutionException e) { check(e.getCause() instanceof SocketException); }
                try { a.await(); throw new AssertionError(); } catch (SocketTimeoutException ok) {}
                closed(portA);
                closed(portB);
            }
            cancelPartial();
            for (int i=0;i<60 && WORKER.getPoolSize()>0;i++) Thread.sleep(50);
            check(WORKER.getPoolSize()==0);
            check(WORKER.submit(() -> 7).get(1,TimeUnit.SECONDS)==7);
            System.out.println("OK: port closure on success, error, denial, cancellation, timeout, partial read; idle worker released and restarted");
            System.out.println("OK: loopback, registration, reauthorization, denial, validation, cancellation, timeout, scope");
        } finally { WORKER.shutdownNow(); }
    }
}
