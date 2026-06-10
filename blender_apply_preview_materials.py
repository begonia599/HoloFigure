"""
Blender helper for Art_TohsakaRin_00.

Run this after importing Art_TohsakaRin_00.fbx into Blender. It hides preview-noisy
helper objects, assigns the main PNG textures to imported material slots, and frames
the character for inspection.
"""

from __future__ import annotations

from pathlib import Path

import bpy


FALLBACK_ASSET_DIR = Path(r"E:\model\Art_TohsakaRin_00")


def asset_dir() -> Path:
    try:
        script_path = Path(__file__).resolve()
        if script_path.exists():
            return script_path.parent
    except NameError:
        pass
    return FALLBACK_ASSET_DIR


ASSET_DIR = asset_dir()


MATERIAL_TEXTURES = {
    "TohsakaRin_00_Mat_Body_D": {
        "base": "Avatar_TohsakaRin_00_Body_Color_L.png",
    },
    "TohsakaRin_00_Mat_Body_S": {
        "base": "Avatar_TohsakaRin_00_Body_Color_L.png",
        "normal": "Avatar_TohsakaRin_00_Body_Normal_L.png",
    },
    "TohsakaRin_00_Mat_Body_Stockings": {
        "base": "Avatar_TohsakaRin_00_Body_Color_L.png",
    },
    "TohsakaRin_00_Mat_Face": {
        "base": "Avatar_TohsakaRin_00_Face_Color.png",
    },
    "TohsakaRin_00_Mat_Hair": {
        "base": "Avatar_TohsakaRin_00_Hair_Color.png",
    },
    "TohsakaRin_00_Mat_Weapon": {
        "base": "Avatar_TohsakaRin_00_Weapon_Color.png",
        "normal": "Avatar_TohsakaRin_00_Weapon_Normal.png",
    },
    "TohsakaRin_00_Mat_Metal": {
        "base": "Avatar_TohsakaRin_00_Body_Color_L.png",
    },
    "TohsakaRin_00_Mat_Gemstone": {
        "base": "Avatar_TohsakaRin_00_Body_Color_L.png",
    },
    "TohsakaRin_00_Mat_EyeSpecular": {
        "base": "Avatar_TohsakaRin_00_EyeSpecular_Color.png",
    },
}


HIDE_OBJECT_NAME_PARTS = (
    "Face_Mask",
    "Armature",
)


def find_material(name_part: str) -> bpy.types.Material | None:
    for material in bpy.data.materials:
        if name_part in material.name:
            return material
    return None


def load_image(file_name: str, *, channel_packed: bool = False) -> bpy.types.Image | None:
    path = ASSET_DIR / file_name
    if not path.exists():
        print(f"[Tohsaka preview] missing texture: {path}")
        return None
    image = bpy.data.images.get(file_name)
    if image is None:
        image = bpy.data.images.load(str(path))
    if channel_packed:
        # Several face/eye textures have useful RGB data but nearly empty alpha.
        # Treating alpha as transparency makes the face disappear in Blender.
        image.alpha_mode = "CHANNEL_PACKED"
    return image


def get_principled_node(material: bpy.types.Material) -> bpy.types.Node | None:
    material.use_nodes = True
    for node in material.node_tree.nodes:
        if node.type == "BSDF_PRINCIPLED":
            return node
    return None


def input_by_names(node: bpy.types.Node, names: tuple[str, ...]) -> bpy.types.NodeSocket | None:
    for name in names:
        socket = node.inputs.get(name)
        if socket is not None:
            return socket
    return None


def clear_old_preview_nodes(material: bpy.types.Material) -> None:
    nodes = material.node_tree.nodes
    for node in list(nodes):
        if node.name.startswith("Preview_"):
            nodes.remove(node)


