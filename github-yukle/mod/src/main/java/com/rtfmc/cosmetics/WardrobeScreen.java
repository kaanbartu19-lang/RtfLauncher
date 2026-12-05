package com.rtfmc.cosmetics;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.inventory.InventoryScreen;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.minecraft.util.Mth;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Oyun içi gardırop — launcher'daki Kozmetik sayfasıyla aynı düzen. */
public class WardrobeScreen extends Screen {
    private record Owned(String id, String type, String name, String rarity, String v, int color, boolean img, int price) {
        Cosmetics.Item item() { return new Cosmetics.Item(id, v, color, img); }
    }
    private record Hit(int x, int y, int w, int h, Runnable action) {
        boolean in(double mx, double my) { return mx >= x && mx < x + w && my >= y && my < y + h; }
    }

    // launcher renkleri
    private static final int BG = 0xE6131418, PANEL = 0xFF1D1F24, BORDER = 0xFF2C2F36, ITEM = 0xFF262931, ITEM_HOVER = 0xFF2A2E37,
            TEXT = 0xFFE6E9EE, MUTED = 0xFF9AA3AD, GREEN = 0xFF1BD96A, BLUE = 0xFF2563EB, BLUE_H = 0xFF3B76F0;
    private static final Map<String, Integer> RARITY = Map.of("common", 0xFF9AA3AD, "rare", 0xFF3E9BFF, "epic", 0xFFB05CFF, "legendary", 0xFFFFAA2B);
    private static final Map<String, String> RARITY_TR = Map.of("common", "Sıradan", "rare", "Nadir", "epic", "Destansı", "legendary", "Efsanevi");
    private static final String[][] NAV = { {"owned", "Sahip olduklarım"}, {"shop", "Mağaza"}, {"cape", "Pelerin"}, {"wings", "Kanat"}, {"hat", "Şapka"}, {"aura", "Aura"}, {"emote", "Emote"}, {"hud", "Ekran ayarları"} };
    private static final String[][] EMOTES = { {"wave", "El salla", "👋"}, {"dance", "Dans", "💃"}, {"salute", "Selam ver", "🫡"}, {"clap", "Alkışla", "👏"}, {"cheer", "Sevin", "🙌"}, {"facepalm", "Facepalm", "🤦"} };
    private static final Map<String, String> TYPE_TR = Map.of("cape", "Pelerin", "wings", "Kanat", "hat", "Şapka", "aura", "Aura");
    private static String nav = "owned";

    private final Screen parent;
    private final List<Owned> owned = new ArrayList<>();
    private final List<Owned> shop = new ArrayList<>();
    private boolean shopLoaded;
    private final Map<String, String> equipped = new HashMap<>();
    private final List<Hit> hits = new ArrayList<>();
    private String status = "Yükleniyor…";
    private String selected;
    private int rc = -1;
    private boolean busy;
    private double scroll;
    private int gridTop, gridBottom, gridLeft, gridRight, contentH;

    public WardrobeScreen(Screen parent) { super(Component.literal("Kozmetik")); this.parent = parent; }

    private static String key() { return System.getProperty("rtf.key", ""); }
    private static String me() { var u = Minecraft.getInstance().getUser(); return u == null ? "" : u.getName(); }

    @Override protected void init() { if (status != null && status.startsWith("Yükleniyor")) load(); }
    @Override public void onClose() { Cosmetics.clearPreview(); minecraft.setScreen(parent); }
    @Override public boolean isPauseScreen() { return true; }

