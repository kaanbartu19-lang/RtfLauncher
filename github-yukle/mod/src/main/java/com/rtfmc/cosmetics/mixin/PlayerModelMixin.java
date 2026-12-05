package com.rtfmc.cosmetics.mixin;

import com.rtfmc.cosmetics.Cosmetics;
import com.rtfmc.cosmetics.RtfLayer;
import net.minecraft.client.model.HumanoidModel;
import net.minecraft.client.model.player.PlayerModel;
import net.minecraft.client.renderer.entity.state.AvatarRenderState;
import net.minecraft.util.Mth;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Emote'lar: el sallama, dans, selam, alkış, sevinç, facepalm. */
@Mixin(PlayerModel.class)
public abstract class PlayerModelMixin {
    @Inject(method = "setupAnim(Lnet/minecraft/client/renderer/entity/state/AvatarRenderState;)V", at = @At("TAIL"))
    private void rtf$emote(AvatarRenderState s, CallbackInfo ci) {
        Cosmetics.Emote e = Cosmetics.emote(RtfLayer.nameOf(s));
        if (e == null) return;
        HumanoidModel<?> m = (HumanoidModel<?>) (Object) this;
        float t = (System.currentTimeMillis() % 100000L) / 1000f;
        switch (e.id()) {
            case "wave" -> { m.rightArm.xRot = -2.9F; m.rightArm.yRot = 0; m.rightArm.zRot = -0.25F + Mth.sin(t * 12) * 0.4F; }
            case "salute" -> { m.rightArm.xRot = -2.3F; m.rightArm.yRot = -0.7F; m.rightArm.zRot = -0.6F; m.head.xRot = -0.1F; }
            case "clap" -> { float k = 0.45F + Mth.sin(t * 16) * 0.28F; m.rightArm.xRot = -1.35F; m.leftArm.xRot = -1.35F; m.rightArm.yRot = -k; m.leftArm.yRot = k; m.rightArm.zRot = 0; m.leftArm.zRot = 0; }
            case "cheer" -> { float b = Mth.sin(t * 10) * 0.15F; m.rightArm.xRot = -3.0F + b; m.leftArm.xRot = -3.0F - b; m.rightArm.zRot = -0.35F; m.leftArm.zRot = 0.35F; }
            case "facepalm" -> { m.rightArm.xRot = -2.05F; m.rightArm.yRot = -0.55F; m.rightArm.zRot = 0.1F; m.head.xRot = 0.4F; }
            case "dance" -> {
                float a = Mth.sin(t * 8);
                m.rightArm.xRot = -1.6F + a * 1.2F; m.leftArm.xRot = -1.6F - a * 1.2F;
                m.rightArm.zRot = -0.3F; m.leftArm.zRot = 0.3F;
                m.body.yRot = Mth.sin(t * 4) * 0.35F; m.head.yRot = m.body.yRot * 0.6F;
                m.rightLeg.xRot = Mth.sin(t * 8) * 0.4F; m.leftLeg.xRot = -Mth.sin(t * 8) * 0.4F;
            }
            default -> {}
        }
    }
}
