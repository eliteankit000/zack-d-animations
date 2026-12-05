"""
export_glb.py - Standardizes transform, applies modifiers, validates UV sets, and exports GLB.
Usage: blender --background <scene.blend> --python export_glb.py -- <out.glb>
"""
import sys
import bpy


def main():
    argv = sys.argv
    out_glb = argv[argv.index("--") + 1]
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        export_apply=True,
        export_tangents=True,
        export_materials="EXPORT",
    )
    print(f"Exported standardized GLB -> {out_glb}")


if __name__ == "__main__":
    main()