    // ---------- çizim yardımcıları ----------
    private static void round(GuiGraphics g, int x, int y, int w, int h, int c) {
        if (w < 4 || h < 4) { g.fill(x, y, x + w, y + h, c); return; }
        g.fill(x + 2, y, x + w - 2, y + h, c);
        g.fill(x, y + 2, x + 2, y + h - 2, c);
        g.fill(x + w - 2, y + 2, x + w, y + h - 2, c);
        g.fill(x + 1, y + 1, x + 2, y + 2, c); g.fill(x + w - 2, y + 1, x + w - 1, y + 2, c);
        g.fill(x + 1, y + h - 2, x + 2, y + h - 1, c); g.fill(x + w - 2, y + h - 2, x + w - 1, y + h - 1, c);
    }
    private static void card(GuiGraphics g, int x, int y, int w, int h, int fill, int border) {
        round(g, x, y, w, h, border);
        round(g, x + 1, y + 1, w - 2, h - 2, fill);
    }
    private String fit(String s, int w) {
        if (font.width(s) <= w) return s;
        while (s.length() > 1 && font.width(s + "…") > w) s = s.substring(0, s.length() - 1);
        return s + "…";
    }
    private List<Owned> visible() {
        if (nav.equals("shop")) return shop.stream().filter(o -> owned.stream().noneMatch(x -> x.id().equals(o.id()))).toList();
        return owned.stream().filter(o -> nav.equals("owned") || o.type().equals(nav)).toList();
    }
    private void select(Owned o) {
        selected = o.id();
        Cosmetics.clearPreview();
        Cosmetics.preview(o.type(), o.item()); // takmadan önce karakterde göster
    }
    private void loadShop() {
        if (shopLoaded) return; shopLoaded = true;
        Game.get("shop", "", body -> minecraft.execute(() -> {
            try {
                JsonObject o = JsonParser.parseString(body).getAsJsonObject(); shop.clear();
                for (JsonElement e : o.getAsJsonArray("items")) shop.add(parse(e.getAsJsonObject()));
                rc = o.get("rc").getAsInt();
            } catch (Exception ex) { status = "Mağaza okunamadı."; }
        }), err -> minecraft.execute(() -> status = err));
    }
    private static Owned parse(JsonObject it) {
        int color = 0xFF7A1A;
        if (it.has("color") && !it.get("color").isJsonNull()) try { color = Integer.parseInt(it.get("color").getAsString().replace("#", ""), 16); } catch (Exception ignored) {}
        return new Owned(it.get("id").getAsString(), it.get("type").getAsString(), it.get("name").getAsString(),
                it.has("rarity") ? it.get("rarity").getAsString() : "common", it.has("v") ? it.get("v").getAsString() : "1",
                color, it.has("img") && it.get("img").getAsBoolean(), it.has("price") ? it.get("price").getAsInt() : 0);
    }

