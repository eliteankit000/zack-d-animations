"""
object_builder.py - Headless Blender parametric object generator with Bevel, Subsurf, Smart UV & GLB export.
Usage: blender --background --python object_builder.py -- <obj.spec.json>
"""
import json
import sys
from pathlib import Path
import bpy


def main():
    argv = sys.argv
    spec_path = argv[argv.index("--") + 1]
    cfg = json.loads(Path(spec_path).read_text(encoding="utf-8"))
    bp = cfg["blueprint"]
    out_glb = cfg["outputGlb"]

    bpy.ops.wm.read_factory_settings(use_empty=True)
    w, h, d = [float(x) for x in bp.get("dimensionsM", [0.5, 0.5, 0.5])]

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, h * 0.5))
    obj = bpy.context.active_object
    obj.name = bp["id"]
    obj.scale = (w, d, h)
    bpy.ops.object.transform_apply(scale=True)

    bev = obj.modifiers.new(name="Bevel", type="BEVEL")
    bev.width = float(bp.get("proportions", {}).get("bevelRadiusM", 0.008))
    bev.segments = 3

    bpy.ops.object.shade_smooth()
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project()
    bpy.ops.object.mode_set(mode="OBJECT")

    bpy.ops.export_scene.gltf(filepath=out_glb, export_format="GLB", export_apply=True)
    print(f"Exported Blender object GLB -> {out_glb}")


if __name__ == "__main__":
    main()
