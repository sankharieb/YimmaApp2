# Production Lesson Video Pipeline V1

YIMMA's production renderer is Phase A of a time-based educational lesson pipeline. A still frame is an approved visual source for later animation; it is not the final product and is never publish-approved by the renderer.

## Target architecture

```text
Caregiver Request
        ↓
YIMMA Lesson Intelligence
        ↓
ProductionLessonPackage
        ↓
Production Scene Renderer
        ↓
Approved Scene Frames
        ↓
Scene Animation Engine
        ↓
Scene Clips
        ↓
Narration / Captions / Timing
        ↓
Video Assembly Engine
        ↓
Final MP4
        ↓
Human Review
        ↓
Child Lesson Player
```

## Delivery phases

- Phase A — Integrated production still frames: create coherent scenes from structured teaching actions and approved Studio references. Preserve identity, continuity, action states, motion intent, artifact lineage, and quality-gate expectations.
- Phase B — Image-to-motion / scene animation: animate approved frames while locking character identity, environment layout, object continuity, and teaching relationships.
- Phase C — Per-scene clip generation: produce duration-bounded clips with deterministic scene and continuity identifiers.
- Phase D — Narration generation: generate child-safe narration from the approved lesson script without changing teaching semantics.
- Phase E — Caption timing: align accessible captions to narration and action windows while respecting frame-safe areas.
- Phase F — Clip transition assembly: connect clips using continuity-preserving transitions and intentional lesson pacing.
- Phase G — Final MP4 render: combine clips, narration, captions, timing, and transitions into a traceable final media artifact.
- Phase H — Human review and publish: quality, clinical, identity, sensory-safety, and editorial review must approve the final artifact before publishing.

The production scene renderer requests the provider-neutral `productionIntegratedSceneV1` capability. It cannot fall back to the legacy Sharp compositor or a lower-quality image mode. Missing Studio references or provider capability block execution honestly. `videoReadyMetadata` carries action start/end state, motion intent and path, continuity fingerprints, duration guidance, camera state, and transition intent forward so Phase A is not a still-image dead end.
