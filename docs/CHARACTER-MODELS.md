# Character models

A hero can wear a rigged 3D model instead of the figure built in code. The game never plays animations
on the model: every frame its bones copy the game's own skeleton (`src/characters/RiggedBody.ts`), so
walking, running, the bow draw, climbing, rolling, emotes and deaths all work without animation files,
and the bow, arrows and feet land where they always did.

## Who wears one now

| Model | Wearer | File |
|---|---|---|
| Kumara, the forest ranger | the hero Kumara, **the hero a new player starts as** | `public/models/ranger.glb` |
| Arun | the hero Arun | `public/models/arun.glb` |
| Elowen, Elf of the Silver Wood | the hero Elowen | `public/models/elowen.glb` |
| Black ronin | the **Black Fletchers'** captains and scouts | `public/models/ronin.glb` |
| Raven | the hero's **crow form**, the colossi's crows and partners' crows (the swarm power's fourteen little crows stay light) | `public/models/raven.glb` |
| Demon lion | the companion **Rakta** (and the hunting companion you raise) | `public/models/lion.glb` |
| Warhorse | the companion **Kalu**, and every horse: ridden, tamed, in traffic, under enemy riders | `public/models/horse.glb` |
| Haunted door, armoured van, smithy (props) | set about **every mission giver** in every land, solid, on open level ground | `public/models/door.glb`, `van.glb`, `house.glb` |
| Elephant (rigged by our build from a static Sketchfab model) | every elephant: wild herds, the Perahera tuskers, the ones you tame and ride, the calf (its caparison and howdah stay) | `public/models/elephant.glb` |
| Market stalls (props) | every city market, chosen by where each stall stands; the meat stalls only in the southern and eastern markets | `public/models/stall-*.glb` |
| Elephant statues (a prop) | a pair beside the square of each Sri Lankan, Khmer, Burmese and Siamese city | `public/models/elephant-statue.glb` |
| Old villager and Grandma (rigged by our build from static Sketchfab models) | the old men and old women of every village and town (grey or white hair) | `public/models/oldman.glb`, `grandma.glb` |
| Mei, Girl from the Margin (Unreal-rigged) | the hero Mei | `public/models/mei.glb` |
| Japanese pagoda (a prop) | Kyōhana's five-storey pagoda | `public/models/pagoda.glb` |
| Clock tower (a prop) | the square of Galle and of Kingsbridge | `public/models/clock-tower.glb` |
| Old stone house (a prop) | about half the outer-town houses of the European towns, fitted to each plot | `public/models/stone-house.glb` |
| Red torii (a prop) | the shrines of Yamato's villages and towns and its wayside shrines (the great lake gate and the path of gates stay built in code) | `public/models/torii.glb` |
| Goblin raider | every **Grunt** enemy, the rank and file (in cutscenes too) | `public/models/goblin.glb` |
| Samurai warrior | the **oni-masked samurai**: the Red Quill cult's captains and Yamato's, and the swordsmen of the Red Quill and of every band in Yamato | `public/models/samurai.glb` |
| Elderly warrior | the **captain** who leads every other human warband | `public/models/elder.glb` |
| Fisherman | the **village men**: at work in the fields and at the water, and in the doorways | `public/models/fisherman.glb` |
| Baby | the **village toddlers** | `public/models/baby.glb` |
| Village boy | the **village children** | `public/models/boy.glb` |
| Village woman | the **village women** | `public/models/woman.glb` |
| Monk | the saffron-robed monks who give quests (Monk Ananda at Sigiriya, Monk Sopheap at Angkor) | `public/models/monk.glb` |
| Musician | the festival **drummers** and the **street musician** of each city | `public/models/musician.glb` |
| Police warrior | the **city watch** who come after you when your notoriety rises, and the **Sellswords'** swordsmen and spearmen | `public/models/guard.glb` |

Either hero model can be worn by any hero under Wardrobe → Style → Body. The Brute, Thrower and Warden,
the village elders, the other monks and the city crowds keep the figure built in code. Far off, villagers
are drawn by the cheap batch as before; only those near the camera wear their model. Until a model has
loaded (it starts loading when the game opens), its wearer shows the old figure.

## What to export

