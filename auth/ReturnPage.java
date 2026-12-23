package app.calsnap.auth;

import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.Base64;

/** Static content only. No account data, URL parameters or external requests. */
final class ReturnPage {
    private static final String CLEAN = "history.replaceState(null,'','/done')";
    private static final String STYLE =
        "*{box-sizing:border-box}body{margin:0;color:#faf9ff;background:#211f2e;font:16px/1.5 system-ui,sans-serif;"
        +"min-height:100vh;min-height:100svh;display:grid;place-items:center;padding:24px 18px}"
        +"main{width:min(100%,410px);text-align:center}header{font-weight:750;font-size:26px;letter-spacing:-1px;margin-bottom:26px}"
        +"span{color:#b2a1ff}section{border-radius:26px;background:#302d42;padding:34px 22px 30px}"
        +"svg{display:block;width:68px;height:68px;margin:0 auto 22px;background:#8165f6;border-radius:22px;padding:15px}"
        +"h1{font-size:24px;line-height:1.2;letter-spacing:-.6px;margin:0 0 14px}"
        +"p{margin:0;color:#cbc7dc}footer{margin-top:24px;color:#ada7c1;font-size:14px}";
    private static String hash(String source) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(source.getBytes(StandardCharsets.UTF_8));
            return "'sha256-"+Base64.getEncoder().encodeToString(digest)+"'";
        } catch (NoSuchAlgorithmException e) { throw new AssertionError(e); }
    }

    static byte[] response(boolean accepted, boolean probe) {
        String title = !accepted ? "Вход не завершён" : probe ? "Связь работает" : "Ответ получен";
        String message = !accepted ? "Вернитесь в CalSnap и начните вход заново." :
            probe ? "Браузер связался с CalSnap. Вернитесь в приложение, чтобы войти." :
            "Вернитесь в CalSnap, чтобы увидеть результат подключения ChatGPT.";
        String icon = accepted ? "M5 12l5 5 9-10" : "M6 6l12 12M6 18L18 6";
        String page = "<!doctype html><html lang=ru><head><meta charset=utf-8>"
            +"<meta name=viewport content='width=device-width,initial-scale=1'>"
            +"<meta name=theme-color content='#211f2e'><title>CalSnap · "+title+"</title>"
            +"<script>"+CLEAN+"</script><style>"+STYLE+"</style></head>"
            +"<body><main><header>Cal<span>Snap</span></header><section>"
            +"<svg viewBox='0 0 24 24' aria-hidden=true><path fill='none' stroke='white' stroke-width='2.6' "
            +"stroke-linecap='round' stroke-linejoin='round' d='"+icon+"'/></svg>"
            +"<h1>"+title+"</h1><p>"+message+"</p></section>"
            +"<footer>Эту вкладку можно закрыть</footer></main></body></html>";
        String headers = "HTTP/1.1 "+(accepted ? "200 OK" : "400 Bad Request")
            +"\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close"
            +"\r\nX-Content-Type-Options: nosniff\r\nX-Frame-Options: DENY"
            +"\r\nContent-Security-Policy: default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; "
            +"script-src "+hash(CLEAN)+"; style-src "+hash(STYLE)
            +"\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: "
            +page.getBytes(StandardCharsets.UTF_8).length+"\r\n\r\n";
        return (headers+page).getBytes(StandardCharsets.UTF_8);
    }
}
