# Yimma Stable State Checkpoint

Date: 2026-05-19

## Current Stable State

- Core DrawingBrain 8-family animation milestone locked.
- Shared DrawingBrain exists and is the active interpretation foundation.
- App, server, and provider parity is working for the current DrawingBrain path.
- These routed families are working in the stable path:
  - `car`
  - `flower`
  - `cloud`
  - `bird`
  - `plane`
  - `fish`
  - `rocket`
  - `abstract_magic`
- The provider quality-tuning pass was reverted after it caused blank animation regression.
- Provider renderer output is non-empty again after rollback.
- DrawingBrain foundation and parity fixes are intended to remain intact.
- True real-device phone validation is still pending and tracked in [DEVICE_QA_CHECKLIST.md](/C:/dev/yimmaapp2-yms87a1fxzrcwyeckuo/DEVICE_QA_CHECKLIST.md).

## Warning

Do not modify provider renderer hero placement, scale, motion overlays, or world-detail overlays without fixture validation and visual validation.

The last blank-animation regression came from provider renderer/family quality-tuning changes, not from DrawingBrain routing.

Future work must not modify more than one render family per pass unless this regression checklist is run before and after.

## Minimal Regression Checklist

Run these checks after any renderer or family change:

1. `node --check` on touched provider renderer/family files.
2. Smoke test `car`.
3. Smoke test `flower`.
4. Smoke test `abstract_magic`.
5. Confirm generated `poster`, `frame`, and `mp4` files exist and are non-zero.

For the locked 8-family milestone, run the automated regression script:

- `npm run regression:8-family`

For the expanded stable drawing-family set including `tree`, `house`, and `person`, run:

- `npm run regression:drawing-families`

It verifies:
- `node --check` for all eight family files
- smoke test output for all eight families
- expected `family`, `worldFamily`, and `worldVariant`
- expected `renderFamily`
- non-zero `poster`, `frame`, and `mp4`
- child-facing `Magic Shapes` label guard
- clear overall `PASS` / `FAIL` summary

The expanded drawing-family regression verifies the same checks for:
- `flower`
- `car`
- `cloud`
- `bird`
- `plane`
- `fish`
- `rocket`
- `abstract_magic`
- `tree`
- `house`
- `person`

## Known Good Recovery Point

This checkpoint is the recovery point where:

- routing works
- parity fixes remain in place
- child-facing UI does not depend on technical labels
- provider-generated animation assets are visible and non-empty

## Verified Safe Increment

- 2026-05-19: `flower` received a verified micro-quality pass in [server/provider-service/src/engine/families/flowerFamily.js](/C:/dev/yimmaapp2-yms87a1fxzrcwyeckuo/server/provider-service/src/engine/families/flowerFamily.js) only.
- Scope stayed isolated to flower family config: slightly better grounding, gentler sway, softer garden palette, and slightly reduced overlay scale.
- Verification passed:
  - `node --check server/provider-service/src/engine/families/flowerFamily.js`
  - flower smoke test
  - generated `poster`, `frame`, and `mp4` files are non-zero
  - world remains `garden_world`
  - animation output remains visible and non-empty

- 2026-05-19: `car` received a verified micro-quality pass in [server/provider-service/src/engine/families/carFamily.js](/C:/dev/yimmaapp2-yms87a1fxzrcwyeckuo/server/provider-service/src/engine/families/carFamily.js) only.
- Scope stayed isolated to car family config: tighter road grounding, slightly calmer scaling, gentler forward-feel motion, and slightly warmer road atmosphere.
- Verification passed:
  - `node --check server/provider-service/src/engine/families/carFamily.js`
  - car smoke test
  - generated `poster`, `frame`, and `mp4` files are non-zero
  - world remains `transport_world`
  - animation output remains visible and non-empty

- 2026-05-19: `cloud` received a verified micro-quality pass in [server/provider-service/src/engine/families/cloudFamily.js](/C:/dev\yimmaapp2-yms87a1fxzrcwyeckuo/server/provider-service/src/engine/families/cloudFamily.js) only.
- Scope stayed isolated to cloud family config: tighter sky placement, gentler floating motion, slightly softer sky/cloud atmosphere, and slightly reduced overlay scale.
- Verification passed:
  - `node --check server/provider-service/src/engine/families/cloudFamily.js`
  - cloud smoke test
  - generated `poster`, `frame`, and `mp4` files are non-zero
  - world remains `sky_world`
  - animation output remains visible and non-empty

- 2026-05-20: `bird` received a verified micro-quality pass in [server/provider-service/src/engine/families/birdFamily.js](/C:/dev/yimmaapp2-yms87a1fxzrcwyeckuo/server/provider-service/src/engine/families/birdFamily.js) only.
- Scope stayed isolated to bird family config: slightly tighter upper-sky anchoring, gentler lateral flight motion, slightly softer sky atmosphere, and slightly reduced overlay scale.
- Verification passed:
  - `node --check server/provider-service/src/engine/families/birdFamily.js`
  - bird smoke test
  - generated `poster`, `frame`, and `mp4` files are non-zero
  - world remains `sky_world`
  - animation output remains visible and non-empty

