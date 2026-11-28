# Character models

A hero can wear a rigged 3D model instead of the figure built in code. The game never plays animations
on the model: every frame its bones copy the game's own skeleton (`src/characters/RiggedBody.ts`), so
walking, running, the bow draw, climbing, rolling, emotes and deaths all work without animation files,
and the bow, arrows and feet land where they always did.

## What to export

- One `.glb` per character, humanoid, **T-pose**, facing forward.
- **Mixamo bone names** (`mixamorig:Hips`, `mixamorig:LeftArm` ...). Mixamo's auto-rigger, Tripo and
  most AI rigging tools give these.
- Under about 25,000 triangles, one material, textures at 1024 × 1024.
- No animations needed.

## Adding one

1. Put it at `sandbox/models/test.glb`, run `npm run dev`, and open `/sandbox/model.html`. Check it as
   exported, in the ink style, and in the poses. `?capefix=0` shows it without the cape fix (weights an
   auto-rigger put on the arms for cloth that hangs from them are moved to the upper back).
2. Shrink it: textures to 1024 and JPEG (for example with glTF-Transform's `textureCompress`).
3. Copy it to `public/models/<id>.glb`.
4. Add `<id>` to `BODY_MODELS` and `BODY_MODEL_NAMES` in `shared/protocol.ts`, and to `FILES` in
   `src/characters/RiggedBody.ts`.
5. Either give a hero `model: '<id>'` in `shared/heroes.ts` (with a signature skill in
   `shared/skills.ts` and the name and bio in `src/i18n/content/*.json`), or just pick it under
   **Heroes & Wardrobe → Style → Body**.

A model brings its own clothes and colours, so the wardrobe's hair, outfit and dye options apply only to
the figure built in code. The height slider still works.