    @Override
    public void render(GuiGraphics g, int mx, int my, float pt) {
        hits.clear();
        g.fill(0, 0, width, height, BG);
        int m = 12, top = 32, bottom = height - 10;

        // başlık
        g.pose().pushMatrix(); g.pose().translate(m, 10); g.pose().scale(1.5F, 1.5F);
        g.drawString(font, "Kozmetik", 0, 0, 0xFFFFFFFF, false);
        g.pose().popMatrix();
        // kapat
        int cx = width - m - 16;
        boolean ch = mx >= cx && mx < cx + 16 && my >= 8 && my < 24;
        card(g, cx, 8, 16, 16, ch ? ITEM_HOVER : ITEM, BORDER);
        g.drawCenteredString(font, "✕", cx + 8, 12, TEXT);
        hits.add(new Hit(cx, 8, 16, 16, this::onClose));

        int navW = Math.max(96, Math.min(130, width / 6));
        int rightW = Math.max(130, Math.min(220, (int) (width * 0.3)));
        int midX = m + navW + 8, midW = width - m * 2 - navW - rightW - 16;
        int rightX = midX + midW + 8;

        // ---- sol menü ----
        card(g, m, top, navW, bottom - top, PANEL, BORDER);
        g.drawString(font, "Gardırop", m + 10, top + 9, TEXT, false);
        g.fill(m + 1, top + 25, m + navW - 1, top + 26, BORDER);
        int ny = top + 32;
        for (String[] n : NAV) {
            boolean on = nav.equals(n[0]), hov = mx >= m + 4 && mx < m + navW - 4 && my >= ny && my < ny + 18;
            if (n[0].equals("cape")) { g.drawString(font, "Kozmetikler", m + 10, ny + 4, MUTED, false); ny += 18; }
            if (on || hov) round(g, m + 4, ny, navW - 8, 18, on ? ITEM_HOVER : ITEM);
            int col = n[0].equals("owned") ? GREEN : (on ? 0xFFFFFFFF : 0xFFAEB5BF);
            g.drawString(font, (n[0].equals("owned") ? "" : "  ") + n[1], m + 10, ny + 5, col, false);
            final String k = n[0];
            hits.add(new Hit(m + 4, ny, navW - 8, 18, () -> { nav = k; scroll = 0; if (k.equals("shop")) loadShop(); }));
            if (n[0].equals("aura")) { ny += 22; g.fill(m + 8, ny - 4, m + navW - 8, ny - 3, BORDER); ny -= 2; }
            ny += 20;
        }

        // ---- orta: kozmetikler ----
        card(g, midX, top, midW, bottom - top, PANEL, BORDER);
        String title = switch (nav) { case "owned" -> "Sahip olduklarım"; case "shop" -> "Mağaza"; case "emote" -> "Emote"; case "hud" -> "Ekran ayarları"; default -> TYPE_TR.get(nav); };
        g.drawString(font, title, midX + 10, top + 9, TEXT, false);
        // sohbet düğmesi
        int sbw = font.width("Sohbet") + 16, sbx = midX + midW - sbw - 6 - (rc >= 0 ? font.width(rc + " RC") + 18 : 0);
        boolean sh = mx >= sbx && mx < sbx + sbw && my >= top + 4 && my < top + 20;
        card(g, sbx, top + 4, sbw, 16, sh ? ITEM_HOVER : ITEM, BORDER);
        g.drawString(font, "Sohbet", sbx + 8, top + 8, TEXT, false);
        hits.add(new Hit(sbx, top + 4, sbw, 16, () -> minecraft.setScreen(new SocialScreen(this))));
        if (rc >= 0) {
            String r = rc + " RC"; int rw = font.width(r) + 12;
            round(g, midX + midW - rw - 6, top + 4, rw, 16, BLUE);
            g.drawString(font, r, midX + midW - rw, top + 8, 0xFFFFFFFF, false);
        }
        g.fill(midX + 1, top + 25, midX + midW - 1, top + 26, BORDER);
        gridLeft = midX + 8; gridRight = midX + midW - 8; gridTop = top + 32; gridBottom = bottom - 6;
        if (nav.equals("emote") || nav.equals("hud")) { if (nav.equals("emote")) renderEmotes(g, mx, my); else renderHud(g, mx, my); renderRight(g, mx, my, rightX, rightW, top, bottom); super.render(g, mx, my, pt); return; }
        List<Owned> list = visible();
        int gap = 8, cols = Math.max(1, (gridRight - gridLeft + gap) / (70 + gap));
        int cw = (gridRight - gridLeft - gap * (cols - 1)) / cols, rowH = cw + 16;
        contentH = ((list.size() + cols - 1) / cols) * (rowH + gap);
        scroll = Mth.clamp(scroll, 0, Math.max(0, contentH - (gridBottom - gridTop)));
        g.enableScissor(gridLeft - 2, gridTop, gridRight + 2, gridBottom);
        for (int i = 0; i < list.size(); i++) {
            Owned o = list.get(i);
            int x = gridLeft + (i % cols) * (cw + gap), y = gridTop + (i / cols) * (rowH + gap) - (int) scroll;
            if (y + rowH < gridTop || y > gridBottom) continue;
            boolean sel = o.id().equals(selected), hov = mx >= x && mx < x + cw && my >= y && my < y + cw && my >= gridTop && my < gridBottom;
            card(g, x, y, cw, cw, hov ? ITEM_HOVER : ITEM, sel ? 0xFFE6E9EE : (hov ? 0xFF3A3F4B : ITEM));
            thumb(g, o, x, y, cw);
            g.fill(x + 1, y + cw - 3, x + cw - 1, y + cw - 1, RARITY.getOrDefault(o.rarity(), MUTED));
            if (nav.equals("shop")) { String pr = o.price() + " RC"; g.fill(x + 2, y + cw - 16, x + 6 + font.width(pr), y + cw - 4, 0xAA000000); g.drawString(font, pr, x + 4, y + cw - 14, 0xFFFFCF4A, false); }
            if (o.id().equals(equipped.get(o.type()))) {
                round(g, x + cw - 14, y + cw - 16, 11, 11, GREEN);
                g.drawString(font, "✔", x + cw - 12, y + cw - 14, 0xFF0B1A10, false);
            }
            g.drawString(font, fit(o.name(), cw), x, y + cw + 4, TEXT, false);
            if (my >= gridTop && my < gridBottom) hits.add(new Hit(x, y, cw, rowH, () -> select(o)));
        }
        g.disableScissor();
        String msg = status != null ? status : list.isEmpty() ? (nav.equals("shop") ? (shopLoaded ? "Mağazadaki her şey sende!" : "Yükleniyor…") : "Bu kategoride kozmetiğin yok. Mağaza sekmesinden alabilirsin.") : null;
        if (msg != null) {
            int ty = gridTop + 20;
            for (var line : font.split(Component.literal(msg), midW - 40)) { g.drawCenteredString(font, line, midX + midW / 2, ty, MUTED); ty += 11; }
        }

        renderRight(g, mx, my, rightX, rightW, top, bottom);
        super.render(g, mx, my, pt);
    }

