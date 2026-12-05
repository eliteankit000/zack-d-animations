# PBR MATERIAL STANDARD

**Modules:** `src/materials/PBRMaterialEngine.ts`, `src/materials/TextureEngine.ts`, `src/core/GLBAssetLoader.ts`  
**Audit Reference:** `MATERIAL_TEXTURE_AUDIT.md` (`DEF-MAT-01..03`)

## 1. Elimination of Uniform Plastic Appearance

Prior builds stacked `clearcoat` across diverse materials and constrained procedural maps to low `512px` grids. The refactored material pipeline distinguishes optical properties per physical class using `THREE.MeshPhysicalMaterial` with distinct albedo, roughness, metalness, bump/normal, sheen, transmission, and micro-variation maps:

| Material Preset | Metalness | Roughness Range | Clearcoat | Special Physical Properties |
| --- | --- | --- | --- | --- |
| `skin` | `0.0` | `0.48–0.65` | `0.0` (eliminated) | Subtle warm sheen/pore micro-bump, subsurface softness without plastic glare |
| `organic-tissue` | `0.0` | `0.32–0.44` | `0.28–0.40` | Moist biological specular highlight + organic bump ripples |
| `brushed-metal` / `polished-steel` | `0.90–0.96` | `0.14–0.32` | `0.0–0.15` | Directional brushed micro-scratches & roughness map contrast |
| `copper-brass` | `0.92` | `0.18–0.28` | `0.0` | Metallic conductor tint + subtle patina roughness variation |
| `ceramic` | `0.0` | `0.10–0.18` | `0.55–0.75` | Glazed porcelain specular coat + warm ceramic albedo |
| `fabric-cotton` / `fabric-wool` | `0.0` | `0.85–0.95` | `0.0` | High-sheen microfiber (`sheen > 0.55`), weave bump & zero glossy plastic reflection |
| `hardwood` | `0.0` | `0.45–0.68` | `0.08–0.20` | Directional grain diffuse + roughness + bump at up to `1024px` procedural grid |
| `rubber` / `plastic-matte` | `0.0` | `0.68–0.90` | `0.0` | Fine stippled micro-bump, zero metallic/plastic mirror glaze |
| `medical-glass` | `0.0` | `0.06–0.12` | `0.2` | `transmission`/`opacity` configured for clean X-ray silhouette readability |

## 2. Procedural Texture Resolution & UV Hygiene

- `TextureEngine` supports up to `1024x1024` procedural PBR maps (`maxSynthGrid = 1024`) with seeded deterministic PRNG (`hashString` / mulberry32).
- `GLBAssetLoader` enforces `THREE.SRGBColorSpace` on diffuse/emissive maps (`NoColorSpace` / linear on normal, roughness, metalness, AO maps) and injects planar/box UVs on any mesh geometry lacking a `uv` attribute so bump/roughness maps never silently fail.
- Integrated-GPU safety keeps texture anisotropy capped cleanly (`<= 8`) while preserving sharp grazing-angle floors and tables.
