package com.rtfmc.cosmetics;

import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.screen.v1.ScreenEvents;
import net.fabricmc.fabric.api.client.screen.v1.Screens;
import net.fabricmc.fabric.api.client.rendering.v1.hud.HudElementRegistry;
import net.minecraft.resources.Identifier;
import java.util.ArrayList;
import java.util.List;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.PauseScreen;
import net.minecraft.network.chat.Component;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.core.particles.DustParticleOptions;
import net.minecraft.util.Mth;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public class RtfCosmetics implements ClientModInitializer {
    public static final Logger LOG = LoggerFactory.getLogger("RTF Cosmetics");
    private int tick;

    @Override
    public void onInitializeClient() {
        LOG.info("RTF Cosmetics yuklendi, sunucu: {}", Cosmetics.base());
        ClientTickEvents.END_CLIENT_TICK.register(this::auras);
        ClientTickEvents.END_CLIENT_TICK.register(mc -> {
            if (mc.player == null) return;
            Hud.tick(mc);
            // görünen RTF oyuncularının emote'larını yokla
            if (mc.level != null && tick % 10 == 0) {
                List<String> names = new ArrayList<>();
                for (AbstractClientPlayer p : mc.level.players()) { String n = p.getGameProfile().name(); if (p != mc.player && p.distanceToSqr(mc.player) < 64 * 64 && Cosmetics.isRtf(n)) names.add(n); }
                Cosmetics.pollEmotes(names);
            }
        });
        HudElementRegistry.addLast(Identifier.fromNamespaceAndPath("rtfcos", "hud"), Hud::render);
        // ESC menüsüne "Kozmetik" düğmesi (Essential'daki gibi sağ üstte)
        ScreenEvents.AFTER_INIT.register((mc, screen, w, h) -> {
            if (screen instanceof PauseScreen ps && ps.showsPauseMenu()) {
                Screens.getButtons(screen).add(Button.builder(Component.literal("✦ Kozmetik"), b -> mc.setScreen(new WardrobeScreen(screen)))
                        .bounds(w - 98, 6, 92, 20).build());
                Screens.getButtons(screen).add(Button.builder(Component.literal("✉ Sohbet"), b -> mc.setScreen(new SocialScreen(screen)))
                        .bounds(w - 98, 30, 92, 20).build());
            }
        });
    }

    /** Aura: oyuncunun etrafında süzülen renkli parçacıklar. */
    private void auras(Minecraft mc) {
        if (mc.level == null || mc.player == null || mc.isPaused()) return;
        tick++;
        for (AbstractClientPlayer p : mc.level.players()) {
            if (!RtfConfig.get().auras || p.isInvisible() || p.distanceToSqr(mc.player) > 48 * 48) continue;
            if (p == mc.player && mc.options.getCameraType().isFirstPerson()) continue;
            Cosmetics.Item aura = Cosmetics.withPreview(p.getGameProfile().name(), Cosmetics.of(p.getGameProfile().name())).get("aura");
            if (aura == null) continue;
            DustParticleOptions dust = new DustParticleOptions(aura.color(), 0.85F);
            for (int i = 0; i < 2; i++) {
                double a = (tick * 0.12 + i * Math.PI) + p.getRandom().nextDouble() * 0.6;
                double r = 0.55 + p.getRandom().nextDouble() * 0.2;
                double y = p.getY() + ((tick * 0.05 + i * 0.5) % 1.0) * p.getBbHeight();
                mc.level.addParticle(dust, p.getX() + Mth.cos((float) a) * r, y, p.getZ() + Mth.sin((float) a) * r, 0.0, 0.015, 0.0);
            }
        }
    }
}