- One `.glb` per character, humanoid, **T-pose**, facing forward.
- **Mixamo bone names** (`mixamorig:Hips`, `mixamorig:LeftArm` ...). Mixamo's auto-rigger, Tripo and
  most AI rigging tools give these.
- Under about 25,000 triangles, one material, textures at 1024 × 1024.
- No animations needed.

## Everyone wears a model

Every person drawn as a full figure wears a rigged model. A look that names none gets the one that fits it
(`shared/dress.ts`): toddlers the baby, children the village boy, saffron robes the monk, other robes the
old warrior, oni masks and lacquered armour the samurai, skirts and long hair the village woman, hoods and
masks the ronin, broad or hatted men the police warrior, and everyone else the fisherman. That covers the
mission givers, allies, rivals, story characters, festival dancers, and the city and road folk nearest the
camera (14 in a city crowd, 6 on the roads). Far off, the cheap batched figures remain. Carts are drawn by
the warhorse, and the goblin raider is the Grunt, Brute (bigger) and Thrower; the Warden keeps its own body.
`HeroModel.autoDress = false` (or `look.ownFigure`) keeps the figure built in code.

## The roster and the companions

Only heroes with a full model can be picked and played (`PLAYABLE` in `shared/heroes.ts`): Kumara,
Elowen and Arun. The other heroes stay in the world as allies, rivals and story characters; a save on one
wakes as Kumara. The old companions (dog, cat, mongoose, peacock, calf) are retired; a save with one wakes
with the lion.

## Animals

Four-legged models (`src/characters/QuadBody.ts`) come from Tripo's animal rigger with loosely named
bones. The legs are found from the skeleton (chains that end near the ground, not the tail), straightened
under the body as the standing pose, and swung by a walk, trot or gallop; the head nods, the tail swishes,
and the lion sits on its haunches when you rest. `back` in `QUADS` is the height at the back in metres.

## Rigging a static person

A T-posed person with no skeleton can be rigged by the same build: it measures the waist (below the arms),
the arm line and span, how far a sleeve hangs, whether there is a gap between the legs, and puts a Mixamo
skeleton in it. The head takes what is above the arms or over the shoulders; a sleeve goes with its arm; a
skirt is shared between both legs and the hips so it sways instead of tearing. A model with several textures
keeps one material per texture.

## Unreal-rigged models

A model with the UE4/UE5 mannequin skeleton (`pelvis`, `spine_01`, `upperarm_l` ...) is read as a Mixamo one:
`RiggedBody` renames its bones on load (`UE_BONES`).

## Third-party models

Models from Sketchfab carry their own licence (read it from the file: `asset.extras` in the glTF). CC BY
4.0 needs the author credited, on the Credits screen and in `public/models/CREDITS.md`. A model with no
skeleton can still walk: the build script that rigged the elephant finds the legs from the shape (low
vertices in four quadrants, the trunk left out), adds hip, knee and foot bones, a head and a tail, and
weights the body by position.

## Trees, rocks and flowers

`public/models/nature.glb` is built from the CC BY "Low poly Stylized Nature Pack" (one 8×8 palette
texture). The build reads which palette cell each face is painted from: trees are split into a trunk (the
brown cells) and a canopy (everything else) and lose their texture, so each land paints them in its own
colours and the seasons still turn the leaves; the small props (a log laid flat along its longest axis,
mushrooms, boulders, desert rocks and a patch of wild flowers) keep the pack's colours baked into their
vertices. Everything is flat-shaded, in metres, base at y = 0. `src/world/NatureModels.ts` loads it;
`Foliage` draws a species with its model (`MODEL_TREES`) once it has loaded, fitted to the species' height
so colliders, the wind and the seasons are as before, and `Ambient` fits each prop to the footprint of the
shape it replaces. Until the file arrives the shapes built in code stand in.

Packs with photographic leaf cards (alpha-textured leaves) are left out: they do not sit with the ink and
toon looks.

## Loading

Every model in `public/models` is Meshopt-compressed (`node scripts/compress-models.mjs` after adding or
replacing one; it skips files done already). Positions stay exact floats, so nothing the build measures
moves; normals, uvs, joints, weights and colours are packed. That took the folder from 35.9 MB to 17 MB.
Every load goes through `loadModel` in `src/core/gltf.ts`, which carries the decoder. The desktop build ships
the models inside the app, so nothing is downloaded there.

