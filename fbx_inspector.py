#!/usr/bin/env python3
"""
Small FBX/Unity material inspector for this character asset.

It intentionally reads only the metadata needed for learning:
FBX object types, mesh sizes, skeleton/deformer counts, animation counts,
PNG dimensions, and Unity-style material JSON texture references.
"""

from __future__ import annotations

import argparse
import json
import os
import struct
from collections import Counter, defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Any


ARRAY_ITEM_SIZE = {
    "f": 4,
    "d": 8,
    "i": 4,
    "l": 8,
    "b": 1,
}


@dataclass
class FbxArray:
    type_code: str
    length: int
    encoding: int
    byte_length: int


@dataclass
class FbxNode:
    name: str
    props: list[Any]
    children: list["FbxNode"]
    start: int
    end: int


class FbxBinaryReader:
    def __init__(self, path: Path) -> None:
        self.path = path
        self.data = path.read_bytes()
        if self.data[:23] != b"Kaydara FBX Binary  \x00\x1a\x00":
            raise ValueError(f"{path} is not a binary FBX file")
        self.version = struct.unpack_from("<I", self.data, 23)[0]
        self.wide_offsets = self.version >= 7500

    def read(self) -> list[FbxNode]:
        nodes: list[FbxNode] = []
        offset = 27
        while offset < len(self.data):
            node, offset = self._read_node(offset)
            if node is None:
                break
            nodes.append(node)
        return nodes

    def _read_node(self, offset: int) -> tuple[FbxNode | None, int]:
        start = offset
        if self.wide_offsets:
            end, prop_count, _prop_list_len = struct.unpack_from("<QQQ", self.data, offset)
            offset += 24
        else:
            end, prop_count, _prop_list_len = struct.unpack_from("<III", self.data, offset)
            offset += 12

        name_len = self.data[offset]
        offset += 1

        if end == 0 and prop_count == 0 and name_len == 0:
            return None, offset

        name = self.data[offset : offset + name_len].decode("utf-8", "replace")
        offset += name_len

        props = []
        for _ in range(prop_count):
            value, offset = self._read_property(offset)
            props.append(value)

        children: list[FbxNode] = []
        while offset < end:
            child, offset = self._read_node(offset)
            if child is None:
                break
            children.append(child)

        return FbxNode(name=name, props=props, children=children, start=start, end=end), offset

    def _read_property(self, offset: int) -> tuple[Any, int]:
        type_code = chr(self.data[offset])
        offset += 1

        if type_code == "Y":
            return struct.unpack_from("<h", self.data, offset)[0], offset + 2
        if type_code == "C":
            return bool(self.data[offset]), offset + 1
        if type_code == "I":
            return struct.unpack_from("<i", self.data, offset)[0], offset + 4
        if type_code == "F":
            return struct.unpack_from("<f", self.data, offset)[0], offset + 4
        if type_code == "D":
            return struct.unpack_from("<d", self.data, offset)[0], offset + 8
        if type_code == "L":
            return struct.unpack_from("<q", self.data, offset)[0], offset + 8

        if type_code in ARRAY_ITEM_SIZE:
            length, encoding, compressed_len = struct.unpack_from("<III", self.data, offset)
            offset += 12
            raw_len = compressed_len if encoding else length * ARRAY_ITEM_SIZE[type_code]
            return FbxArray(type_code, length, encoding, raw_len), offset + raw_len

        if type_code == "S":
            length = struct.unpack_from("<I", self.data, offset)[0]
            offset += 4
            value = self.data[offset : offset + length].decode("utf-8", "replace")
            return value, offset + length

        if type_code == "R":
            length = struct.unpack_from("<I", self.data, offset)[0]
            offset += 4
            return {"raw_bytes": length}, offset + length

        raise ValueError(f"unknown FBX property type {type_code!r} at byte {offset - 1}")


