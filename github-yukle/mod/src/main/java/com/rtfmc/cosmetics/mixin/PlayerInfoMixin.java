package com.rtfmc.cosmetics.mixin;

import com.mojang.authlib.GameProfile;
import com.rtfmc.cosmetics.Cosmetics;
import net.minecraft.client.multiplayer.PlayerInfo;
import net.minecraft.world.entity.player.PlayerSkin;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(PlayerInfo.class)
public abstract class PlayerInfoMixin {
    @Shadow public abstract GameProfile getProfile();

    @Inject(method = "getSkin", at = @At("RETURN"), cancellable = true)
    private void rtf$skin(CallbackInfoReturnable<PlayerSkin> cir) {
        PlayerSkin s = cir.getReturnValue();
        if (s == null) return;
        PlayerSkin n = Cosmetics.apply(getProfile().name(), s);
        if (n != s) cir.setReturnValue(n);
    }
}
