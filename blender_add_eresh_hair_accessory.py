"""
Create a new Ereshkigal-inspired hair accessory for the imported character.

Run inside Blender after importing the FBX. The script creates editable mesh
objects: a gold crown, red side ribbons, and hanging ornaments. It does not
modify the original character meshes.
"""

from __future__ import annotations

import math
from mathutils import Vector

import bpy


COLLECTION_NAME = "Eresh_Hair_Accessory"


def ensure_collection() -> bpy.types.Collection:
    existing = bpy.data.collections.get(COLLECTION_NAME)
    if existing:
        return existing
    collection = bpy.data.collections.new(COLLECTION_NAME)
    bpy.context.scene.collection.children.link(collection)
    return collection


def link_to_collection(obj: bpy.types.Object, collection: bpy.types.Collection) -> None:
    for source in list(obj.users_collection):
        source.objects.unlink(obj)
    collection.objects.link(obj)


def material(name: str, color: tuple[float, float, float, float], metallic: float, roughness: float) -> bpy.types.Material:
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name)
    mat.diffuse_color = color
    mat.use_nodes = True
    bsdf = next((node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED"), None)
    if bsdf:
        if "Base Color" in bsdf.inputs:
            bsdf.inputs["Base Color"].default_value = color
        if "Metallic" in bsdf.inputs:
            bsdf.inputs["Metallic"].default_value = metallic
        if "Roughness" in bsdf.inputs:
            bsdf.inputs["Roughness"].default_value = roughness
    return mat


GOLD = material("Accessory_Gold", (0.95, 0.62, 0.18, 1.0), 0.75, 0.28)
DEEP_RED = material("Accessory_Deep_Red", (0.34, 0.02, 0.06, 1.0), 0.0, 0.46)
BLACK = material("Accessory_Black", (0.015, 0.012, 0.014, 1.0), 0.2, 0.38)


def character_bounds() -> tuple[Vector, Vector]:
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH" and obj.visible_get()]
    if not meshes:
        return Vector((0, 0, 0)), Vector((1, 1, 1))
    corners = []
    for obj in meshes:
        for corner in obj.bound_box:
            corners.append(obj.matrix_world @ Vector(corner))
    min_v = Vector((min(v.x for v in corners), min(v.y for v in corners), min(v.z for v in corners)))
    max_v = Vector((max(v.x for v in corners), max(v.y for v in corners), max(v.z for v in corners)))
    return min_v, max_v


def head_anchor() -> Vector:
    min_v, max_v = character_bounds()
    center = (min_v + max_v) * 0.5
    height = max_v.z - min_v.z
    return Vector((center.x, center.y - height * 0.025, max_v.z - height * 0.08))


def add_cube(name: str, loc: Vector, scale: tuple[float, float, float], rot=(0, 0, 0), mat=None) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if mat:
        obj.data.materials.append(mat)
    return obj


def add_cone(name: str, loc: Vector, radius: float, depth: float, rot=(0, 0, 0), mat=None) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=radius, radius2=0.0, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.object
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    return obj


def add_uv_sphere(name: str, loc: Vector, scale: tuple[float, float, float], mat=None) -> bpy.types.Object:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    if mat:
        obj.data.materials.append(mat)
    return obj


def add_curve(name: str, points: list[Vector], bevel_depth: float, mat=None) -> bpy.types.Object:
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 12
    curve.bevel_depth = bevel_depth
    curve.bevel_resolution = 3
    spline = curve.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for point, co in zip(spline.points, points):
        point.co = (co.x, co.y, co.z, 1.0)
    obj = bpy.data.objects.new(name, curve)
    bpy.context.scene.collection.objects.link(obj)
    if mat:
        curve.materials.append(mat)
    return obj


def make_ribbon(name: str, anchor: Vector, side: int) -> list[bpy.types.Object]:
    objs = []
    outer = add_cube(
        f"{name}_Outer_Loop",
        anchor + Vector((0.16 * side, 0.0, 0.0)),
        (0.28, 0.035, 0.17),
        rot=(0.22, 0.0, side * -0.55),
        mat=DEEP_RED,
    )
    inner = add_cube(
        f"{name}_Inner_Loop",
        anchor + Vector((-0.08 * side, 0.0, -0.01)),
        (0.2, 0.035, 0.13),
        rot=(-0.18, 0.0, side * 0.62),
        mat=DEEP_RED,
    )
    knot = add_uv_sphere(f"{name}_Knot", anchor + Vector((0.035 * side, -0.006, -0.005)), (0.055, 0.035, 0.052), DEEP_RED)
    tail = add_cube(
        f"{name}_Tail",
        anchor + Vector((0.09 * side, 0.01, -0.16)),
        (0.06, 0.026, 0.25),
        rot=(0.1, 0.0, side * 0.18),
        mat=DEEP_RED,
    )
    objs.extend([outer, inner, knot, tail])
    return objs


def make_crown(anchor: Vector) -> list[bpy.types.Object]:
    objs = []
    base = add_curve(
        "Eresh_Crown_Base",
        [
            anchor + Vector((-0.36, -0.015, 0.0)),
            anchor + Vector((-0.18, -0.04, 0.06)),
            anchor + Vector((0.0, -0.052, 0.08)),
            anchor + Vector((0.18, -0.04, 0.06)),
            anchor + Vector((0.36, -0.015, 0.0)),
        ],
        0.012,
        GOLD,
    )
    objs.append(base)

    spike_specs = [
        (-0.32, 0.19, 0.05),
        (-0.18, 0.28, 0.06),
        (0.0, 0.36, 0.075),
        (0.18, 0.28, 0.06),
        (0.32, 0.19, 0.05),
    ]
    for index, (x, depth, radius) in enumerate(spike_specs):
        loc = anchor + Vector((x, -0.03, 0.12 + depth * 0.5))
        spike = add_cone(f"Eresh_Crown_Spike_{index+1}", loc, radius, depth, rot=(0, 0, math.radians(45)), mat=GOLD)
        objs.append(spike)
        gem = add_uv_sphere(f"Eresh_Crown_Gem_{index+1}", anchor + Vector((x, -0.055, 0.08)), (0.028, 0.016, 0.035), DEEP_RED)
        objs.append(gem)
    return objs


def make_hanging_charm(name: str, anchor: Vector, side: int) -> list[bpy.types.Object]:
    objs = []
    chain = add_curve(
        f"{name}_Chain",
        [
            anchor,
            anchor + Vector((0.015 * side, 0.0, -0.11)),
            anchor + Vector((0.045 * side, 0.0, -0.22)),
        ],
        0.005,
        GOLD,
    )
    charm = add_cone(
        f"{name}_Charm",
        anchor + Vector((0.052 * side, 0.0, -0.29)),
        0.035,
        0.11,
        rot=(math.pi, 0, math.radians(45)),
        mat=GOLD,
    )
    objs.extend([chain, charm])
    return objs


def parent_to_head_bone(objects: list[bpy.types.Object]) -> None:
    armature = next((obj for obj in bpy.context.scene.objects if obj.type == "ARMATURE"), None)
    if armature is None:
        return

    candidate_names = ("Head_M", "Head", "head", "J_Head")
    bone_name = next((name for name in candidate_names if name in armature.data.bones), None)
    if bone_name is None:
        bone_name = next((bone.name for bone in armature.data.bones if "Head" in bone.name or "head" in bone.name), None)
    if bone_name is None:
        return

    for obj in objects:
        obj.parent = armature
        obj.parent_type = "BONE"
        obj.parent_bone = bone_name


def smooth_objects(objects: list[bpy.types.Object]) -> None:
    active_before = bpy.context.view_layer.objects.active
    for obj in objects:
        if obj.type != "MESH":
            continue
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        try:
            bpy.ops.object.shade_smooth()
        except RuntimeError:
            pass
        obj.select_set(False)
    bpy.context.view_layer.objects.active = active_before


def set_view() -> None:
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            area.spaces.active.shading.type = "MATERIAL"


def main() -> None:
    collection = ensure_collection()
    anchor = head_anchor()
    objects: list[bpy.types.Object] = []

    objects.extend(make_crown(anchor + Vector((0.0, -0.04, 0.1))))
    objects.extend(make_ribbon("Eresh_Ribbon_L", anchor + Vector((-0.48, -0.02, -0.03)), -1))
    objects.extend(make_ribbon("Eresh_Ribbon_R", anchor + Vector((0.48, -0.02, -0.03)), 1))
    objects.extend(make_hanging_charm("Eresh_Charm_L", anchor + Vector((-0.52, -0.025, -0.04)), -1))
    objects.extend(make_hanging_charm("Eresh_Charm_R", anchor + Vector((0.52, -0.025, -0.04)), 1))

    for obj in objects:
        link_to_collection(obj, collection)

    smooth_objects(objects)
    parent_to_head_bone(objects)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    set_view()

    print(f"[Eresh accessory] created {len(objects)} objects in collection {COLLECTION_NAME}")
    print("[Eresh accessory] edit the generated objects directly to refine shape and placement")


if __name__ == "__main__":
    main()
