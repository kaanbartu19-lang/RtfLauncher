package com.rtfmc.cosmetics;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;
import net.minecraft.util.FormattedCharSequence;
import org.lwjgl.glfw.GLFW;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Oyun içi arkadaşlar + sohbet (launcher'daki Sohbet ile aynı kanallar). */
public class SocialScreen extends Screen {
    private record Friend(String name, boolean online, String status) {}
    private record Msg(String id, String from, String text, long time) {}
    private record Hit(int x, int y, int w, int h, Runnable a) { boolean in(double mx, double my) { return mx >= x && mx < x + w && my >= y && my < y + h; } }
    private static final int BG = 0xE6131418, PANEL = 0xFF1D1F24, BORDER = 0xFF2C2F36, ITEM = 0xFF262931, ITEM_H = 0xFF2A2E37, TEXT = 0xFFE6E9EE, MUTED = 0xFF9AA3AD, GREEN = 0xFF1BD96A;

    private final Screen parent;
    private final List<Friend> friends = new ArrayList<>();
    private final Map<String, List<Msg>> msgs = new LinkedHashMap<>();
    private final List<Hit> hits = new ArrayList<>();
    private static String channel = "global";
    private long since = 0, lastPoll = 0;
    private String status = "Yükleniyor…";
    private EditBox input;
    private String group;
    private final List<String[]> pub = new ArrayList<>(); { pub.add(new String[]{"global", "genel", "0"}); }

    public SocialScreen(Screen parent) { super(Component.literal("Sohbet")); this.parent = parent; }

    private static String dm(String a, String b) { a = a.toLowerCase(Locale.ROOT); b = b.toLowerCase(Locale.ROOT); return "dm:" + (a.compareTo(b) < 0 ? a + "|" + b : b + "|" + a); }

    @Override protected void init() {
        int m = 12, listW = Math.max(110, Math.min(150, width / 5));
        int x = m + listW + 8, w = width - x - m;
        input = new EditBox(font, x + 8, height - 34, w - 16, 18, Component.literal("Mesaj"));
        input.setMaxLength(300);
        input.setHint(Component.literal("Mesaj yaz ve Enter'a bas").withStyle(s -> s.withColor(0x8E96A1)));
        addRenderableWidget(input);
        setInitialFocus(input);
        poll();
    }
    @Override public void onClose() { minecraft.setScreen(parent); }
    @Override public boolean isPauseScreen() { return true; }
    @Override public void renderBackground(GuiGraphics g, int mx, int my, float pt) {}

    @Override public void tick() { if (System.currentTimeMillis() - lastPoll > 2000) poll(); }

    private void poll() {
        lastPoll = System.currentTimeMillis();
        Game.get("poll", "since=" + since, body -> minecraft.execute(() -> {
            try {
                JsonObject o = JsonParser.parseString(body).getAsJsonObject();
                since = o.get("now").getAsLong();
                if (o.has("channels")) { pub.clear(); for (JsonElement e : o.getAsJsonArray("channels")) { JsonObject c = e.getAsJsonObject(); pub.add(new String[]{c.get("id").getAsString(), c.get("name").getAsString(), c.has("readonly") && c.get("readonly").getAsBoolean() ? "1" : "0"}); } }
                friends.clear();
                for (JsonElement e : o.getAsJsonArray("friends")) { JsonObject f = e.getAsJsonObject(); friends.add(new Friend(f.get("name").getAsString(), f.get("online").getAsBoolean(), f.has("status") ? f.get("status").getAsString() : "")); }
                friends.sort((a, b) -> Boolean.compare(b.online(), a.online()));
                for (JsonElement e : o.getAsJsonArray("messages")) {
                    JsonObject m = e.getAsJsonObject(); String ch = m.get("channel").getAsString();
                    if (ch.startsWith("grp:")) group = ch;
                    List<Msg> l = msgs.computeIfAbsent(ch, k -> new ArrayList<>());
                    String id = m.get("id").getAsString();
                    l.removeIf(x -> x.id().equals(id));
                    l.add(new Msg(id, m.get("from").getAsString(), m.has("text") ? m.get("text").getAsString() : "", m.get("time").getAsLong()));
                    if (l.size() > 150) l.remove(0);
                }
                status = null;
            } catch (Exception ex) { status = "Sohbet okunamadı."; }
        }), err -> minecraft.execute(() -> status = err));
    }
    private void send() {
        String t = input.getValue().trim(); if (t.isEmpty()) return;
        input.setValue("");
        JsonObject b = new JsonObject(); b.addProperty("channel", channel); b.addProperty("text", t);
        Game.post("send", b, ok -> minecraft.execute(this::poll), err -> minecraft.execute(() -> status = err));
    }
    @Override public boolean keyPressed(KeyEvent e) {
        if ((e.key() == GLFW.GLFW_KEY_ENTER || e.key() == GLFW.GLFW_KEY_KP_ENTER) && input.isFocused()) { send(); return true; }
        return super.keyPressed(e);
    }
    @Override public boolean mouseClicked(MouseButtonEvent e, boolean dbl) {
        if (e.button() == 0) for (int i = hits.size() - 1; i >= 0; i--) if (hits.get(i).in(e.x(), e.y())) { hits.get(i).a().run(); return true; }
        return super.mouseClicked(e, dbl);
    }

    private static void box(GuiGraphics g, int x, int y, int w, int h, int fill, int border) { g.fill(x, y, x + w, y + h, border); g.fill(x + 1, y + 1, x + w - 1, y + h - 1, fill); }

    @Override public void render(GuiGraphics g, int mx, int my, float pt) {
        hits.clear();
        g.fill(0, 0, width, height, BG);
        int m = 12, top = 32, bottom = height - 10, listW = Math.max(110, Math.min(150, width / 5));
        g.pose().pushMatrix(); g.pose().translate(m, 10); g.pose().scale(1.5F, 1.5F); g.drawString(font, "Sohbet", 0, 0, 0xFFFFFFFF, false); g.pose().popMatrix();
        int cx = width - m - 16; box(g, cx, 8, 16, 16, mx >= cx && mx < cx + 16 && my >= 8 && my < 24 ? ITEM_H : ITEM, BORDER); g.drawCenteredString(font, "✕", cx + 8, 12, TEXT); hits.add(new Hit(cx, 8, 16, 16, this::onClose));
        // kanallar + arkadaşlar
        box(g, m, top, listW, bottom - top, PANEL, BORDER);
        int y = top + 8;
        g.drawString(font, "KANALLAR", m + 8, y, MUTED, false); y += 12;
        for (String[] c : pub) y = chan(g, mx, my, m, y, listW, c[0], (c[2].equals("1") ? "📢 " : "# ") + c[1], true);
        if (group != null) y = chan(g, mx, my, m, y, listW, group, "👥 grup", true);
        y += 6; g.drawString(font, "ARKADAŞLAR", m + 8, y, MUTED, false); y += 12;
        String me = Game.me();
        for (Friend f : friends) { if (y > bottom - 16) break; y = chan(g, mx, my, m, y, listW, dm(me, f.name()), f.name(), f.online()); }
        if (friends.isEmpty()) g.drawString(font, "Arkadaşın yok", m + 8, y + 2, MUTED, false);
        // mesajlar
        int x = m + listW + 8, w = width - x - m;
        box(g, x, top, w, bottom - top, PANEL, BORDER);
        String title = channel.startsWith("dm:") ? "@ " + otherName() : channel.startsWith("grp:") ? "👥 grup sohbeti" : "# " + pub.stream().filter(c -> c[0].equals(channel)).map(c -> c[1]).findFirst().orElse("genel");
        g.drawString(font, title, x + 10, top + 8, TEXT, false);
        g.fill(x + 1, top + 22, x + w - 1, top + 23, BORDER);
        List<Msg> list = msgs.getOrDefault(channel, List.of());
        int logBottom = height - 42, ly = logBottom;
        g.enableScissor(x + 1, top + 24, x + w - 1, logBottom);
        for (int i = list.size() - 1; i >= 0 && ly > top + 24; i--) {
            Msg msg = list.get(i);
            List<FormattedCharSequence> lines = font.split(Component.literal(msg.text()), w - 24);
            int h = 11 + lines.size() * 10 + 4;
            ly -= h;
            g.drawString(font, msg.from(), x + 10, ly, msg.from().equalsIgnoreCase(me) ? GREEN : 0xFF7FB6FF, false);
            g.drawString(font, java.time.Instant.ofEpochMilli(msg.time()).atZone(java.time.ZoneId.systemDefault()).toLocalTime().withNano(0).withSecond(0).toString(), x + 14 + font.width(msg.from()), ly, MUTED, false);
            int yy = ly + 11; for (FormattedCharSequence l : lines) { g.drawString(font, l, x + 10, yy, TEXT, false); yy += 10; }
        }
        g.disableScissor();
        if (status != null) g.drawCenteredString(font, status, x + w / 2, top + 40, MUTED);
        else if (list.isEmpty()) g.drawCenteredString(font, "Henüz mesaj yok.", x + w / 2, top + 40, MUTED);
        super.render(g, mx, my, pt);
    }
    private String otherName() { String n = channel.substring(3); for (String p : n.split("\\|")) if (!p.equalsIgnoreCase(Game.me())) { for (Friend f : friends) if (f.name().equalsIgnoreCase(p)) return f.name(); return p; } return n; }
    private int chan(GuiGraphics g, int mx, int my, int m, int y, int listW, String id, String label, boolean online) {
        boolean on = channel.equals(id), hov = mx >= m + 4 && mx < m + listW - 4 && my >= y && my < y + 16;
        if (on || hov) g.fill(m + 4, y, m + listW - 4, y + 16, on ? ITEM_H : ITEM);
        if (id.startsWith("dm:")) g.fill(m + 9, y + 6, m + 13, y + 10, online ? GREEN : 0xFF5A5F6A);
        g.drawString(font, label, m + (id.startsWith("dm:") ? 17 : 9), y + 4, on ? 0xFFFFFFFF : 0xFFAEB5BF, false);
        hits.add(new Hit(m + 4, y, listW - 8, 16, () -> channel = id));
        return y + 18;
    }
}
