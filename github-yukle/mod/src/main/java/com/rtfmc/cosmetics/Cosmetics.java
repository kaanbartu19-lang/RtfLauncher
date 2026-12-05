package com.rtfmc.cosmetics;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.mojang.blaze3d.platform.NativeImage;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.texture.DynamicTexture;
import net.minecraft.core.ClientAsset;
import net.minecraft.resources.Identifier;
import net.minecraft.world.entity.player.PlayerModelType;
import net.minecraft.world.entity.player.PlayerSkin;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/** Oyuncuların takılı kozmetiklerini RTF sunucusundan çeker ve dokuları hazırlar. */
public final class Cosmetics {
    private Cosmetics() {}

    public record Item(String id, String v, int color, boolean img) {}

    private static final class Entry {
        volatile Map<String, Item> items = Map.of();
        volatile boolean rtf;
        volatile String skinV;
        volatile boolean slim;
        volatile long fetched;
        volatile boolean loading;
    }

    public static final String NS = "rtfcos";
    private static final long REFRESH_MS = 45_000;
    private static final Map<String, Entry> PLAYERS = new ConcurrentHashMap<>();
    private static final Map<String, Identifier> TEXTURES = new ConcurrentHashMap<>();
    private static final Set<String> PENDING = ConcurrentHashMap.newKeySet();
    private static final HttpClient HTTP = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(4)).build();

    public static String base() {
        String b = System.getProperty("rtf.server", "http://127.0.0.1:8787");
        return b.endsWith("/") ? b.substring(0, b.length() - 1) : b;
    }

    /** Oyuncunun takılı kozmetikleri (gerekirse arka planda yeniler). */
    public static Map<String, Item> of(String name) {
        if (name == null || name.isEmpty()) return Map.of();
        Entry e = PLAYERS.computeIfAbsent(name.toLowerCase(Locale.ROOT), k -> new Entry());
        long now = System.currentTimeMillis();
        if (!e.loading && now - e.fetched > REFRESH_MS) fetch(name, e);
        return e.items;
    }

    /** Bu oyuncu RTFLauncher kullanıcısı mı? */
    public static boolean isRtf(String name) {
        if (name == null) return false;
        of(name);
        Entry e = PLAYERS.get(name.toLowerCase(Locale.ROOT));
        return e != null && e.rtf;
    }

    // ---- gardıropta takmadan önizleme (yalnızca kendi karakterin) ----
    private static final Map<String, Item> PREVIEW = new ConcurrentHashMap<>();
    public static void preview(String type, Item it) { if (it == null) PREVIEW.remove(type); else PREVIEW.put(type, it); }
    public static void clearPreview() { PREVIEW.clear(); }
    public static Map<String, Item> withPreview(String name, Map<String, Item> items) {
        if (PREVIEW.isEmpty() || name == null) return items;
        var u = net.minecraft.client.Minecraft.getInstance().getUser();
        if (u == null || !u.getName().equalsIgnoreCase(name)) return items;
        Map<String, Item> m = new HashMap<>(items);
        PREVIEW.forEach((k, v) -> { m.put(k, v); if (k.equals("cape")) m.remove("wings"); if (k.equals("wings")) m.remove("cape"); });
        return m;
    }

    // ---- emote'lar ----
    public record Emote(String id, long until) {}
    private static final Map<String, Emote> EMOTES = new ConcurrentHashMap<>();
    private static volatile long lastEmotePoll;
    public static Emote emote(String name) {
        if (name == null) return null;
        Emote e = EMOTES.get(name.toLowerCase(Locale.ROOT));
        return e != null && e.until() > System.currentTimeMillis() ? e : null;
    }
    public static void setLocalEmote(String name, String id, long until) { EMOTES.put(name.toLowerCase(Locale.ROOT), new Emote(id, until)); }
    /** Görünen RTF oyuncularının emote'larını toplu çeker. */
    public static void pollEmotes(java.util.Collection<String> names) {
        long now = System.currentTimeMillis();
        if (now - lastEmotePoll < 1500 || names.isEmpty() || Game.key().isEmpty()) return;
        lastEmotePoll = now;
        String list = String.join(",", names);
        Game.get("emotes", "names=" + URLEncoder.encode(list, StandardCharsets.UTF_8), body -> {
            try {
                JsonObject o = JsonParser.parseString(body).getAsJsonObject();
                for (String n : names) {
                    String k = n.toLowerCase(Locale.ROOT);
                    if (o.has(k)) { JsonObject x = o.getAsJsonObject(k); EMOTES.put(k, new Emote(x.get("id").getAsString(), x.get("until").getAsLong())); }
                }
            } catch (Exception ignored) {}
        });
    }

    /** Oyuncunun kozmetiklerini hemen yeniden çeker (takıp çıkarınca). */
    public static void refresh(String name) {
        if (name == null) return;
        Entry e = PLAYERS.computeIfAbsent(name.toLowerCase(Locale.ROOT), k -> new Entry());
        fetch(name, e);
    }

    static HttpClient http() { return HTTP; }

    private static void fetch(String name, Entry e) {
        e.loading = true;
        HttpRequest req = HttpRequest.newBuilder(URI.create(base() + "/api/cosmetics/" + URLEncoder.encode(name, StandardCharsets.UTF_8) + "?v=2"))
                .timeout(Duration.ofSeconds(6)).GET().build();
        HTTP.sendAsync(req, HttpResponse.BodyHandlers.ofString()).whenComplete((res, err) -> {
            try {
                if (err == null && res.statusCode() == 200) {
                    JsonObject o = JsonParser.parseString(res.body()).getAsJsonObject();
                    Map<String, Item> m = new HashMap<>();
                    boolean rtf = false; String skinV = null; boolean slim = false;
                    for (Map.Entry<String, JsonElement> en : o.entrySet()) {
                        if (!en.getValue().isJsonObject()) continue;
                        JsonObject it = en.getValue().getAsJsonObject();
                        if (en.getKey().equals("_")) {
                            rtf = it.has("rtf") && it.get("rtf").getAsBoolean();
                            if (it.has("skin") && it.get("skin").isJsonObject()) { JsonObject sk = it.getAsJsonObject("skin"); skinV = sk.get("v").getAsString(); slim = sk.has("slim") && sk.get("slim").getAsBoolean(); }
                            continue;
                        }
                        int color = 0xFF7A1A;
                        if (it.has("color") && !it.get("color").isJsonNull()) {
                            try { color = Integer.parseInt(it.get("color").getAsString().replace("#", ""), 16); } catch (Exception ignored) {}
                        }
                        m.put(en.getKey(), new Item(it.get("id").getAsString(), it.has("v") ? it.get("v").getAsString() : "1", color,
                                it.has("img") && it.get("img").getAsBoolean()));
                    }
                    if (!m.equals(e.items)) RtfCosmetics.LOG.info("{} kozmetikleri: {}", name, m.keySet());
                    e.items = m; e.rtf = rtf; e.skinV = skinV; e.slim = slim;
                } else if (err != null) {
                    RtfCosmetics.LOG.warn("Kozmetik sunucusuna ulasilamadi ({}): {}", base(), err.toString());
                } else {
                    RtfCosmetics.LOG.warn("Kozmetik sunucusu {} dondu", res.statusCode());
                }
            } catch (Exception ex) {
                RtfCosmetics.LOG.warn("Kozmetik okunamadi: {}", ex.toString());
            } finally {
                e.fetched = System.currentTimeMillis();
                e.loading = false;
            }
        });
    }

    private static String safe(String s) {
        return s.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9._-]", "_");
    }

    /** Kozmetiğin dokusu; henüz hazır değilse indirmeyi başlatır ve null döner. */
    public static Identifier texture(String type, Item it) {
        if (it == null || !it.img()) return null;
        String key = safe(it.id()) + "_" + safe(it.v());
        Identifier id = TEXTURES.get(key);
        if (id != null) return id;
        if (PENDING.add(key)) {
            HttpRequest req = HttpRequest.newBuilder(URI.create(base() + "/api/img/" + URLEncoder.encode(it.id(), StandardCharsets.UTF_8) + ".png"))
                    .timeout(Duration.ofSeconds(10)).GET().build();
            HTTP.sendAsync(req, HttpResponse.BodyHandlers.ofByteArray()).whenComplete((res, err) -> {
                if (err != null || res.statusCode() != 200) {
                    RtfCosmetics.LOG.warn("Kozmetik resmi indirilemedi {}: {}", it.id(), err != null ? err.toString() : res.statusCode());
                    PENDING.remove(key); return;
                }
                byte[] bytes = res.body();
                Minecraft.getInstance().execute(() -> {
                    try {
                        NativeImage img = NativeImage.read(bytes);
                        if (type.equals("hat") && img.getWidth() == img.getHeight() * 2) img = pad(img);
                        Identifier tid = Identifier.fromNamespaceAndPath(NS, type + "/" + key);
                        Minecraft.getInstance().getTextureManager().register(tid, new DynamicTexture(() -> "rtf " + key, img));
                        TEXTURES.put(key, tid);
                        RtfCosmetics.LOG.info("Kozmetik hazir: {} ({}x{})", tid, img.getWidth(), img.getHeight());
                    } catch (Exception ex) {
                        RtfCosmetics.LOG.warn("Kozmetik dokusu yuklenemedi: {}", ex.toString());
                    }
                });
            });
        }
        return null;
    }

    /** RTF skini (launcher'dan yüklenen); hazır değilse indirmeyi başlatır ve null döner. */
    private static Identifier skinTexture(String name, String v) {
        String key = "skin_" + safe(name) + "_" + safe(v);
        Identifier id = TEXTURES.get(key);
        if (id != null) return id;
        if (PENDING.add(key)) {
            HttpRequest req = HttpRequest.newBuilder(URI.create(base() + "/api/skin/" + URLEncoder.encode(name, StandardCharsets.UTF_8) + ".png?v=" + v))
                    .timeout(Duration.ofSeconds(10)).GET().build();
            HTTP.sendAsync(req, HttpResponse.BodyHandlers.ofByteArray()).whenComplete((res, err) -> {
                if (err != null || res.statusCode() != 200) { PENDING.remove(key); return; }
                byte[] bytes = res.body();
                Minecraft.getInstance().execute(() -> {
                    try {
                        NativeImage img = NativeImage.read(bytes);
                        Identifier tid = Identifier.fromNamespaceAndPath(NS, "skin/" + key);
                        Minecraft.getInstance().getTextureManager().register(tid, new DynamicTexture(() -> "rtf " + key, img));
                        TEXTURES.put(key, tid);
                        RtfCosmetics.LOG.info("RTF skini hazir: {}", name);
                    } catch (Exception ex) { RtfCosmetics.LOG.warn("Skin yuklenemedi: {}", ex.toString()); }
                });
            });
        }
        return null;
    }

    private static NativeImage pad(NativeImage src) {
        NativeImage out = new NativeImage(src.getWidth(), src.getWidth(), true);
        for (int y = 0; y < src.getHeight(); y++)
            for (int x = 0; x < src.getWidth(); x++) out.setPixel(x, y, src.getPixel(x, y));
        src.close();
        return out;
    }

    /** Oyuncunun görünümüne pelerin / kanat dokusunu uygular. */
    public static PlayerSkin apply(String name, PlayerSkin skin) {
        Map<String, Item> items = withPreview(name, of(name));
        Entry e = name == null ? null : PLAYERS.get(name.toLowerCase(Locale.ROOT));
        ClientAsset.Texture body = skin.body(), cape = skin.cape(), elytra = skin.elytra();
        PlayerModelType model = skin.model();
        boolean changed = false;
        if (e != null && e.skinV != null) {
            Identifier s = skinTexture(name, e.skinV);
            if (s != null) { body = new ClientAsset.ResourceTexture(s, s); model = e.slim ? PlayerModelType.SLIM : PlayerModelType.WIDE; changed = true; }
        }
        Identifier c = texture("cape", items.get("cape"));
        Identifier w = texture("wings", items.get("wings"));
        if (c != null) { cape = new ClientAsset.ResourceTexture(c, c); changed = true; }
        if (w != null) { elytra = new ClientAsset.ResourceTexture(w, w); changed = true; }
        if (!changed) return skin;
        return new PlayerSkin(body, cape, elytra, model, skin.secure());
    }
}
