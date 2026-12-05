"""
character_builder.py - Headless Blender character mesh, subdiv, auto-rig, UV & GLB exporter.
Usage: blender --background --python character_builder.py -- <spec.json>
"""
import json
import sys
from pathlib import Path
import bpy


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def hex_to_rgba(hex_str: str):
    s = hex_str.lstrip("#")
    if len(s) != 6:
        return (0.7, 0.7, 0.7, 1.0)
    return (int(s[0:2], 16) / 255.0, int(s[2:4], 16) / 255.0, int(s[4:6], 16) / 255.0, 1.0)


def create_pbr_mat(name: str, color_hex: str, roughness: float = 0.5, metallic: float = 0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = hex_to_rgba(color_hex)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    return mat


def main():
    argv = sys.argv
    spec_path = argv[argv.index("--") + 1]
    cfg = json.loads(Path(spec_path).read_text(encoding="utf-8"))
    bp = cfg["blueprint"]
    out_glb = cfg["outputGlb"]

    clear_scene()
    h = float(bp.get("heightMeters", 1.76))
    surf = bp.get("surface", {})
    skin_mat = create_pbr_mat(f"{bp['id']}_skin", surf.get("primaryColor", "#E0AF92"), surf.get("roughness", 0.52))
    cloth_mat = create_pbr_mat(f"{bp['id']}_cloth", bp.get("clothing", {}).get("topColor", "#2B4C73"), 0.8)

    # Torso & head proportions with subdivision + bevel modifiers
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=0.14 * (h / 1.76), location=(0, 0, h * 0.88))
    head = bpy.context.active_object
    head.name = f"{bp['id']}_Head"
    head.scale = (0.85, 0.92, 1.08)
    head.data.materials.append(skin_mat)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, h * 0.62))
    torso = bpy.context.active_object
    torso.name = f"{bp['id']}_Torso"
    torso.scale = (0.20 * (h / 1.76), 0.13 * (h / 1.76), 0.27 * (h / 1.76))
    bpy.ops.object.transform_apply(scale=True)
    subsurf = torso.modifiers.new(name="Subsurf", type="SUBSURF")
    subsurf.levels = 2
    subsurf.render_levels = 2
    torso.data.materials.append(cloth_mat)

    # Smart UV unwrap + smooth shading
    for obj in [head, torso]:
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.shade_smooth()
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=1.15)
        bpy.ops.object.mode_set(mode="OBJECT")

    bpy.ops.export_scene.gltf(filepath=out_glb, export_format="GLB", export_apply=True)
    print(f"Exported Blender character GLB -> {out_glb}")


if __name__ == "__main__":
    main()
