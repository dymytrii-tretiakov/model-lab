# Model Lab

[Explore the gallery](https://dymytrii-tretiakov.github.io/model-lab/) · [Compare LODs](https://dymytrii-tretiakov.github.io/model-lab/#/compare)

3D models by Dymytrii Tretiakov. Drag to orbit, point at a detail and use the wheel or two-finger trackpad scroll to zoom, pinch to change scale and use the right mouse button to pan. Use the + and − buttons for stepped zoom. Click the percentage to fit the model. Select a surface map to inspect it on the mesh or open the flat map. The web viewer normalizes size and uses distance-based preview LODs. Choose a level manually for direct comparisons.

## Licenses

Software is MIT. Models, textures, animations and previews are [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). For noncommercial reuse, credit Dymytrii Tretiakov, include the gallery and license links, retain existing notices and describe any changes. Each model page includes a copyable credit.

## Clay studies

Open [Anatomy](https://dymytrii-tretiakov.github.io/model-lab/#/category/anatomy) to try a form and play its motion. **Compare forms** keeps each selection independent while linking the cameras, lighting and playback. The GLB download includes all named forms of that study.

For an approved clay study, use `format: "clay-study"` and category `Anatomy` in model.json. Publish only that metadata, preview.webp and a self-contained model.glb under the existing model license. Include a single evaluated surface with a named weight animation for each form. Keep construction layers, references and source scenes private. Reopen the GLB, compare each shape at rest and under load, then run the gallery checks below.

## Publish an approved game model

1. Confirm the asset and every included file are cleared for public redistribution under CC BY-NC 4.0. Exclude source scenes, reference images, local paths and working notes.
2. Add a lowercase slug folder under public/models. Use model.json for name, category, description, front rotation in degrees and background color. Add a transparent preview.webp and a ZIP named after the slug containing only the approved game FBX files, textures and license.
3. Add a self-contained model.glb with attribution in asset.copyright, distinct clip names and mesh node names ending in _LOD0, _LOD1 and so on. Keep one shared rig. Use embedded base color, tangent normal and packed ORM images. For animated objects that move outside the rest pose, set the glTF scene’s `extras.motionBounds` to `[[minX,minY,minZ],[maxX,maxY,maxZ]]` across the full motion in glTF coordinates. Verify the orientation and all transitions in the viewer.
4. Use Node 24+, npm ci, npm run build, npx playwright install chromium and npm test. Set CHROME_BIN for an existing Chromium executable. Use npm run dev for local review. Changes merged into main publish through GitHub Actions.