def clean_fbx_name(value: Any) -> str:
    if not isinstance(value, str):
        return str(value)
    return value.replace("\x00\x01", "::")


def find_child(node: FbxNode, name: str) -> FbxNode | None:
    return next((child for child in node.children if child.name == name), None)


def fbx_object_name(node: FbxNode) -> str:
    return clean_fbx_name(node.props[1]) if len(node.props) > 1 else ""


def fbx_object_subtype(node: FbxNode) -> str:
    return str(node.props[2]) if len(node.props) > 2 else ""


def first_array_len(node: FbxNode | None) -> int | None:
    if node and node.props and isinstance(node.props[0], FbxArray):
        return node.props[0].length
    return None


def triangle_count_from_polygon_indices(index_count: int | None) -> int | None:
    # This asset is already triangulated. In general FBX polygons can be n-gons;
    # robust importers must read the signed polygon terminators to triangulate.
    return index_count // 3 if index_count is not None else None


def inspect_fbx(path: Path) -> dict[str, Any]:
    reader = FbxBinaryReader(path)
    nodes = reader.read()
    objects = next((node for node in nodes if node.name == "Objects"), None)
    if objects is None:
        raise ValueError("FBX has no Objects node")

    by_type: dict[str, list[FbxNode]] = defaultdict(list)
    for child in objects.children:
        by_type[child.name].append(child)

    subtype_counts = {}
    for kind in ("Geometry", "Model", "Deformer", "NodeAttribute"):
        counter = Counter(fbx_object_subtype(node) for node in by_type.get(kind, []))
        subtype_counts[kind] = dict(counter)

    meshes = []
    for geom in by_type.get("Geometry", []):
        if fbx_object_subtype(geom) != "Mesh":
            continue
        vertices = first_array_len(find_child(geom, "Vertices"))
        polygon_indices = first_array_len(find_child(geom, "PolygonVertexIndex"))
        meshes.append(
            {
                "name": fbx_object_name(geom),
                "control_points": vertices // 3 if vertices is not None else None,
                "polygon_indices": polygon_indices,
                "triangles_if_triangulated": triangle_count_from_polygon_indices(polygon_indices),
                "uv_layers": sum(1 for child in geom.children if child.name == "LayerElementUV"),
                "normal_layers": sum(1 for child in geom.children if child.name == "LayerElementNormal"),
                "tangent_layers": sum(1 for child in geom.children if child.name == "LayerElementTangent"),
                "color_layers": sum(1 for child in geom.children if child.name == "LayerElementColor"),
            }
        )

    return {
        "path": str(path),
        "size_bytes": path.stat().st_size,
        "version": reader.version,
        "top_nodes": [node.name for node in nodes],
        "object_counts": {kind: len(values) for kind, values in sorted(by_type.items())},
        "subtype_counts": subtype_counts,
        "meshes": meshes,
        "materials": [fbx_object_name(node) for node in by_type.get("Material", [])],
        "animation_stacks": [fbx_object_name(node) for node in by_type.get("AnimationStack", [])],
    }


def png_dimensions(path: Path) -> tuple[int, int] | None:
    with path.open("rb") as file:
        header = file.read(24)
    if header[:8] != b"\x89PNG\r\n\x1a\n" or header[12:16] != b"IHDR":
        return None
    return struct.unpack(">II", header[16:24])


def inspect_textures(root: Path) -> list[dict[str, Any]]:
    textures = []
    for path in sorted(root.glob("*.png")):
        dimensions = png_dimensions(path)
        textures.append(
            {
                "name": path.name,
                "width": dimensions[0] if dimensions else None,
                "height": dimensions[1] if dimensions else None,
                "size_bytes": path.stat().st_size,
            }
        )
    return textures