    private void renderRight(GuiGraphics g, int mx, int my, int rightX, int rightW, int top, int bottom) {
        card(g, rightX, top, rightW, bottom - top, PANEL, BORDER);
        g.drawCenteredString(font, me(), rightX + rightW / 2, top + 9, TEXT);
        g.fill(rightX + 1, top + 25, rightX + rightW - 1, top + 26, BORDER);
        int infoH = 46, stageB = bottom - infoH;
        g.fill(rightX + 1, top + 26, rightX + rightW - 1, stageB, 0xFF191B20);
        if (minecraft.player != null) {
            int sh = stageB - top - 30;
            InventoryScreen.renderEntityInInventoryFollowsMouse(g, rightX + 2, top + 28, rightX + rightW - 2, stageB - 2,
                    Math.max(24, (int) (sh / 2.3)), 0.0625F, mx, my, minecraft.player);
        }
        g.fill(rightX + 1, stageB, rightX + rightW - 1, stageB + 1, BORDER);
        Owned s = owned.stream().filter(o -> o.id().equals(selected)).findFirst().orElse(null);
        Owned buy = s == null ? shop.stream().filter(o -> o.id().equals(selected)).findFirst().orElse(null) : null;
        if (buy != null) {
            String bt = busy ? "…" : "Satın al · " + buy.price() + " RC";
            int bw = font.width(bt) + 20, bx = rightX + rightW - bw - 8, by = stageB + 13;
            g.drawString(font, fit(buy.name(), bx - rightX - 18), rightX + 10, stageB + 11, 0xFFFFFFFF, false);
            g.drawString(font, RARITY_TR.getOrDefault(buy.rarity(), "") + " · " + TYPE_TR.get(buy.type()), rightX + 10, stageB + 25, RARITY.getOrDefault(buy.rarity(), MUTED), false);
            boolean bh = mx >= bx && mx < bx + bw && my >= by && my < by + 20; boolean can = rc < 0 || rc >= buy.price();
            round(g, bx, by, bw, 20, !can ? 0xFF3A3F4B : bh ? BLUE_H : BLUE);
            g.drawCenteredString(font, bt, bx + bw / 2, by + 6, can ? 0xFFFFFFFF : MUTED);
            if (!busy && can) hits.add(new Hit(bx, by, bw, 20, () -> purchase(buy)));
        } else if (s == null) {
            g.drawString(font, fit(nav.equals("emote") ? "Bir emote seç." : "Bir kozmetiğe tıkla.", rightW - 20), rightX + 10, stageB + 18, MUTED, false);
        } else {
            boolean on = s.id().equals(equipped.get(s.type()));
            String bt = busy ? "…" : on ? "Çıkar" : "Tak";
            int bw = font.width(bt) + 20, bx = rightX + rightW - bw - 8, by = stageB + 13;
            g.drawString(font, fit(s.name(), bx - rightX - 18), rightX + 10, stageB + 11, 0xFFFFFFFF, false);
            g.drawString(font, RARITY_TR.getOrDefault(s.rarity(), "") + " · " + TYPE_TR.get(s.type()), rightX + 10, stageB + 25, RARITY.getOrDefault(s.rarity(), MUTED), false);
            boolean bh = mx >= bx && mx < bx + bw && my >= by && my < by + 20;
            if (on) card(g, bx, by, bw, 20, bh ? ITEM_HOVER : ITEM, 0xFF333743); else round(g, bx, by, bw, 20, bh ? BLUE_H : BLUE);
            g.drawCenteredString(font, bt, bx + bw / 2, by + 6, 0xFFFFFFFF);
            if (!busy) hits.add(new Hit(bx, by, bw, 20, () -> equip(s.type(), on ? null : s.id())));
        }
    }

