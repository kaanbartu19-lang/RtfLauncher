package com.rtfmc.cosmetics;

import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.Minecraft;
import net.minecraft.client.model.HumanoidModel;
import net.minecraft.client.model.geom.ModelLayers;
import net.minecraft.client.model.geom.builders.CubeDeformation;
import net.minecraft.client.model.geom.builders.LayerDefinition;
import net.minecraft.client.model.geom.EntityModelSet;
import net.minecraft.client.model.object.equipment.ElytraModel;
import net.minecraft.client.model.player.PlayerModel;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.renderer.SubmitNodeCollector;
import net.minecraft.client.renderer.entity.RenderLayerParent;
import net.minecraft.client.renderer.entity.layers.RenderLayer;
import net.minecraft.client.renderer.entity.state.AvatarRenderState;
import net.minecraft.resources.Identifier;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.item.Items;

import java.util.Map;

/** Şapka ve (elytra takılı değilken) kanatları çizer. */
public class RtfLayer extends RenderLayer<AvatarRenderState, PlayerModel> {
    private final ElytraModel wings;
    private final HumanoidModel<AvatarRenderState> hat;

    public RtfLayer(RenderLayerParent<AvatarRenderState, PlayerModel> parent, EntityModelSet models) {
        super(parent);
        this.wings = new ElytraModel(models.bakeLayer(ModelLayers.ELYTRA));
        // oyuncunun kendi şapka katmanıyla çakışmasın diye biraz daha büyük
        this.hat = new HumanoidModel<>(LayerDefinition.create(HumanoidModel.createMesh(new CubeDeformation(0.62F), 0.0F), 64, 64).bakeRoot());
    }

    public static String nameOf(AvatarRenderState s) {
        var mc = Minecraft.getInstance();
        if (mc.level == null) return null;
        Entity e = mc.level.getEntity(s.id);
        return e instanceof AbstractClientPlayer p ? p.getGameProfile().name() : null;
    }

    @Override
    public void submit(PoseStack pose, SubmitNodeCollector out, int light, AvatarRenderState s, float yRot, float xRot) {
        if (s.isInvisible) return;
        String name = nameOf(s);
        if (name == null) return;
        Map<String, Cosmetics.Item> items = Cosmetics.withPreview(name, Cosmetics.of(name));
        if (items.isEmpty()) return;

        Identifier h = Cosmetics.texture("hat", items.get("hat"));
        if (h != null) renderColoredCutoutModel(hat, h, pose, out, light, s, -1, 1);

        Identifier w = Cosmetics.texture("wings", items.get("wings"));
        if (w != null && !s.chestEquipment.is(Items.ELYTRA)) {
            pose.pushPose();
            pose.translate(0.0F, 0.0F, 0.125F);
            renderColoredCutoutModel(wings, w, pose, out, light, s, -1, 1);
            pose.popPose();
        }
    }
}
