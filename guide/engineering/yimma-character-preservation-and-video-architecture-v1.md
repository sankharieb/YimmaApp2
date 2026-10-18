# YIMMA Character Preservation and Video Architecture V1

Research date: 2026-08-08

## Problem and evidence

The production renderer can create a technically valid, coherent educational frame, but two paid six-reference edits failed human review for canonical Yimma identity. Canonical-first ordering, explicit identity instructions, and global high input fidelity did not prevent changes to face, eyes, head, gills, proportions, and silhouette. Scene generation and character preservation must therefore be separate production responsibilities.

## Current repository audit

| Capability | Implemented today | Architecturally possible but not implemented | Unsupported/profile-only |
|---|---|---|---|
| Integrated scene generation | OpenAI production-scene adapter | Other adapters behind the neutral bridge | — |
| Subject-specific/masked edit | — | OpenAI interface and external candidates support masks | Current clients do not submit masks |
| Per-character reference strength | — | Dedicated preservation adapter | Current OpenAI path has only global fidelity |
| Persistent character model | — | Custom trained character element/model | No local training or inference adapter |
| Image-to-video | — | Runway/Luma-class adapter | Video profile has no executable adapter |
| First/last-frame conditioning | — | Runway/Luma-class adapter | No local implementation |
| Motion control | — | Video adapter | No local implementation |

The local mock produces contract artifacts only. The general OpenAI adapter lists animation/video capabilities but executes only image generation/edit methods; declarations are not implementation evidence.

## Provider research

Only official documentation was used.

- OpenAI image generation documents global `input_fidelity` and an image mask, but the YIMMA client currently sends six `image[]` inputs with one global fidelity value and no mask: https://platform.openai.com/docs/api-reference
- Leonardo Phoenix documents a dedicated character reference with `LOW`/`MID`/`HIGH` strength and separate content/image guidance: https://docs.leonardo.ai/docs/phoenix
- Leonardo documents mask-based Canvas inpainting and matching init/mask dimensions: https://docs.leonardo.ai/docs/generate-images-using-canvas-inpainting
- Leonardo documents Character Reference strength, including high resemblance with reduced flexibility, while explicitly warning it is not a perfect-replica guarantee: https://docs.leonardo.ai/docs/generate-images-using-image-to-image-guidance
- Leonardo documents API training for custom Elements/LoRAs intended for consistent characters and visual identities: https://docs.leonardo.ai/docs/train-custom-element-and-generate-images
- Runway documents image-to-video, character-performance operations, first-frame inputs, and reference-driven image/video models: https://docs.dev.runwayml.com/api/ and https://docs.dev.runwayml.com/assets/inputs/
- Luma documents image-to-video plus start and end image keyframes and motion concepts: https://docs.lumalabs.ai/docs/video-generation

## Provider decision matrix

`UNKNOWN` means the official evidence reviewed does not establish the capability for YIMMA's stylized mascot use case.

| Dimension | Current OpenAI image path | Leonardo image/preservation candidate | Runway video candidate | Luma video candidate |
|---|---|---|---|---|
| Character identity consistency | Insufficient in two YIMMA trials | Character Reference + custom Element available; YIMMA result UNKNOWN | Reference/character workflows available; YIMMA result UNKNOWN | UNKNOWN |
| Reference fidelity control | Global high/low | Character strength low/mid/high | Model-dependent | UNKNOWN |
| Subject-specific editing | Not implemented locally | Canvas inpainting documented | Product/video workflows exist; generic masked character edit UNKNOWN | UNKNOWN |
| Mask support | Interface supports; local adapter does not | Documented Canvas masks | UNKNOWN | UNKNOWN |
| Pose control | Prompt/reference only | Pose guidance documented on compatible models | Motion/reference model-dependent | Prompt/concepts |
| Teaching-action preservation | Strong scene result, not guaranteed by edits | Must be proven with protected mask | First-frame conditioning helps; must test contact stability | Keyframes help; must test contact stability |
| Composition preservation | Strong initial scene; masked path not implemented | Init image + region mask candidate | First-frame conditioned animation | Start/end keyframes |
| Image quality | Proven technically strong | Promising; YIMMA UNKNOWN | Image generation available; not selected for preservation V1 | Not evaluated for still preservation |
| Image-to-video | Not implemented locally | UNKNOWN/not selected | Documented | Documented |
| Video character consistency | Not implemented | UNKNOWN | Candidate; requires bake-off | UNKNOWN; requires bake-off |
| Motion control | Not implemented | Not selected | Documented model-dependent controls | Prompt/concepts and keyframes |
| API maturity | Current integration works | Public REST API | Public API/SDK | Public API |
| Latency | About one minute in observed YIMMA calls | UNKNOWN | Asynchronous; UNKNOWN for YIMMA | Asynchronous; UNKNOWN for YIMMA |
| Cost | Paid per image; exact current cost not recorded | Token/subscription characteristics UNKNOWN here | Credit-based; dollar cost plan-dependent | UNKNOWN |
| Integration complexity | Already integrated | Medium/high: upload, mask, guidance, polling | Medium: upload, task polling, download | Medium: CDN URLs, polling, download |
| Vendor lock-in risk | Medium | Medium/high if custom Element used | Medium | Medium |

