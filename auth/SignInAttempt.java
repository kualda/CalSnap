package app.calsnap.auth;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/** One OSS authorization attempt. Native code only. Never log URLs or form bodies. */
public final class SignInAttempt implements Closeable {
    private static final String INITIAL = "dynamic_agent_client";
    private static final String RESOURCE = "https://api.openai.com/v1";
    private static final String PATH = "/auth/callback";
    private static final SecureRandom RANDOM = new SecureRandom();
    private final ServerSocket listener;
    private volatile Socket active;
    private final AtomicBoolean started = new AtomicBoolean();
    private final String state = random(), nonce = random(), verifier = random();
    private final String registered, authority, redirect;
    private final URI browser;
    private final long deadline;

    /** Supply a persistent, installation-specific UUID and null for first registration. */
    public SignInAttempt(UUID installation, String issuedId) throws IOException {
        this(installation, issuedId, 180000);
    }

    SignInAttempt(UUID installation, String issuedId, int timeoutMs) throws IOException {
        Objects.requireNonNull(installation);
        if (issuedId != null && !validId(issuedId)) throw new IllegalArgumentException();
        registered = issuedId;
        deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(timeoutMs);
        listener = new ServerSocket(0, 4, InetAddress.getByName("127.0.0.1"));
        authority = "127.0.0.1:" + listener.getLocalPort();
        redirect = "http://" + authority + PATH;
        browser = URI.create("https://auth.openai.com/api/accounts/authorize?" +
            form("client_id", registered == null ? INITIAL : registered,
                 "ext_agent_host_id", "urn:uuid:" + installation,
                 "response_type", "code", "redirect_uri", redirect,
                 "scope", "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct",
                 "resource", RESOURCE, "state", state, "nonce", nonce,
                 "code_challenge_method", "S256", "code_challenge", challenge(verifier))
            + (registered == null ? "&agent_name_hint=CalSnap" : ""));
    }

    int port() { return listener.getLocalPort(); }
    public URI browserUri() { return browser; }
    @Override public void close() throws IOException {
        try { listener.close(); }
        finally {
            Socket client = active;
            if (client != null) client.close();
        }
    }

    public static final class Exchange {
        public final String clientId, expectedNonce;
        private final String body;
        private final AtomicBoolean used = new AtomicBoolean();

        private Exchange(SignInAttempt attempt, String id, String code) throws IOException {
            clientId = id;
            expectedNonce = attempt.nonce;
            body = form("grant_type", "authorization_code", "client_id", id,
                        "code", code, "code_verifier", attempt.verifier,
                        "redirect_uri", attempt.redirect, "resource", RESOURCE);
        }

        /** POST only to this endpoint. Redirects must be disabled. */
        public static final String ENDPOINT = "https://auth.openai.com/api/accounts/oauth/token";
        public byte[] takeForm() {
            if (!used.compareAndSet(false, true)) throw new IllegalStateException();
            return body.getBytes(StandardCharsets.US_ASCII);
        }
    }

    /** Only call with scope from a validated token response, never from the browser. */
    public static boolean permitsPlan(String granted) {
        return granted != null && Arrays.asList(granted.split(" ")).contains("chatgpt.tokens.use.direct");
    }

    public static final class Rejected extends IOException {
        public final boolean denied;
        private Rejected(boolean denied) { this.denied = denied; }
    }

    // Keep only an observation category. Never include request data in diagnostics.
    private volatile int observation;
    private void observe(int stage) { observation = Math.max(observation,stage); }
    String diagnosticCode() { return "B" + observation; }
    String diagnosticText() {
        switch (observation) {
            case 1: return "B1 · Соединение открыто, читаем запрос.";
            case 2: return "B2 · Соединение было, корректный запрос не получен.";
            case 3: return "B3 · Получен запрос по другому пути.";
            case 4: return "B4 · Ответ не прошёл проверку параметров.";
            case 5: return "B5 · Ответ не соответствует текущей попытке входа.";
            default: return "B0 · Подключений к порту входа пока нет.";
        }
    }

    private final String probe = PATH + "?check=" + random();
    URI probeUri() { return URI.create("http://" + authority + probe); }
    void awaitProbe() throws IOException { listen(true); }

    public Exchange await() throws IOException { return listen(false); }