def inspect_material_json(root: Path) -> list[dict[str, Any]]:
    material_dir = root / "Materials"
    if not material_dir.exists():
        return []

    materials = []
    for path in sorted(material_dir.glob("*.json")):
        with path.open("r", encoding="utf-8") as file:
            data = json.load(file)
        saved = data.get("m_SavedProperties", {})
        tex_envs = saved.get("m_TexEnvs") or {}
        floats = saved.get("m_Floats") or {}

        texture_refs = {}
        for slot, value in tex_envs.items():
            texture = (value or {}).get("m_Texture") or {}
            if not texture.get("IsNull", True):
                texture_refs[slot] = texture.get("Name")

        important_floats = {
            key: value
            for key, value in floats.items()
            if any(
                word in key.lower()
                for word in ("outline", "specular", "rim", "bloom", "alpha", "shadow", "emission")
            )
        }

        materials.append(
            {
                "name": path.name,
                "texture_refs": texture_refs,
                "important_floats": important_floats,
            }
        )
    return materials


def print_table(rows: list[list[Any]], headers: list[str]) -> None:
    table = [headers] + [[str(cell) for cell in row] for row in rows]
    widths = [max(len(row[i]) for row in table) for i in range(len(headers))]
    for index, row in enumerate(table):
        print("  ".join(row[i].ljust(widths[i]) for i in range(len(headers))))
        if index == 0:
            print("  ".join("-" * width for width in widths))


def print_report(report: dict[str, Any], textures: list[dict[str, Any]], materials: list[dict[str, Any]]) -> None:
    print(f"FBX: {report['path']}")
    print(f"  version: {report['version']}")
    print(f"  size: {report['size_bytes']:,} bytes")
    print(f"  top nodes: {', '.join(report['top_nodes'])}")

    print("\nObject counts")
    for key, value in report["object_counts"].items():
        print(f"  {key}: {value}")

    print("\nSubtype counts")
    for key, value in report["subtype_counts"].items():
        print(f"  {key}: {value}")

    print("\nMeshes")
    print_table(
        [
            [
                mesh["name"],
                mesh["control_points"],
                mesh["triangles_if_triangulated"],
                mesh["uv_layers"],
                mesh["normal_layers"],
                mesh["tangent_layers"],
                mesh["color_layers"],
            ]
            for mesh in report["meshes"]
        ],
        ["name", "control_pts", "triangles", "uv", "normal", "tangent", "color"],
    )

    print("\nMaterials in FBX")
    for name in report["materials"]:
        print(f"  {name}")

    print("\nAnimation stacks")
    for name in report["animation_stacks"] or ["(none)"]:
        print(f"  {name}")

    print("\nPNG textures")
    print_table(
        [
            [tex["name"], f"{tex['width']}x{tex['height']}", tex["size_bytes"]]
            for tex in textures
        ],
        ["name", "dimensions", "bytes"],
    )

    print("\nMaterial JSON texture references")
    for mat in materials:
        print(f"  {mat['name']}")
        if mat["texture_refs"]:
            for slot, texture_name in mat["texture_refs"].items():
                print(f"    {slot}: {texture_name}")
        else:
            print("    textures: -")
        selected = list(mat["important_floats"].items())[:8]
        if selected:
            print("    floats: " + ", ".join(f"{key}={value}" for key, value in selected))


def main() -> None:
    parser = argparse.ArgumentParser(description="Inspect a binary FBX character asset.")
    parser.add_argument("fbx", nargs="?", default="Art_TohsakaRin_00.fbx", help="path to a binary FBX file")
    parser.add_argument("--json", action="store_true", help="emit machine-readable JSON")
    args = parser.parse_args()

    fbx_path = Path(args.fbx)
    root = fbx_path.resolve().parent
    report = inspect_fbx(fbx_path)
    textures = inspect_textures(root)
    materials = inspect_material_json(root)

    if args.json:
        print(json.dumps({"fbx": report, "textures": textures, "materials": materials}, indent=2, ensure_ascii=False))
    else:
        print_report(report, textures, materials)


if __name__ == "__main__":
    main()