    private void renderEmotes(GuiGraphics g, int mx, int my) {
        int cols = 3, gap = 8, cw = (gridRight - gridLeft - gap * (cols - 1)) / cols, ch = 46;
        for (int i = 0; i < EMOTES.length; i++) {
            String[] e = EMOTES[i]; int x = gridLeft + (i % cols) * (cw + gap), y = gridTop + (i / cols) * (ch + gap);
            boolean hov = mx >= x && mx < x + cw && my >= y && my < y + ch;
            card(g, x, y, cw, ch, hov ? ITEM_HOVER : ITEM, hov ? 0xFF3A3F4B : ITEM);
            g.drawString(font, e[2], x + 10, y + 12, 0xFFFFFFFF, false);
            g.drawString(font, e[1], x + 28, y + 12, TEXT, false);
            g.drawString(font, "Herkes görür", x + 28, y + 26, MUTED, false);
            final String id = e[0];
            hits.add(new Hit(x, y, cw, ch, () -> doEmote(id)));
        }
        g.drawString(font, "Emote'u seçince karakterin birkaç saniye oynar; diğer RTFLauncher oyuncuları da görür.", gridLeft, gridTop + 2 * (ch + gap) + 6, MUTED, false);
    }
    private void doEmote(String id) {
        long until = System.currentTimeMillis() + (id.equals("dance") ? 6000 : 3500);
        Cosmetics.setLocalEmote(Game.me(), id, until);
        JsonObject b = new JsonObject(); b.addProperty("emote", id);
        Game.post("emote", b, null, err -> minecraft.execute(() -> status = err));
    }
    private void renderHud(GuiGraphics g, int mx, int my) {
        RtfConfig c = RtfConfig.get();
        Object[][] opts = { {"FPS göstergesi", c.hudFps}, {"Koordinatlar", c.hudCoords}, {"Yön", c.hudDirection}, {"CPS (tıklama/sn)", c.hudCps}, {"Saat", c.hudClock},
                {"İsim üstünde RTFMC rozeti", c.nameBadge}, {"Köşede bildirimler", c.toasts} };
        int y = gridTop;
        for (int i = 0; i < opts.length; i++) {
            boolean on = (Boolean) opts[i][1]; int x = gridLeft, w = gridRight - gridLeft;
            boolean hov = mx >= x && mx < x + w && my >= y && my < y + 22;
            round(g, x, y, w, 22, hov ? ITEM_HOVER : ITEM);
            g.drawString(font, (String) opts[i][0], x + 10, y + 7, TEXT, false);
            int sx = x + w - 34; round(g, sx, y + 5, 26, 12, on ? GREEN : 0xFF3A3F4B); g.fill(on ? sx + 15 : sx + 2, y + 7, on ? sx + 24 : sx + 11, y + 15, 0xFFFFFFFF);
            final int k = i;
            hits.add(new Hit(x, y, w, 22, () -> { switch (k) { case 0 -> c.hudFps = !c.hudFps; case 1 -> c.hudCoords = !c.hudCoords; case 2 -> c.hudDirection = !c.hudDirection; case 3 -> c.hudCps = !c.hudCps; case 4 -> c.hudClock = !c.hudClock; case 5 -> c.nameBadge = !c.nameBadge; default -> c.toasts = !c.toasts; } RtfConfig.save(); }));
            y += 26;
        }
        y += 6; g.drawString(font, "Göstergelerin yeri", gridLeft, y, MUTED, false); y += 12;
        String[][] corners = { {"tl", "Sol üst"}, {"tr", "Sağ üst"}, {"bl", "Sol alt"}, {"br", "Sağ alt"} };
        int x = gridLeft;
        for (String[] cn : corners) {
            int w = font.width(cn[1]) + 16; boolean on = c.hudCorner.equals(cn[0]);
            boolean hov = mx >= x && mx < x + w && my >= y && my < y + 18;
            card(g, x, y, w, 18, on ? 0xFF1F3B2A : hov ? ITEM_HOVER : ITEM, on ? GREEN : BORDER);
            g.drawString(font, cn[1], x + 8, y + 5, on ? GREEN : TEXT, false);
            final String id = cn[0]; hits.add(new Hit(x, y, w, 18, () -> { c.hudCorner = id; RtfConfig.save(); }));
            x += w + 6;
        }
    }
    private void purchase(Owned it) {
        busy = true;
        JsonObject b = new JsonObject(); b.addProperty("id", it.id());
        Game.post("buy", b, body -> minecraft.execute(() -> {
            busy = false; status = null; owned.add(it); equipped.put(it.type(), it.id()); selected = it.id();
            try { rc = JsonParser.parseString(body).getAsJsonObject().get("rc").getAsInt(); } catch (Exception ignored) {}
            Cosmetics.clearPreview(); Cosmetics.refresh(Game.me());
            Hud.toast("Satın alındı", it.name() + " gardırobuna eklendi ve takıldı.");
        }), err -> minecraft.execute(() -> { busy = false; status = err; }));
    }