    private Exchange listen(boolean diagnostic) throws IOException {
        if (!started.compareAndSet(false, true)) throw new IllegalStateException();
        try {
            while (!listener.isClosed()) {
                listener.setSoTimeout(remaining(deadline));
                try (Socket client = listener.accept()) {
                    active = client;
                    if (listener.isClosed()) throw new SocketException();
                    observe(1);
                    Exchange exchange;
                    try {
                        String target = readRequest(client);
                        if (diagnostic && probe.equals(target)) {
                            remaining(deadline);
                            listener.close();
                            reply(client,true,true);
                            return null;
                        }
                        exchange = diagnostic ? null : parse(target);
                    } catch (Rejected e) {
                        listener.close();
                        reply(client, false);
                        throw e;
                    } catch (IOException | IllegalArgumentException malformed) {
                        observe(2);
                        reply(client, false);
                        continue;
                    }
                    if (exchange == null) {
                        observe(2);
                        reply(client, false);
                        continue;
                    }
                    remaining(deadline);
                    if (listener.isClosed()) throw new SocketException();
                    listener.close();
                    reply(client, true);
                    return exchange;
                } finally { active = null; }
            }
            throw new SocketException();
        } finally {
            close();
        }
    }

    private Exchange parse(String target) throws IOException {
        if (!target.startsWith(PATH + "?") || target.contains("#")) {
            observe(3);
            return null;
        }
        observe(4);
        Map<String,String> params = new HashMap<>();
        for (String pair : target.substring(PATH.length()+1).split("&")) {
            int p = pair.indexOf('=');
            if (p < 1) return null;
            String key = URLDecoder.decode(pair.substring(0,p), "UTF-8");
            String value = URLDecoder.decode(pair.substring(p+1), "UTF-8");
            if (params.put(key, value) != null) return null;
        }
        if (!state.equals(params.get("state"))) {
            if (params.containsKey("state")) observe(5);
            return null;
        }
        if (params.containsKey("error"))
            throw new Rejected("access_denied".equals(params.get("error")));
        String id = params.getOrDefault("client_id", registered);
        String code = params.get("code");
        if (!validId(id) || (registered != null && !registered.equals(id))
                || code == null || !code.matches("[!-~]+")
                || (params.containsKey("iss") && !"https://auth.openai.com".equals(params.get("iss"))))
            throw new Rejected(false);
        return new Exchange(this, id, code);
    }

    private static boolean validId(String id) {
        return id != null && !INITIAL.equals(id) && id.matches("[A-Za-z0-9._~-]{1,512}");
    }

    private static int remaining(long end) throws SocketTimeoutException {
        long left = end - System.nanoTime();
        if (left <= 0) throw new SocketTimeoutException();
        return 1 + (int)TimeUnit.NANOSECONDS.toMillis(left);
    }

    private String readRequest(Socket client) throws IOException {
        long end = System.nanoTime() + TimeUnit.SECONDS.toNanos(2);
        InputStream input = new BufferedInputStream(client.getInputStream());
        StringBuilder headers = new StringBuilder();
        while (headers.length() < 32768) {
            if (headers.length() % 256 == 0 || input.available() == 0)
                client.setSoTimeout(Math.min(remaining(end), remaining(deadline)));
            int c = input.read();
            if (c < 0 || c > 126 || (c < 32 && c != 10 && c != 13)) throw new IOException();
            headers.append((char)c);
            int size = headers.length();
            if (c != 10 || size < 4 || !headers.substring(size-4).equals("\r\n\r\n")) continue;
            String[] lines = headers.toString().split("\r\n");
            if (!lines[0].matches("GET [!-~]+ HTTP/1\\.[01]")) throw new IOException();
            boolean host = false;
            for (int i=1; i<lines.length; i++) {
                int colon = lines[i].indexOf(':');
                if (colon < 1 || !lines[i].substring(0,colon).matches("[A-Za-z0-9_-]+"))
                    throw new IOException();
                if (lines[i].regionMatches(true,0,"host:",0,5)) {
                    if (host || !authority.equals(lines[i].substring(colon+1).trim())) throw new IOException();
                    host = true;
                }
            }
            if (!host) throw new IOException();
            return lines[0].split(" ")[1];
        }
        throw new IOException();
    }

    private static void reply(Socket client, boolean ok) {
        reply(client,ok,false);
    }

    private static void reply(Socket client, boolean ok, boolean diagnostic) {
        try { client.getOutputStream().write(ReturnPage.response(ok,diagnostic)); }
        catch (IOException ignored) { /* Browser disconnected. */ }
    }

    private static String form(String... pairs) throws UnsupportedEncodingException {
        StringJoiner result = new StringJoiner("&");
        for (int i=0; i<pairs.length; i+=2)
            result.add(pairs[i] + "=" + URLEncoder.encode(pairs[i+1], "UTF-8"));
        return result.toString();
    }

    private static String random() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String challenge(String verifier) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
        } catch (NoSuchAlgorithmException impossible) { throw new AssertionError(impossible); }
    }
}