- 2026-05-20: `plane` received a verified micro-quality pass in [server/provider-service/src/engine/families/planeFamily.js](/C:/dev/yimmaapp2-yms87a1fxzrcwyeckuo/server/provider-service/src/engine/families/planeFamily.js) only.
- Scope stayed isolated to plane family config: slightly tighter sky-travel placement, gentler forward glide, clearer local trail styling, and slightly reduced overlay scale.
- Verification passed:
  - `node --check server/provider-service/src/engine/families/planeFamily.js`
  - plane smoke test
  - generated `poster`, `frame`, and `mp4` files are non-zero
  - world remains `sky_travel_world`
  - animation output remains visible and non-empty

- 2026-05-20: `fish` received a verified micro-quality pass in [server/provider-service/src/engine/families/fishFamily.js](/C:/dev/yimmaapp2-yms87a1fxzrcwyeckuo/server/provider-service/src/engine/families/fishFamily.js) only.
- Scope stayed isolated to fish family config: slightly tighter underwater placement, gentler swim motion, clearer underwater palette, and slightly reduced overlay scale.
- Verification passed:
  - `node --check server/provider-service/src/engine/families/fishFamily.js`
  - fish smoke test
  - generated `poster`, `frame`, and `mp4` files are non-zero
  - world remains `underwater_world`
  - animation output remains visible and non-empty

- 2026-05-20: `rocket` received a verified micro-quality pass in [server/provider-service/src/engine/families/rocketFamily.js](/C:/dev/yimmaapp2-yms87a1fxzrcwyeckuo/server/provider-service/src/engine/families/rocketFamily.js) only.
- Scope stayed isolated to rocket family config: slightly tighter upper-space placement, gentler upward launch motion, richer space atmosphere, and slightly reduced overlay scale.
- Verification passed:
  - `node --check server/provider-service/src/engine/families/rocketFamily.js`
  - rocket smoke test
  - generated `poster`, `frame`, and `mp4` files are non-zero
  - world remains `space_world`
  - animation output remains visible and non-empty

- 2026-05-20: `abstract_magic` received a verified micro-quality pass in [server/provider-service/src/engine/families/abstractMagicFamily.js](/C:/dev/yimmaapp2-yms87a1fxzrcwyeckuo/server/provider-service/src/engine/families/abstractMagicFamily.js) only.
- Scope stayed isolated to Magic Shapes family config: slightly tighter central placement, gentler float motion, softer magic atmosphere, and slightly reduced overlay scale.
- Verification passed:
  - `node --check server/provider-service/src/engine/families/abstractMagicFamily.js`
  - abstract-magic smoke test
  - generated `poster`, `frame`, and `mp4` files are non-zero
  - world remains `magic_world`
  - animation output remains visible and non-empty
  - child-facing label remains `Magic Shapes`

- 2026-05-20: `tree` was added as an isolated new family without changing the locked 8-family behavior.
- Scope stayed minimal:
  - aligned shared DrawingBrain tree parity to `worldVariant: "tree"`
  - normalized provider tree clip to `engine-tree-v1`
  - strengthened tree-only shared brain scoring so the tree fixture resolves to the tree family instead of creative fallback
- Verification passed:
  - `node --check shared/drawingBrainCore.js`
  - `node --check server/provider-service/src/engine/families/treeFamily.js`
  - tree smoke test
  - generated `poster`, `frame`, and `mp4` files are non-zero
  - tree resolves to `family: "tree"`, `worldFamily: "nature_world"`, `worldVariant: "tree"`
  - `npm run regression:8-family` remains `SUMMARY: PASS`

- 2026-05-20: `house` was aligned as an isolated new family without changing existing family behavior.
- Scope stayed minimal:
  - aligned shared DrawingBrain house parity to `worldFamily: "cozy_world"` and `worldVariant: "house"`
  - aligned provider explicit override parity to `worldFamily: "cozy_world"`
  - normalized provider house clip to `engine-house-v1`
  - strengthened house-only shared brain scoring so the house fixture resolves to the house family instead of creative fallback
- Verification passed:
  - `node --check shared/drawingBrainCore.js`
  - `node --check server/provider-service/src/engine/analyzeDrawing.js`
  - `node --check server/provider-service/src/engine/families/houseFamily.js`
  - house smoke test
  - generated `poster`, `frame`, and `mp4` files are non-zero
  - house resolves to `family: "house"`, `renderFamily: "house"`, `worldFamily: "cozy_world"`, `worldVariant: "house"`
  - `npm run regression:drawing-families` remains `SUMMARY: PASS`

- 2026-05-20: `person` was aligned as an isolated new family without changing existing family behavior.
- Scope stayed minimal:
  - aligned shared DrawingBrain person parity to `worldFamily: "playground_world"` and `worldVariant: "person"`
  - aligned provider explicit override parity to `worldFamily: "playground_world"`
  - normalized provider person clip to `engine-person-v1`
- Verification passed:
  - `node --check shared/drawingBrainCore.js`
  - `node --check server/provider-service/src/engine/analyzeDrawing.js`
  - `node --check server/provider-service/src/engine/families/personFamily.js`
  - person smoke test
  - generated `poster`, `frame`, and `mp4` files are non-zero
  - person resolves to `family: "person"`, `renderFamily: "person"`, `worldFamily: "playground_world"`, `worldVariant: "person"`
  - `npm run regression:drawing-families` remains `SUMMARY: PASS`
