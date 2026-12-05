"""
bake_pbr.py - Cycles PBR normal / roughness / AO map baker for Blender assets.
Usage: blender --background --python bake_pbr.py -- <blend_or_glb> <out_dir> [resolution]
"""
import sys
from pathlib import Path
import bpy


def main():
    argv = sys.argv
    args = argv[argv.index("--") + 1 :]
    src = args[0]
    out_dir = Path(args[1])
    res = int(args[2]) if len(args) > 2 else 2048
    out_dir.mkdir(parents=True, exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    if src.lower().endswith((".glb", ".gltf")):
        bpy.ops.import_scene.gltf(filepath=src)
    else:
        bpy.ops.wm.open_mainfile(filepath=src)

    bpy.context.scene.render.engine = "CYCLES"
    bpy.context.scene.cycles.samples = 64

    for bake_type, suffix in [("NORMAL", "normal"), ("ROUGHNESS", "roughness"), ("AO", "ao")]:
        img = bpy.data.images.new(name=f"bake_{suffix}", width=res, height=res)
        for obj in bpy.context.scene.objects:
            if obj.type == "MESH" and obj.data.materials:
                mat = obj.data.materials[0]
                mat.use_nodes = True
                tex_node = mat.node_tree.nodes.new("ShaderNodeTexImage")
                tex_node.image = img
                mat.node_tree.nodes.active = tex_node
        bpy.ops.object.bake(type=bake_type)
        img.filepath_raw = str(out_dir / f"{suffix}.png")
        img.file_format = "PNG"
        img.save()


if __name__ == "__main__":
    main()
