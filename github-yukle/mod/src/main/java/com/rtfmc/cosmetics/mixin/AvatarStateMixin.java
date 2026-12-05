package com.rtfmc.cosmetics.mixin;

import com.rtfmc.cosmetics.Cosmetics;
import com.rtfmc.cosmetics.RtfConfig;
import net.minecraft.ChatFormatting;
import net.minecraft.network.chat.Component;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.renderer.entity.player.AvatarRenderer;
import net.minecraft.client.renderer.entity.state.AvatarRenderState;
import net.minecraft.world.entity.Avatar;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Başka modlar (capes, waveycapes vb.) görünümü değiştirse bile kozmetiğimiz en son uygulanır. */
@Mixin(value = AvatarRenderer.class, priority = 2000)
public abstract class AvatarStateMixin {
    @Inject(method = "extractRenderState(Lnet/minecraft/world/entity/Avatar;Lnet/minecraft/client/renderer/entity/state/AvatarRenderState;F)V", at = @At("TAIL"))
    private void rtf$state(Avatar entity, AvatarRenderState state, float pt, CallbackInfo ci) {
        if (entity instanceof AbstractClientPlayer p && state.skin != null) {
            state.skin = Cosmetics.apply(p.getGameProfile().name(), state.skin);
        }
        // isim üstünde RTFMC rozeti
        if (entity instanceof AbstractClientPlayer p && state.nameTag != null && RtfConfig.get().nameBadge && Cosmetics.isRtf(p.getGameProfile().name())) {
            state.nameTag = Component.literal("✦ ").withStyle(ChatFormatting.GOLD).append(state.nameTag);
        }
    }
}
