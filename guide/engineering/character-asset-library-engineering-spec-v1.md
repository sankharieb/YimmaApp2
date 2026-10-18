# Yimma Engineering Spec v1

## Character Asset Library Engineering Specification

## Status
Engineering design only. No production code, app behavior, caregiver workflows, lesson player behavior, proxy behavior, rendering behavior, provider adapter behavior, Knowledge Graph behavior, architecture documents, or existing engineering documents are modified in this phase.

## 1. Purpose
This document defines the Character Asset Library v1 for Yimma.

The Character Asset Library answers:

> How is Yimma preserved as a permanent digital actor instead of regenerated from scratch?

It exists to protect identity, quality, and reuse across lessons, scenes, providers, and future animation systems.

Yimma must not be treated as a loose prompt description. Yimma must be treated as a locked character asset system with approved references, approved variations, approved quality standards, and explicit governance.

## 2. Why Yimma Must Not Be Regenerated From Scratch

### 2.1 Current Failure Pattern
One-shot provider generation creates recurring risks:

- mascot identity drift
- generic axolotl substitutions
- unstable proportions
- inconsistent eyes, smile, freckles, and gills
- flat or sticker-like rendering
- poor reusability across scenes
- weak animation and video readiness

### 2.2 Product Risk
If Yimma changes between lessons, children may experience:

- loss of trust
- reduced recognition
- confusion
- weaker emotional safety
- reduced educational continuity

### 2.3 Engineering Decision
Yimma is a reusable character system, not a scene-specific generation artifact.

All future production-quality media must inherit Yimma identity from canonical assets first, then use providers only as environment, scene, or motion helpers where appropriate.

## 3. Core Principle

### 3.1 Digital Actor Rule
Yimma is a digital actor, not a prompt description.

### 3.2 Identity Rule
Yimma identity is sacred. No provider may redesign Yimma.

### 3.3 Asset Ownership Rule
Canonical Yimma identity must live inside an approved internal asset library owned by Yimma engineering and creative approval workflows.

## 4. Canonical Mascot Source Assets

### 4.1 Canonical Source of Truth
The Character Asset Library must define one approved canonical source pack for Yimma identity.

At minimum, the library must support:

- front reference
- three-quarter left reference
- three-quarter right reference
- side left reference
- side right reference
- neutral expression reference
- smile expression reference
- expression sheet
- color/material reference

### 4.2 Fallback Rule
If the full canonical pack is incomplete, the system may use a temporary approved fallback reference for prototype work only.

Prototype fallback must be explicitly labeled as fallback and must not silently become production canon.

### 4.3 Immutable Identity Traits
Canonical assets must preserve:

- pale pink body
- large glossy purple or lavender eyes
- forehead freckles
- soft cheek blush
- gentle closed-mouth smile
- side gill frills with lilac and lavender tones
- rounded child-friendly proportions
- soft polished 3D educational style

## 5. Approved Asset Categories

### 5.1 Approved Reference Images
Reference images are identity-lock inputs used for provider conditioning, creative review, and future verifier systems.

### 5.2 Approved Poses
Approved poses are renderer-owned or asset-owned variations that preserve identity while changing body action only.

Examples:

- idle
- wave
- point
- help
- brush
- celebrate

### 5.3 Approved Expressions
Approved expressions must preserve face identity while allowing safe emotional variation:

- neutral
- gentle smile
- encouraging
- curious
- calm celebration

### 5.4 Approved Lighting Style
The library must define approved lighting references for Yimma:

- soft studio key lighting
- warm child-safe bounce lighting
- gentle specular highlights
- no harsh horror lighting
- no dramatic realism that breaks emotional safety

### 5.5 Approved Material Style
The library must define approved material references for:

- skin softness
- subsurface scattering target
- eye gloss target
- blush softness
- gill translucency and softness
- polished cinematic 3D finish

## 6. Approved 3D Quality Target

### 6.1 Quality Bar
Yimma must target a premium animated-film look, not a flat generated sticker or poster.

The quality target should be described as:

- cinematic 3D character rendering
- premium children’s animation quality
- soft studio lighting
- expressive eyes
- consistent face and materials
- autism-friendly emotional safety

### 6.2 Rejection Conditions
Outputs should be rejected or downgraded to prototype mode if they produce:

- generic axolotl replacements
- flat sticker visuals
- poster or card layouts
- identity drift
- emotionally unsafe expressions
- horror textures
- unstable proportions

## 7. Identity Lock Requirements

### 7.1 Identity Lock Inputs
Identity lock requirements must support:

- single-reference lock
- multi-reference lock
- expression reference support
- material reference support
- provider capability detection

### 7.2 Identity Preservation Requirement
Any production media path must preserve:

- face
- eyes
- smile
- freckles
- gills
- proportions
- silhouette
- color palette
- emotional tone

### 7.3 Failure Rule
If identity cannot be preserved:

- generation should fail, or
- generation should be clearly labeled prototype mode

It must never silently pass as production-quality Yimma.

## 8. Asset Versioning

