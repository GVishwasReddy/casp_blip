# CLASP Dot 3D model

The outside of the device, as shown on the site.

| File | What it is |
| --- | --- |
| `tools/device/build.py` | Builds everything below: shapes, surface maps, .blend and GLB. Edit this one. |
| `tools/device/clasp.blend` | The built model, to open in Blender. Maps are packed inside. Overwritten by each build. |
| `public/models/clasp.glb` | The model the site loads. Maps are embedded. |

Made with Blender 5.2.1 LTS. Rebuild from the `website` folder:

    blender --background --factory-startup --python tools/device/build.py

It takes under a minute and needs no other files or add-ons.
