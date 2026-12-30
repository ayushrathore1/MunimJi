package com.munimji.desktop;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.json.JSONObject;
import java.awt.Desktop;
import java.io.IOException;
import java.net.*;
import java.nio.channels.FileChannel;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;
import static java.nio.charset.StandardCharsets.UTF_8;

/** The private UI and ledger share one loopback origin for the life of this process. */
public final class Launcher {
    private final Path web;
    private final Path file;
    private final String token = UUID.randomUUID().toString() + UUID.randomUUID();
    private final String host;
    private final String origin;
    private Vault vault;
    private long lastUse;

    Launcher(Path web, Path file, int port) {
        this.web = web;
        this.file = file;
        host = "127.0.0.1:" + port;
        origin = "http://" + host;
    }

    private synchronized void lock() {
        if (vault != null) vault.close();
        vault = null;
    }

    private synchronized void expire() {
        if (vault != null && System.nanoTime() - lastUse >= TimeUnit.MINUTES.toNanos(10)) lock();
    }

    private synchronized JSONObject command(String action, JSONObject data) {
        expire();
        if ("lock".equals(action)) lock();
        if ("lock".equals(action) || "status".equals(action))
            return new JSONObject().put("exists", Files.exists(file)).put("open", vault != null);
        lastUse = System.nanoTime();
        if ("unlock".equals(action) && vault == null) {
            String key = data.getString("key");
            if (!Files.exists(file) && (key.length() < 12 || !key.equals(data.optString("repeat"))))
                return new JSONObject().put("error","PASSWORD");
            try {
                vault = new Vault(file, key.toCharArray());
            } catch (Exception failure) {
                return new JSONObject().put("error","CANNOT_OPEN");
            }
            action = "state";
        }
        if (vault == null) return new JSONObject().put("error","LOCKED");
        return vault.call(action,data);
    }

    private void handle(HttpExchange x) throws IOException {
        try (x) {
            var h = x.getRequestHeaders();
            var out = x.getResponseHeaders();
            out.set("Cache-Control","no-store");
            out.set("X-Content-Type-Options","nosniff");
            out.set("Referrer-Policy","no-referrer");
            out.set("Content-Security-Policy","default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
            String path = x.getRequestURI().getPath();
            if (!host.equals(h.getFirst("Host"))) { x.sendResponseHeaders(403,-1); return; }
            if (path.startsWith("/api/")) {
                String contentType = h.getFirst("Content-Type");
                if (!"POST".equals(x.getRequestMethod()) || !origin.equals(h.getFirst("Origin"))
                        || !token.equals(h.getFirst("X-Munim"))
                        || contentType == null
                        || !contentType.toLowerCase(Locale.ROOT).startsWith("application/json")) {
                    x.sendResponseHeaders(403,-1);
                    return;
                }
                byte[] body = x.getRequestBody().readNBytes(16385);
                if (body.length > 16384) { x.sendResponseHeaders(413,-1); return; }
                JSONObject result;
                try {
                    result = command(path.substring(5),new JSONObject(new String(body,UTF_8)));
                } catch (Exception e) {
                    result = new JSONObject().put("error","INVALID_INPUT");
                }
                byte[] bytes = result.toString().getBytes(UTF_8);
                out.set("Content-Type","application/json; charset=utf-8");
                x.sendResponseHeaders(200,bytes.length);
                x.getResponseBody().write(bytes);
                return;
            }
            if (path.equals("/")) path = "/index.html";
            if (!"GET".equals(x.getRequestMethod()) || !path.matches("/(?:voice/|spelling/)?[a-zA-Z0-9_.-]+")) {
                x.sendResponseHeaders(404,-1);
                return;
            }
            var asset = web.resolve(path.substring(1)).normalize();
            if (!asset.startsWith(web) || !Files.isRegularFile(asset)) { x.sendResponseHeaders(404,-1); return; }
            out.set("Content-Type",switch(path.substring(path.lastIndexOf('.')+1)) {
                case "mjs","js" -> "text/javascript";
                case "html" -> "text/html; charset=utf-8";
                case "css" -> "text/css";
                case "wasm" -> "application/wasm";
                case "woff2" -> "font/woff2";
                case "txt" -> "text/plain; charset=utf-8";
                default -> "application/octet-stream";
            });
            if (path.equals("/voice/recognizer.js"))
                out.set("Content-Security-Policy","default-src 'none'; script-src 'unsafe-eval'; connect-src 'self' data:");
            if (path.equals("/index.html")) {
                var page = Files.readString(asset).replace("<head>","<head><meta name=\"munimji-local\" content=\"1\">")
                    .replace("Shop preview","Private khata").getBytes(UTF_8);
                x.sendResponseHeaders(200,page.length);
                x.getResponseBody().write(page);
            } else {
                x.sendResponseHeaders(200,Files.size(asset));
                Files.copy(asset,x.getResponseBody());
            }
        }
    }

    public static void main(String[] args) throws Exception {
        Path home = Path.of(Launcher.class.getProtectionDomain().getCodeSource().getLocation().toURI()).getParent().getParent();
        Path web = home.resolve("web");
        if (!Files.isRegularFile(web.resolve("index.html"))) throw new IOException("Extract the entire MunimJi folder first.");
        Path file = Path.of(System.getProperty("munim.data",System.getProperty("user.home") + "/.munimji/shop.db")).toAbsolutePath();
        Files.createDirectories(file.getParent());
        var owner = FileChannel.open(file.resolveSibling("shop.lock"),StandardOpenOption.CREATE,StandardOpenOption.WRITE);
        var lease = owner.tryLock();
        if (lease == null) throw new IOException("This khata is already open. Check your other MunimJi window.");
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1",0),16);
        var app = new Launcher(web,file,server.getAddress().getPort());
        var executor = Executors.newSingleThreadScheduledExecutor();
        server.setExecutor(executor);
        server.createContext("/",app::handle);
        executor.scheduleAtFixedRate(app::expire,1,1,TimeUnit.MINUTES);
        Runtime.getRuntime().addShutdownHook(new Thread(()->{
            server.stop(1);
            executor.shutdownNow();
            app.lock();
            try { lease.close(); owner.close(); } catch (IOException ignored) {}
        }));
        server.start();
        var url = URI.create(app.origin + "/#" + app.token);
        System.out.println("MunimJi private khata | Keep this window open. Ctrl+C to exit.");
        System.out.println("Private link for this computer only. Do not share it or screenshots.");
        System.out.println(url);
        if (!Boolean.getBoolean("munim.noBrowser") && Desktop.isDesktopSupported()) {
            try { Desktop.getDesktop().browse(url); }
            catch (Exception e) { System.out.println("Open the private link above in Chrome."); }
        }
    }
}
