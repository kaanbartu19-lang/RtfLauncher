package com.rtfmc.cosmetics;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import net.fabricmc.loader.api.FabricLoader;

import java.nio.file.Files;
import java.nio.file.Path;

/** config/rtf-cosmetics.json */
public class RtfConfig {
    public boolean hudFps = true, hudCoords = false, hudCps = false, hudDirection = false, hudClock = false;
    public String hudCorner = "tl"; // tl, tr, bl, br
    public boolean nameBadge = true, toasts = true, auras = true;

    private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();
    private static RtfConfig inst;
    private static Path file() { return FabricLoader.getInstance().getConfigDir().resolve("rtf-cosmetics.json"); }
    public static RtfConfig get() {
        if (inst == null) {
            try { inst = GSON.fromJson(Files.readString(file()), RtfConfig.class); } catch (Exception e) { inst = null; }
            if (inst == null) inst = new RtfConfig();
        }
        return inst;
    }
    public static void save() { try { Files.writeString(file(), GSON.toJson(get())); } catch (Exception ignored) {} }
}