Out of the way of play (`src/core/modelLoads.ts`):
- **Behind the loading screen.** Every load is tracked. A land's loading screen ("Calling the people") waits
  for what the land asked for while it was built (props, animals, trees) and for the people every land has
  (you, your companion, the Yaksha brutes, townsfolk and villagers, the human enemies), at most 15 s; on a
  slow connection the figures built in code stand in and the models arrive while you play.
- **Shaders warmed.** A model's shaders are compiled in the background as soon as it is built, so the first
  frame that draws it does not stall.
- **Prefetch.** Once a land is open, the models no land has asked for yet are fetched one by one in idle
  time (web only), and the bytes kept until a model is asked for.
- **Taking turns.** Figures and animals put their model on two a frame, so a crowd whose model has just
  arrived does not all change in one frame.

## Rigs with mistakes

- `capeFix`: cloth or hair weighted to the arms hangs from the shoulders instead (hand bones reach 15% of
  the height, so long fingers stay on the hand).
- `wrist`: where a hand really is when the rigger put its hand bone elsewhere (Elowen's right hand bone sits
  in her hair). That arm is re-weighted by distance to its real segments, the hand rides on the forearm,
  fingertips tied to the body come back to the hand, and hair tied to the arm hangs from the upper back.
- Props (no skeleton) go through `src/world/ModelProps.ts`; meshes over about 20,000 triangles are
  simplified first (meshoptimizer), the torii from 89,000 to 10,700.

## Small bodies

A body much smaller than the skeleton (the baby) gets `height` and `armsFromShoulders`: its legs fit the
skeleton, and its arms reach from its own low shoulders, the skeleton's reach scaled to them.

## Enemies

An enemy model works the same way, on the enemy skeleton. Give it a height in metres in `MODELS`
(`height`), since enemies come in all sizes; the skeleton then takes the model's leg and arm lengths, so
its steps, its reach and the head that arrows hit all match the model. Hit flashes and the red attack
glow show on the model (each enemy gets its own copy of the material).

A weapon in the model's hand is welded to the hand and usually weighted to the head and neck as well,
so it bends when the arm moves. `held` in `MODELS` makes it one rigid piece in the hand: it finds the
weapon's head by a bone it is (wrongly) weighted to, follows the haft from there through the fist to the
pommel, and cuts the faces fusing it to the body. Check the pick in the sandbox with
`?hold=Left,LeftHandThumb3,0.02,0.025&paint=held` (red is the weapon). The weapon then points where the
old club pointed: resting on the shoulder, raised in the wind-up, swung in the strike. A weapon in the
left hand needs `mirror: true` (the enemy skeleton swings its club with the right).

Sandbox switches: `?capefix=0` (no cape fix), `?handfix=1` (move a shoulder pad's stray thumb weight to
the arm), `?hold=...` and `?paint=<bone>|held`.

## Adding one

1. Put it at `sandbox/models/test.glb`, run `npm run dev`, and open `/sandbox/model.html`. Check it as
   exported, in the ink style, and in the poses. `?capefix=0` shows it without the cape fix (weights an
   auto-rigger put on the arms for cloth that hangs from them are moved to the upper back).
2. Shrink it: textures to 1024 and JPEG (for example with glTF-Transform's `textureCompress`).
3. Copy it to `public/models/<id>.glb`.
4. Add it to `MODELS` in `src/characters/RiggedBody.ts`. For a hero's body also add `<id>` to
   `BODY_MODELS` and `BODY_MODEL_NAMES` in `shared/protocol.ts`; for an enemy, set `model` in its body
   look (`src/ai/Yaksha.ts`, `bodyLook`).
5. Either give a hero `model: '<id>'` in `shared/heroes.ts` (with a signature skill in
   `shared/skills.ts` and the name and bio in `src/i18n/content/*.json`), or just pick it under
   **Heroes & Wardrobe → Style → Body**.

A model brings its own clothes and colours, so the wardrobe's hair, outfit and dye options apply only to
the figure built in code. The height slider still works.
