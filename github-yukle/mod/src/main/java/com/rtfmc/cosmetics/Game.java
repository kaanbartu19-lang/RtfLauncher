package com.rtfmc.cosmetics;

import com.google.gson.JsonObject;
import net.minecraft.client.Minecraft;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.function.Consumer;

/** RTF sunucusunun oyun içi uç noktaları (/api/game/...) için küçük yardımcı. */
public final class Game {
    private Game() {}
    public static String key() { return System.getProperty("rtf.key", ""); }
    public static String me() { var u = Minecraft.getInstance().getUser(); return u == null ? "" : u.getName(); }
    private static String auth() { return "name=" + URLEncoder.encode(me(), StandardCharsets.UTF_8) + "&key=" + URLEncoder.encode(key(), StandardCharsets.UTF_8); }

    /** GET /api/game/<op>?...  — yanıt ana iş parçacığında değil, doğrudan çağrılır. */
    public static void get(String op, String query, Consumer<String> ok) { get(op, query, ok, null); }
    public static void get(String op, String query, Consumer<String> ok, Consumer<String> fail) {
        if (key().isEmpty()) { if (fail != null) fail.accept("Oyunu RTFLauncher'dan başlatmalısın."); return; }
        String url = Cosmetics.base() + "/api/game/" + op + "?" + auth() + (query == null || query.isEmpty() ? "" : "&" + query);
        Cosmetics.http().sendAsync(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(6)).GET().build(), HttpResponse.BodyHandlers.ofString())
                .whenComplete((res, err) -> {
                    if (err == null && res.statusCode() == 200) ok.accept(res.body());
                    else if (fail != null) fail.accept(err != null ? "Launcher'a ulaşılamadı." : errorText(res.body()));
                });
    }
    public static void post(String op, JsonObject body, Consumer<String> ok, Consumer<String> fail) {
        if (key().isEmpty()) { if (fail != null) fail.accept("Oyunu RTFLauncher'dan başlatmalısın."); return; }
        body.addProperty("name", me()); body.addProperty("key", key());
        HttpRequest req = HttpRequest.newBuilder(URI.create(Cosmetics.base() + "/api/game/" + op)).timeout(Duration.ofSeconds(6))
                .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(body.toString())).build();
        Cosmetics.http().sendAsync(req, HttpResponse.BodyHandlers.ofString()).whenComplete((res, err) -> {
            if (err == null && res.statusCode() == 200) { if (ok != null) ok.accept(res.body()); }
            else if (fail != null) fail.accept(err != null ? "Launcher'a ulaşılamadı." : errorText(res.body()));
        });
    }
    private static String errorText(String body) {
        try { return com.google.gson.JsonParser.parseString(body).getAsJsonObject().get("error").getAsString(); } catch (Exception e) { return "Bir hata oluştu."; }
    }
}
