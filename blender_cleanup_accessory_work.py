"""
Clean up manual accessory/curve experiments in Blender.

Run inside Blender when curve objects or generated accessory placeholders are
hard to select/delete. It preserves the imported character meshes and removes:
  - all Curve objects
  - objects in Eresh_Hair_Accessory collection
  - common temporary accessory object names
"""

from __future__ import annotations

import bpy


COLLECTIONS_TO_REMOVE = {
    "Eresh_Hair_Accessory",
}

NAME_PREFIXES_TO_REMOVE = (
    "Eresh_",
    "HairAccessory_",
)


def should_remove(obj: bpy.types.Object) -> bool:
    if obj.type == "CURVE":
        return True
    if any(obj.name.startswith(prefix) for prefix in NAME_PREFIXES_TO_REMOVE):
        return True
    if any(collection.name in COLLECTIONS_TO_REMOVE for collection in obj.users_collection):
        return True
    return False


def main() -> None:
    if bpy.ops.object.mode_set.poll():
        bpy.ops.object.mode_set(mode="OBJECT")

    removed = []
    for obj in list(bpy.context.scene.objects):
        if should_remove(obj):
            removed.append(obj.name)
            bpy.data.objects.remove(obj, do_unlink=True)

    for collection_name in COLLECTIONS_TO_REMOVE:
        collection = bpy.data.collections.get(collection_name)
        if collection is not None and not collection.objects:
            bpy.data.collections.remove(collection)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH" and obj.name != "Cube":
            obj.hide_set(False)
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj

    print("[Cleanup] removed objects:")
    for name in removed:
        print(f"  - {name}")
    if not removed:
        print("  none")


if __name__ == "__main__":
    main()
