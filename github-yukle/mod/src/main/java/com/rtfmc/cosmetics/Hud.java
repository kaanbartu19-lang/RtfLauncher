package com.rtfmc.cosmetics;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import net.minecraft.client.DeltaTracker;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;

import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;

/** Ekran göstergeleri (FPS, koordinat, CPS, yön, saat) ve köşede açılan RTF bildirimleri. */
public final class Hud {
    private Hud() {}
    private record Toast(String title, String text, long time) {}
    private static final Deque<Toast> TOASTS = new ArrayDeque<>();
    private static final Deque<Long> CLICKS = new ArrayDeque<>();
    private static boolean attackWasDown;
    private static long since = System.currentTimeMillis(), lastPoll;

    public static void toast(String title, String text) {
        if (!RtfConfig.get().toasts) return;
        synchronized (TOASTS) { TOASTS.addLast(new Toast(title, text, System.currentTimeMillis())); while (TOASTS.size() > 4) TOASTS.removeFirst(); }
    }

    /** Her tick: CPS sayacı + 10 sn'de bir bildirim yoklaması. */
    public static void tick(Minecraft mc) {
        boolean down = mc.options.keyAttack.isDown();
        if (down && !attackWasDown) CLICKS.addLast(System.currentTimeMillis());
        attackWasDown = down;
        long now = System.currentTimeMillis();
        while (!CLICKS.isEmpty() && now - CLICKS.peekFirst() > 1000) CLICKS.removeFirst();
        if (now - lastPoll > 10_000 && !Game.key().isEmpty() && mc.screen == null) {
            lastPoll = now;
            Game.get("poll", "since=" + since, body -> mc.execute(() -> {
                try {
                    JsonObject o = JsonParser.parseString(body).getAsJsonObject();
                    since = o.get("now").getAsLong();
                    for (JsonElement e : o.getAsJsonArray("notifications")) {
                        String t = e.getAsJsonObject().get("text").getAsString();
                        toast("RTFMC", t);
                    }
                    String me = Game.me();
                    for (JsonElement e : o.getAsJsonArray("messages")) {
                        JsonObject m = e.getAsJsonObject();
                        String ch = m.get("channel").getAsString(), from = m.get("from").getAsString();
                        if (from.equalsIgnoreCase(me) || ch.equals("global")) continue;
                        toast(ch.startsWith("grp:") ? "Grup · " + from : "✉ " + from, m.has("text") ? m.get("text").getAsString() : "");
                    }
                } catch (Exception ignored) {}
            }));
        }
    }

    public static void render(GuiGraphics g, DeltaTracker dt) {
        Minecraft mc = Minecraft.getInstance();
        if (mc.options.hideGui || mc.player == null || mc.getDebugOverlay().showDebugScreen()) return;
        RtfConfig c = RtfConfig.get();
        List<String> lines = new ArrayList<>();
        if (c.hudFps) lines.add(mc.getFps() + " FPS");
        if (c.hudCoords) { var p = mc.player.blockPosition(); lines.add("XYZ " + p.getX() + " " + p.getY() + " " + p.getZ()); }
        if (c.hudDirection) lines.add("Yön: " + dirTr(mc.player.getDirection().getName()));
        if (c.hudCps) lines.add(CLICKS.size() + " CPS");
        if (c.hudClock) lines.add(LocalTime.now().format(DateTimeFormatter.ofPattern("HH:mm")));
        int w = g.guiWidth(), h = g.guiHeight();
        int lh = 11, boxW = 0; for (String l : lines) boxW = Math.max(boxW, mc.font.width(l));
        boolean right = c.hudCorner.endsWith("r"), bottom = c.hudCorner.startsWith("b");
        int y = bottom ? h - 6 - lines.size() * lh : 6;
        for (String l : lines) {
            int x = right ? w - 6 - mc.font.width(l) : 6;
            g.fill(x - 3, y - 2, x + mc.font.width(l) + 3, y + 9, 0x66000000);
            g.drawString(mc.font, l, x, y, 0xFFFFFFFF, true);
            y += lh;
        }
        // bildirimler (sağ üst)
        long now = System.currentTimeMillis(); int ty = 6;
        synchronized (TOASTS) {
            TOASTS.removeIf(t -> now - t.time() > 6000);
            for (Toast t : TOASTS) {
                float age = (now - t.time()) / 1000f;
                int a = (int) (255 * Math.min(1, Math.min(age * 4, (6 - age) * 2)));
                if (a < 8) continue;
                String text = mc.font.plainSubstrByWidth(t.text(), 180);
                int tw = Math.max(mc.font.width(t.title()), mc.font.width(text)) + 16;
                int x = w - tw - 6 - (right && !bottom ? boxW + 14 : 0);
                int slide = (int) (Math.max(0, 0.25f - age) * 4 * 40);
                x += slide;
                g.fill(x, ty, x + tw, ty + 26, (Math.min(a, 220) << 24) | 0x1D1F24);
                g.fill(x, ty, x + 2, ty + 26, (a << 24) | 0x1BD96A);
                g.drawString(mc.font, t.title(), x + 8, ty + 4, (a << 24) | 0xFFFFFF, false);
                g.drawString(mc.font, text, x + 8, ty + 15, (a << 24) | 0xB0B8C2, false);
                ty += 30;
            }
        }
    }
    private static String dirTr(String d) {
        return switch (d) { case "north" -> "Kuzey"; case "south" -> "Güney"; case "east" -> "Doğu"; case "west" -> "Batı"; default -> d; };
    }
}