    @Override
    public void renderBackground(GuiGraphics g, int mx, int my, float pt) { /* kendi arka planımızı çiziyoruz */ }

    private void thumb(GuiGraphics g, Owned o, int x, int y, int s) {
        int cx = x + s / 2, cy = y + s / 2;
        if (o.type().equals("aura")) {
            int c = 0xFF000000 | o.color();
            for (int i = 0; i < 10; i++) {
                double a = i * Math.PI / 5 + (System.currentTimeMillis() % 6000) / 6000.0 * Math.PI * 2;
                int px = cx + (int) (Math.cos(a) * s * 0.28), py = cy + (int) (Math.sin(a) * s * 0.28);
                g.fill(px - 2, py - 2, px + 2, py + 2, c);
            }
            return;
        }
        Identifier t = Cosmetics.texture(o.type(), o.item());
        if (t == null) { g.drawCenteredString(font, "…", cx, cy - 4, MUTED); return; }
        switch (o.type()) {
            case "cape" -> { int h = (int) (s * 0.78), w = h * 10 / 16; g.blit(t, cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, 1 / 64F, 11 / 64F, 1 / 32F, 17 / 32F); }
            case "wings" -> { int h = (int) (s * 0.78), w = h / 2; g.blit(t, cx - w, cy - h / 2, cx, cy + h / 2, 34 / 64F, 24 / 64F, 2 / 32F, 22 / 32F); g.blit(t, cx, cy - h / 2, cx + w, cy + h / 2, 24 / 64F, 34 / 64F, 2 / 32F, 22 / 32F); }
            case "hat" -> { int w = (int) (s * 0.6); g.blit(t, cx - w / 2, cy - w / 2, cx + w / 2, cy + w / 2, 40 / 64F, 48 / 64F, 8 / 64F, 16 / 64F); }
            default -> {}
        }
    }

