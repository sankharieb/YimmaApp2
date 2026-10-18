# Yimma Engineering Strategy v1

## Yimma Production Rendering Strategy

## Status
Engineering design only. No production code, app behavior, caregiver workflows, lesson player behavior, proxy behavior, rendering behavior, provider adapter behavior, Knowledge Graph behavior, architecture documents, or existing engineering documents are modified in this phase.

## 1. Purpose
This document defines the rendering quality strategy for production-quality Yimma visuals.

It answers:

> What visual standard should Yimma target, and what rendering paths are acceptable for prototype versus production use?

The goal is not generic image generation. The goal is a trusted, cinematic, reusable educational character experience.

## 2. Product Rendering Requirement
Yimma must feel like a premium animated character suitable for repeated educational use.

The production target is:

- cinematic 3D quality
- soft studio lighting
- emotionally rich but calm expression
- premium material rendering
- consistent face
- consistent eyes
- consistent smile
- consistent proportions
- consistent colors
- same trusted character every time

## 3. Quality Target

### 3.1 Visual Benchmark
The target quality should be described as:

- premium children’s animated film quality
- Leonardo-quality or equivalent high-fidelity still-image quality
- Pixar-style softness and polish as an aspirational benchmark
- warm, autism-friendly educational tone

### 3.2 Required Character Fidelity
Yimma must preserve:

- face identity
- head shape
- eye size and spacing
- iris color and gloss
- freckles
- cheek blush
- mouth shape
- gill shape
- body proportions
- silhouette
- material quality

### 3.3 Required Scene Quality
Production-quality scenes must show:

- integrated character placement
- natural object placement
- clear educational action
- simple, readable environment
- no poster composition
- no sticker composition
- no flashcard layout

## 4. Lighting Strategy

### 4.1 Approved Lighting Characteristics
Yimma should be rendered with:

- warm cinematic key light
- soft fill light
- child-safe shadow softness
- gentle edge separation
- no harsh contrast
- no cold horror lighting

### 4.2 Scene Mood
The lighting should communicate:

- safety
- encouragement
- emotional warmth
- focus without overstimulation

## 5. Material Strategy

### 5.1 Skin and Surface Treatment
Yimma should use:

- soft subsurface-like skin quality
- gentle surface shading
- polished but not plastic-looking materials
- consistent blush softness
- soft gill color falloff

### 5.2 Eye Treatment
Eyes should remain:

- large
- glossy
- expressive
- friendly
- consistent in iris color and reflection style

## 6. Character Safety Rules
Yimma must never appear with:

- horror textures
- overly realistic wet skin
- harsh uncanny realism
- aggressive facial expressions
- unstable anatomy
- generic mascot substitutions
- costume redesigns unless explicitly approved

## 7. Provider Strategy

### 7.1 Option 1 — OpenAI Image Path for Prototype Scenes
OpenAI scene-image generation can remain useful for:

- prototype scene exploration
- prompt and layout experimentation
- internal testing
- rapid iteration

Limitations:

- weaker character identity lock
- risk of mascot drift
- variable scene integration quality
- insufficient guarantee for production-grade visual continuity

### 7.2 Option 2 — Leonardo or Equivalent High-Fidelity Image Provider
High-fidelity image providers may be better suited for:

- hero-quality scene generation
- stronger style consistency
- premium material quality
- more polished cinematic stills

Engineering requirement:
Any external provider must still consume locked Yimma character assets rather than reinventing Yimma from prompts.

### 7.3 Option 3 — Future Video Provider
Future video providers may support:

- shot-to-shot motion
- animation continuity
- timing consistency
- teaching-action continuity

Video providers must inherit Yimma identity from the Character Asset Library, not from free-form prompts.

### 7.4 Option 4 — Future 3D or Rigged Character Pipeline
The strongest long-term production path may include:

- rigged Yimma character assets
- reusable poses and expressions
- lighting-controlled scenes
- deterministic compositing
- animation-ready cinematic outputs

This option best supports:

- consistency
- reusability
- video readiness
- future personalization

## 8. Prototype vs Production Separation

### 8.1 Prototype Mode
Prototype mode may allow:

- generated scenes with weaker identity guarantees
- planning images
- early experimentation

Prototype mode must be explicitly labeled and must never be mistaken for production quality.

### 8.2 Production Mode
Production mode requires:

- locked Yimma identity
- approved asset inputs
- approved quality thresholds
- clear action readability
- consistent emotional safety
- repeatable results across scenes

## 9. Recommendation
OpenAI can remain useful for planning and prototype scene generation, but Yimma identity should be protected through a locked character asset workflow or a provider that supports stronger character consistency.

Production Yimma should not depend on one-shot prompt recreation of character identity.

The recommended direction is:

1. keep OpenAI for prototype scene ideation and early reference-conditioned testing
2. establish Character Asset Library as the source of truth
3. move hero-quality stills toward higher-fidelity provider or locked compositor paths
4. prepare for future rigged-character and video workflows

## 10. Failure Conditions
The rendering strategy should reject or downgrade outputs that produce:

- generic axolotl replacements
- flat sticker visuals
- poster layouts
- weak educational action clarity
- inconsistent face
- unstable proportions
- poor emotional safety

## 11. Quality Tier Matrix

### 11.1 Tier Definitions
- `prototype`: engineering-only exploration, mock paths, or low-trust provider experiments
- `production`: acceptable official still-image generation with identity safeguards
- `cinematic`: premium stills or short-form motion-ready visual targets
- `hero`: top-tier marketing, canonical, or flagship lesson quality

### 11.2 Provider Expectations
- local mock paths should remain `prototype` only
- reference-conditioned still-image generation may satisfy `production`
- stronger still-image providers or locked compositor paths should target `cinematic`
- flagship visuals and future video-ready assets should target `hero`

## 12. Identity Validation Lifecycle

### 12.1 Pre-Provider Validation
Before provider execution, the system should validate:

- canonical asset exists
- approved references exist
- requested quality tier is allowed
- selected provider is compatible
- identity lock requirements are satisfied

### 12.2 Execution Diagnostics
Execution diagnostics should include:

- character id
- asset version
- quality tier
- provider compatibility status
- identity validation status
- canonical asset hash
- approved reference set
- provider eligibility

### 12.3 Post-Generation Validation
Later phases should validate generated outputs for identity fidelity and scene quality before approval.

## 13. Engineering Readiness Requirements
Before production rendering rollout, the system should have:

- Character Asset Library v1
- approved Yimma asset pack
- prototype vs production mode distinction
- identity fidelity thresholds
- visual quality review checklist
- provider capability matrix
- scene-action readability checks
- future video compatibility plan

## 14. Non-Goals
This strategy does not:

- implement provider switching
- implement video generation
- implement rigging
- implement verification code
- replace current runtime immediately

It only establishes the production visual direction and provider strategy boundaries.