### 8.1 Versioned Identity Pack
The Character Asset Library must version the Yimma asset pack.

Suggested examples:

- `yimma_actor_pack_v1`
- `yimma_actor_pack_v1.1`

### 8.2 Versioning Rules
Versioning must support:

- additive references
- approved pose additions
- corrected material references
- expression refinements
- deprecations
- migration notes

### 8.3 Compatibility Rule
Downstream systems must record which character asset pack version was used for any generated media artifact.

## 9. Asset Approval Workflow

### 9.1 Approval Stages
Each asset should move through:

- draft
- internal review
- approved
- deprecated
- retired

### 9.2 Review Responsibilities
Approval should confirm:

- identity fidelity
- emotional safety
- accessibility
- material consistency
- provider compatibility
- renderer compatibility

### 9.3 Change Governance
No new canonical asset should replace the source of truth without explicit approval and version change tracking.

## 10. Storage Structure

### 10.1 Suggested Storage Layout
The Character Asset Library should eventually support a structure similar to:

```text
assets/mascot/
  canonical/
  poses/
  expressions/
  materials/
  lighting/
  reviews/
  versions/
```

### 10.2 Metadata Requirements
Each asset record should support:

- assetId
- characterId
- assetType
- version
- approvalStatus
- sourcePath
- createdAt
- updatedAt
- notes
- compatibilityTags

## 11. Future Model and Provider Compatibility

### 11.1 Provider-Independent Design
The Character Asset Library must remain provider-independent.

It should support future use with:

- OpenAI reference-image flows
- Leonardo or equivalent high-fidelity image systems
- Replicate
- Fal
- RunPod
- custom Yimma GPU workers
- LoRA or DreamBooth style fine-tunes
- rigged 3D pipelines
- video generation systems

### 11.2 Capability-Based Consumption
Providers should consume Character Asset Library outputs according to their capabilities:

- one reference image
- multiple reference images
- image edit paths
- character embedding paths
- fine-tuned model paths

## 12. Relationship to Character Brain

### 12.1 Ownership Boundary
The Character Brain owns performance intent and behavior.

The Character Asset Library owns visual identity canon.

### 12.2 Dependency Rule
The Character Brain must not invent Yimma identity traits. It must consume approved identity constraints from the Character Asset Library and Character Bible.

## 13. Relationship to Render Brain

### 13.1 Render Dependency
The Render Brain must use Character Asset Library outputs when building production character rendering plans.

### 13.2 No Regeneration Rule
The Render Brain must not treat Yimma as a free-form prompt when a locked character asset path is available.

## 14. Relationship to Provider Adapters

### 14.1 Adapter Boundary
Provider Adapters should receive approved character references from the Character Asset Library, not ad hoc mascot paths.

### 14.2 Prototype vs Production Rule
Provider Adapters may support:

- prototype scene generation using weaker identity controls
- production scene generation using locked character asset workflows

These two modes must remain explicit and auditable.

## 15. Non-Goals
The Character Asset Library must not:

- decide what lesson to teach
- decide sequencing
- choose providers by itself
- own runtime orchestration
- replace Character Brain behavior planning
- replace Render Brain media planning
- generate video by itself
- serve as a generic asset dump with no governance

## 16. Engineering Readiness Checklist
Implementation should not begin until the following are clear:

- canonical asset pack exists
- fallback asset policy exists
- versioning rules exist
- approval workflow exists
- metadata schema exists
- provider compatibility plan exists
- identity verification plan exists
- prototype vs production mode distinction exists
- Character Brain dependency is documented
- Render Brain dependency is documented

## 17. Recommended Next Implementation Phases

### 17.1 Phase A
Formalize canonical Yimma asset pack and metadata records.

### 17.2 Phase B
Create Character Asset Library loader and resolver interfaces.

### 17.3 Phase C
Integrate Character Asset Library into scene-image provider paths.

### 17.4 Phase D
Add identity verification, retry policy, and production approval gates.

## 18. Implementation Foundation v1

### 18.1 Initial Module Layout
The first implementation foundation should live under:

```text
lib/character-library/
  characterAssetLibrary.js
  characterAssetRegistry.js
  characterIdentityValidator.js
  characterRenderProfile.js
  characterProviderCompatibility.js
```

### 18.2 Initial Runtime Responsibility
The initial implementation should:

- expose a single source of truth registry for Yimma
- build provider-neutral character render profiles
- validate identity readiness before provider execution
- expose provider compatibility and quality-tier checks
- emit diagnostics that downstream systems can attach to execution records

### 18.3 Initial Integration Boundary
The first production integration should happen before provider execution.

The Character Asset Library should validate:

- character asset existence
- reference readiness
- requested quality tier
- provider compatibility
- identity-lock support

before a provider executes.

### 18.4 Future Multi-Character Support
The library must be designed for more than one character even if v1 ships with Yimma only.

Future support should allow:

- multiple canonical characters
- per-character approval workflows
- per-character provider compatibility
- per-character quality thresholds
- per-character asset pack versioning