    @Override
    public boolean mouseClicked(MouseButtonEvent e, boolean dbl) {
        if (e.button() == 0) {
            for (int i = hits.size() - 1; i >= 0; i--) if (hits.get(i).in(e.x(), e.y())) {
                minecraft.getSoundManager().play(net.minecraft.client.resources.sounds.SimpleSoundInstance.forUI(net.minecraft.sounds.SoundEvents.UI_BUTTON_CLICK, 1.0F));
                hits.get(i).action().run(); return true;
            }
        }
        return super.mouseClicked(e, dbl);
    }

    @Override
    public boolean mouseScrolled(double mx, double my, double dx, double dy) {
        if (mx >= gridLeft && mx <= gridRight && my >= gridTop && my <= gridBottom) { scroll -= dy * 24; return true; }
        return super.mouseScrolled(mx, my, dx, dy);
    }

    // ---------- sunucu ----------
    private void load() {
        if (key().isEmpty()) { status = "Gardırop için oyunu RTFLauncher'dan, hesabınla giriş yapmışken başlat."; return; }
        String url = Cosmetics.base() + "/api/wardrobe?name=" + URLEncoder.encode(me(), StandardCharsets.UTF_8) + "&key=" + URLEncoder.encode(key(), StandardCharsets.UTF_8);
        Cosmetics.http().sendAsync(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(6)).GET().build(), HttpResponse.BodyHandlers.ofString())
                .whenComplete((res, err) -> Minecraft.getInstance().execute(() -> {
                    if (err != null) { status = "Launcher'a ulaşılamadı. Launcher açık olmalı."; return; }
                    if (res.statusCode() == 403) { status = "Hesap doğrulanamadı. Launcher'da bir kez Sohbet'e girip oyunu yeniden başlat."; return; }
                    try {
                        JsonObject o = JsonParser.parseString(res.body()).getAsJsonObject();
                        owned.clear();
                        for (JsonElement e : o.getAsJsonArray("owned")) {
                            owned.add(parse(e.getAsJsonObject()));
                        }
                        readEquipped(o.getAsJsonObject("equipped"));
                        rc = o.has("rc") ? o.get("rc").getAsInt() : -1;
                        status = null;
                    } catch (Exception ex) { status = "Gardırop okunamadı."; }
                }));
    }

    private void readEquipped(JsonObject eq) {
        equipped.clear();
        if (eq == null) return;
        for (String t : TYPE_TR.keySet()) {
            JsonElement v = eq.get(t);
            equipped.put(t, v == null || v.isJsonNull() ? null : v.getAsString());
        }
    }

    private void equip(String slot, String id) {
        if (busy) return;
        busy = true;
        JsonObject body = new JsonObject();
        body.addProperty("name", me()); body.addProperty("key", key()); body.addProperty("slot", slot);
        if (id != null) body.addProperty("id", id);
        HttpRequest req = HttpRequest.newBuilder(URI.create(Cosmetics.base() + "/api/equip")).timeout(Duration.ofSeconds(6))
                .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(body.toString())).build();
        Cosmetics.http().sendAsync(req, HttpResponse.BodyHandlers.ofString()).whenComplete((res, err) -> Minecraft.getInstance().execute(() -> {
            busy = false;
            if (err != null || res.statusCode() != 200) { status = "Takılamadı, tekrar dene."; return; }
            try { readEquipped(JsonParser.parseString(res.body()).getAsJsonObject().getAsJsonObject("equipped")); } catch (Exception ignored) {}
            status = null;
            Cosmetics.clearPreview();
            Cosmetics.refresh(me());
        }));
    }
}