## Decision: architecture C, with two provider roles

Use the smallest architecture that meets the evidence:

1. **Scene composition provider** — keep the existing provider-neutral ProductionSceneRenderer and current OpenAI adapter for learner/environment/action composition.
2. **Character preservation provider** — add a separate `ProductionCharacterPreservationRequest` adapter. The first implementation candidate is Leonardo because its official API documents masks, explicit character-reference strength, pose/content guidance, and trainable custom Elements. It is not production-selected until a capability probe proves mask + strong Yimma conditioning can coexist while protecting the learner/contact/composition.
3. **ApprovedProductionFrame gate** — only a human-approved preserved frame may become an animation source.
4. **Video provider** — initially evaluate Runway image-to-video against Luma keyframe generation using the same neutral `ProductionSceneAnimationRequest`. Do not select by marketing claims; run a controlled identity/contact/continuity bake-off after approved frames exist.

The current OpenAI adapter remains useful for scene composition. It is no longer assigned responsibility for deterministic Yimma reconstruction.

## Long-term Yimma identity strategy

Yimma should not be generated from scratch in every scene. Use a hybrid of canonical production assets, subject-specific masked preservation, and—after a curated dataset exists—a persistent trained character identity mechanism.

One front image is insufficient for hundreds of scenes and clips. Define a controlled `CanonicalYimmaReferencePack` with identity views (`front`, `three_quarter_left`, `three_quarter_right`, `side_left`, `side_right`, `back`), expression anchors (`neutral`, `smile`, `talk`), and general motion anchors (`point`, `reach`, `hold`, `walk`, `sit`). This pack is identity/geometry evidence, not a library of hundreds of lesson-specific poses. Brains continue to request semantic actions; downstream preservation and animation systems synthesize performance.

## Character preservation design

`ProductionCharacterPreservationRequest` carries the canonical lock, source scene, desired semantic performance, contact and occlusion constraints, protected scene regions, one editable character region, continuity, and mandatory preservation flags. A provider adapter may translate those fields into mask, character-reference, strength, model, and task parameters. `ProductionCharacterPreservationResult` never converts provider completion into identity approval.

## Approved production frames

`ApprovedProductionFrame` is a gate, not a generated media type. Animation eligibility requires technical inspection, human visual review, Yimma identity, learner identity, teaching action, required contact, and scene integration all to pass. Publication approval remains separate.

## Frame-to-video path

An approved frame becomes the mandatory first-frame condition for `ProductionSceneAnimationRequest`. The request holds semantic character/object motions, camera motion, contact constraints, identity locks, continuity state, narration timing, transition intent, and an optional approved last-frame target. Provider adapters translate this to specific video APIs. Narration, sound, captions, transitions, and MP4 assembly remain later stages.

## Scene 3 to Scene 4 continuity

Scene 4 inherits the approved Scene 3 preservation evidence: canonical lock/version/fingerprint, learner continuity, exact hairbrush binding, bathroom/layout fingerprint, lighting and palette, camera language, subject scale/position, and the Scene 3 end contact state. Scene 4 changes only the teaching-action phase from top-of-hair contact to the downward stroke. It cannot use a Scene 3 frame that merely completed provider execution.

## Risks

- Character reference and custom training improve consistency but do not guarantee exact identity.
- Mask boundaries can cause seams or lighting mismatch; deterministic technical checks and human review remain mandatory.
- A trained character element introduces dataset quality, versioning, provider-lock-in, and retraining concerns.
- Image-to-video can drift identity or break brush contact even from an approved first frame.
- Vendor features and pricing change; capability records need dated verification.

## Migration plan

Keep all current contracts, Studio assets, lineage, quality gates, and generated artifacts. Insert preservation after scene composition and before approval. Insert animation only after approval. Existing provider profiles remain descriptive until an executable adapter and contract tests prove each capability.

## Sprint 5.4 recommendation

Implement one provider-neutral `ProductionCharacterPreservationAdapter` interface and a Leonardo candidate adapter in **dry-run/capability-probe mode first**. Prove that one request can combine: source Scene 3 init image, a Yimma-only mask, canonical Yimma Character Reference at high strength, compatible pose guidance, exact 1024×768 output, and explicit protection of learner/brush/contact/composition. Persist the translated request without secrets and add a no-network fixture test. Only after the API accepts this combination should Michel authorize one paid preservation trial. Do not begin video integration in Sprint 5.4.