def apply_texture_material(material: bpy.types.Material, texture_info: dict[str, str]) -> None:
    principled = get_principled_node(material)
    if principled is None:
        print(f"[Tohsaka preview] no Principled BSDF in {material.name}")
        return

    clear_old_preview_nodes(material)
    nodes = material.node_tree.nodes
    links = material.node_tree.links

    base_image = load_image(texture_info["base"], channel_packed=True)
    if base_image is not None:
        tex_node = nodes.new("ShaderNodeTexImage")
        tex_node.name = "Preview_BaseColor"
        tex_node.label = "Preview Base Color"
        tex_node.image = base_image
        tex_node.location = (principled.location.x - 520, principled.location.y + 160)
        base_color = input_by_names(principled, ("Base Color",))
        if base_color is not None:
            links.new(tex_node.outputs["Color"], base_color)

    normal_file = texture_info.get("normal")
    normal_image = load_image(normal_file) if normal_file else None
    if normal_image is not None:
        normal_image.colorspace_settings.name = "Non-Color"
        normal_tex = nodes.new("ShaderNodeTexImage")
        normal_tex.name = "Preview_NormalMapTexture"
        normal_tex.label = "Preview Normal Texture"
        normal_tex.image = normal_image
        normal_tex.location = (principled.location.x - 760, principled.location.y - 180)

        normal_map = nodes.new("ShaderNodeNormalMap")
        normal_map.name = "Preview_NormalMap"
        normal_map.label = "Preview Normal Map"
        normal_map.location = (principled.location.x - 500, principled.location.y - 180)
        normal_map.inputs["Strength"].default_value = 0.45

        normal_input = input_by_names(principled, ("Normal",))
        if normal_input is not None:
            links.new(normal_tex.outputs["Color"], normal_map.inputs["Color"])
            links.new(normal_map.outputs["Normal"], normal_input)

    material.diffuse_color = (1.0, 1.0, 1.0, 1.0)
    material.use_backface_culling = False
    material.blend_method = "OPAQUE"
    material.show_transparent_back = True


def hide_noisy_helpers() -> None:
    for obj in bpy.context.scene.objects:
        if any(part in obj.name for part in HIDE_OBJECT_NAME_PARTS):
            obj.hide_set(True)
            obj.hide_viewport = True
        if obj.name == "Cube":
            obj.hide_set(True)
            obj.hide_viewport = True


def shade_smooth_meshes() -> None:
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        try:
            bpy.ops.object.shade_smooth()
        except RuntimeError:
            pass
        obj.select_set(False)


def select_character_meshes() -> None:
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH" and obj.name != "Cube":
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj


def set_material_preview_view() -> None:
    for area in bpy.context.screen.areas:
        if area.type != "VIEW_3D":
            continue
        space = area.spaces.active
        space.shading.type = "MATERIAL"
        space.overlay.show_relationship_lines = False
        space.overlay.show_face_orientation = False


def frame_selected() -> None:
    for area in bpy.context.screen.areas:
        if area.type != "VIEW_3D":
            continue
        region = next((r for r in area.regions if r.type == "WINDOW"), None)
        if region is None:
            continue
        override = {
            "window": bpy.context.window,
            "screen": bpy.context.screen,
            "area": area,
            "region": region,
            "scene": bpy.context.scene,
        }
        with bpy.context.temp_override(**override):
            bpy.ops.view3d.view_selected(use_all_regions=False)


def main() -> None:
    print(f"[Tohsaka preview] asset dir: {ASSET_DIR}")

    applied = []
    for material_name, texture_info in MATERIAL_TEXTURES.items():
        material = find_material(material_name)
        if material is None:
            print(f"[Tohsaka preview] material not found: {material_name}")
            continue
        apply_texture_material(material, texture_info)
        applied.append(material.name)

    hide_noisy_helpers()
    shade_smooth_meshes()
    select_character_meshes()
    set_material_preview_view()
    frame_selected()

    print("[Tohsaka preview] applied materials:")
    for name in applied:
        print(f"  - {name}")
    print("[Tohsaka preview] hidden helpers: Face_Mask, Armature, Cube")


if __name__ == "__main__":
    main()
