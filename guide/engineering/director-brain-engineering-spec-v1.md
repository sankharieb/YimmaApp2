# Yimma Engineering Spec v1

## Director Brain Engineering Specification

## Status
Engineering design only. No production code, app behavior, caregiver workflows, lesson player behavior, proxy behavior, rendering behavior, provider adapter behavior, Knowledge Graph behavior, architecture documents, or existing engineering documents are modified in this phase.

## 1. Purpose
This document defines how the Yimma Director Brain should be engineered when implementation begins.

The Director Brain converts:

- `PerformanceBlueprint v1`

plus optional runtime context from the Experience Brain into:

- `DirectionBlueprint v1`

It answers:

> How should this educational moment be visually directed?

The Director Brain is responsible for educational cinematography and scene direction. It is not responsible for education, character identity, provider selection, prompt generation, or media rendering.

## 2. Dependencies

### 2.1 Required Upstream Dependencies
The Director Brain depends on:

- `PerformanceBlueprint v1`
- `DevelopmentSnapshot v1`
- Experience runtime context
- the Knowledge Graph service for canonical reference lookup
- `DirectionBlueprint v1`

### 2.2 Graph Dependency Rule
The Director Brain must never read graph files directly.

It may use the Knowledge Graph service only for:

- canonical ID resolution
- scene template lookup
- environment type lookup
- object lookup
- sensory constraint references
- graph version validation

### 2.3 Hard Boundary Rules
The Director Brain must never:

- access provider APIs directly
- generate prompts
- render media
- choose actual pose assets
- own Yimma identity

It stages scenes. It does not execute or render them.

## 3. Core Responsibilities

### 3.1 Camera Planning
Define framing, shot size, angle, distance, movement, and static-versus-moving behavior.

### 3.2 Shot Composition
Define how Yimma, objects, negative space, and visual hierarchy should be arranged.

### 3.3 Visual Hierarchy
Determine what the learner should notice first, second, and third.

### 3.4 Attention Guidance
Guide learner attention using staging choices such as:

- gaze direction
- pointing intent
- object emphasis
- simplified composition
- pause timing
- visual isolation
- motion priority

### 3.5 Pacing Directives
Define visual tempo, pause duration, transition speed, repetition rhythm, and emphasis timing.

### 3.6 Transition Directives
Define scene-to-scene directional transitions and continuity-preserving handoffs.

### 3.7 Sensory-Safe Visual Direction
Constrain motion, clutter, contrast, and simultaneous stimuli so scenes remain educationally clear and sensory-safe.

### 3.8 Visual Continuity
Preserve continuity across scenes for:

- environment
- objects
- Yimma screen position
- camera language
- lesson flow

### 3.9 Scene Emphasis
Define which object, action, or moment should carry emphasis in each scene.

### 3.10 Explainability
Every direction choice must be explainable in terms of performance intent, sensory needs, and educational clarity.

## 4. Camera Planning Engine

### 4.1 Inputs
Use:

- educational objective
- learner sensory profile
- target object
- scene complexity

### 4.2 Output
Return:

```text
CameraPlan
```

### 4.3 Planning Dimensions
The camera engine must determine:

- framing
- shot size
- camera angle
- eye level
- focus distance
- camera movement
- static vs moving shots

### 4.4 Deterministic Rules
- if the teaching moment is object identification, prefer medium or wide framing that includes both Yimma and the target object
- if the teaching moment is action modeling, prefer framing that clearly shows the action path
- use eye-level shots as default for comfort and clarity
- use static shots by default unless gentle motion improves recognition
- avoid dynamic camera movement when sensory tolerance is low

## 5. Composition Engine

### 5.1 Output
Return:

```text
CompositionPlan
```

### 5.2 Planning Dimensions
The composition engine must define:

- object placement
- Yimma placement
- negative space
- clutter limits
- foreground/background separation
- reading order
- visual balance

### 5.3 Deterministic Rules
- one educational target should dominate each scene
- Yimma placement must support, not block, target object visibility
- clutter limits should tighten as sensory load tolerance decreases
- background detail should never compete with the primary teaching action

## 6. Attention Guidance Engine

### 6.1 Output
Return:

```text
AttentionGuidancePlan
```

### 6.2 Guidance Mechanisms
Possible deterministic mechanisms:

- gaze direction
- pointing intent
- object emphasis
- simplified composition
- pause timing
- visual isolation
- motion priority

### 6.3 Deterministic Rules
- prefer gaze direction and object placement before stronger emphasis mechanisms
- use simplified composition when learner attention is fragile
- use pause timing to allow recognition before transitions
- avoid busy multi-object emphasis in the same teaching moment

## 7. Pacing Engine

### 7.1 Inputs
Use:

- attention estimate
- frustration estimate
- communication profile

### 7.2 Planning Dimensions
The pacing engine must define:

- scene tempo
- pause duration
- transition speed
- emphasis timing
- repetition rhythm

### 7.3 Deterministic Rules
- lower attention and higher frustration slow scene tempo and lengthen recognition pauses
- lower communication tolerance reduces simultaneous visual changes
- repetition rhythm should remain predictable and calm

## 8. Sensory Safety Engine

### 8.1 Output
Return:

```text
SensorySafetyPlan
```

### 8.2 Constraint Areas
The sensory safety engine must constrain:

- contrast
- motion density
- background complexity
- camera motion
- transition intensity
- simultaneous stimuli

### 8.3 Deterministic Rules
- low sensory tolerance must reduce contrast extremes, motion density, and cut intensity
- simultaneous stimuli count must remain low during core instructional moments
- motion and transition intensity must never outrun the learner’s processing window

## 9. Continuity Engine

### 9.1 Output
Return:

```text
ContinuityPlan
```

### 9.2 Continuity Dimensions
Track:

- environment continuity
- object continuity
- Yimma screen position
- camera consistency
- lesson flow continuity

### 9.3 Deterministic Rules
- preserve stable left-right orientation when possible
- preserve object state across consecutive scenes unless change is educationally intentional
- maintain camera language consistency across related scenes

## 10. Data Inputs

### 10.1 Top-Level Request Shape
Future implementations should support an input envelope shaped like:

```yaml
DirectorBrainInput:
  performanceBlueprintId: string
  performanceBlueprint: PerformanceBlueprint
  developmentSnapshot: DevelopmentSnapshot
  runtimeContext: ExperienceRuntimeContext | null
  caregiverContext: CaregiverContext | null
  graphVersion: string
  requestedAt: string
```

### 10.2 performanceBlueprintId
Required.

Purpose:

- binds the direction output to one performance plan

### 10.3 PerformanceBlueprint v1
Required.

Expected to supply:

- scene performances
- Yimma intent
- learner expectations
- timing plan
- transition plan
- assessment moments
- fallback paths

### 10.4 DevelopmentSnapshot v1
Required.

Expected to supply:

- sensory profile
- communication profile
- engagement profile
- recommended constraints
- attention estimate

### 10.5 Experience Runtime Context
Optional.

Expected shape:

```yaml
ExperienceRuntimeContext:
  sessionState: string | null
  engagementEstimate: string | null
  frustrationEstimate: string | null
  currentSceneId: string | null
  retryCount: number | null
  recentRuntimeEvents: string[]
```

Purpose:

- allow adaptive direction updates when runtime context exists

### 10.6 Knowledge Graph references
The Director Brain must reference graph-backed canonical concepts only through the service layer.

## 11. Direction Blueprint Contract

### 11.1 DirectionBlueprint v1
Future implementations should produce:

```yaml
DirectionBlueprint:
  directionBlueprintId: string
  performanceBlueprintId: string
  graphVersion: string
  generatedAt: string
  sceneDirections: SceneDirection[]
  cameraPlans: CameraPlan[]
  compositionPlans: CompositionPlan[]
  attentionGuidance: AttentionGuidancePlan[]
  pacingPlans: PacingPlan[]
  sensorySafetyPlans: SensorySafetyPlan[]
  continuityPlan: ContinuityPlan
  explanation: DirectionExplanation
```

### 11.2 Required Fields
Include:

- `directionBlueprintId`
- `performanceBlueprintId`
- `graphVersion`
- `generatedAt`
- `sceneDirections`
- `cameraPlans`
- `compositionPlans`
- `attentionGuidance`
- `pacingPlans`
- `sensorySafetyPlans`
- `continuityPlan`
- `explanation`

### 11.3 Forbidden Fields
`DirectionBlueprint v1` must not include:

- rendering fields
- provider prompts
- image generation instructions
- character pose assets
- provider payload syntax

## 12. Scene Direction Model

### 12.1 Suggested Shape
```yaml
SceneDirection:
  sceneId: string
  order: number
  educationalIntent: string
  cinematicIntent: string
  cameraPlanId: string
  compositionPlanId: string
  attentionGuidancePlanId: string
  pacingPlanId: string
  sensorySafetyPlanId: string
  emphasisTarget: string
```

### 12.2 Rules
- every scene must have one camera plan
- every scene must have one composition plan
- every scene must have one attention guidance plan
- emphasis target must align to educational purpose

## 13. Public Methods
This section defines future service interfaces only.

### 13.1 generateDirectionBlueprint()

#### Purpose
Generate the full provider-independent direction plan.

#### Input
```yaml
input: DirectorBrainInput
```

#### Output
```yaml
DirectionBlueprint
```

#### Validation
- validate `PerformanceBlueprint` compatibility
- validate `graphVersion`
- validate required scene data exists

#### Errors
- invalid contract version
- missing scene performances
- incompatible graph version

#### Side Effects
- may store blueprint history in future implementations

### 13.2 generateCameraPlan()

#### Purpose
Generate scene-level camera direction.

#### Input
```yaml
sceneContext: object
```

#### Output
```yaml
CameraPlan
```

### 13.3 generateCompositionPlan()

#### Purpose
Generate scene-level composition direction.

#### Input
```yaml
sceneContext: object
```

#### Output
```yaml
CompositionPlan
```

### 13.4 generateAttentionGuidance()

#### Purpose
Generate scene-level attention guidance.

#### Input
```yaml
sceneContext: object
```

#### Output
```yaml
AttentionGuidancePlan
```

### 13.5 generatePacingPlan()

#### Purpose
Generate scene-level pacing direction.

#### Input
```yaml
sceneContext: object
```

#### Output
```yaml
PacingPlan
```

### 13.6 generateSensorySafetyPlan()

#### Purpose
Generate sensory-safe visual constraints.

#### Input
```yaml
sceneContext: object
```

#### Output
```yaml
SensorySafetyPlan
```

### 13.7 generateContinuityPlan()

#### Purpose
Generate cross-scene continuity rules.

#### Input
```yaml
directionContext: object
```

#### Output
```yaml
ContinuityPlan
```

### 13.8 explainDirectionDecision()

#### Purpose
Return human-reviewable direction reasoning.

#### Input
```yaml
directionBlueprintId: string
```

#### Output
```yaml
DirectionExplanation
```

#### Errors
- blueprint not found
- explanation history unavailable

## 14. Storage Strategy
This phase does not implement storage.

Future implementation should support storage for:

- direction blueprints
- camera plan history
- pacing history
- continuity history
- explainability history
- version history

### 14.1 Recommended Storage Entities
- `direction_blueprints`
- `camera_plan_history`
- `composition_plan_history`
- `pacing_history`
- `continuity_history`
- `direction_explainability_history`
- `direction_blueprint_versions`

### 14.2 Persistence Principles
- blueprint outputs should be versioned
- continuity and pacing plans should remain auditable
- runtime-adapted direction should preserve lineage to original blueprint

## 15. Validation Rules

### 15.1 Required Validation
Future implementation must validate:

- `PerformanceBlueprint` compatibility
- `graphVersion` compatibility
- every scene has a `CameraPlan`
- every scene has a `CompositionPlan`
- every scene has `AttentionGuidance`
- sensory limits defined
- continuity defined
- no rendering fields
- no provider-specific fields

### 15.2 Forbidden Terms
The following forbidden terms must not appear in `DirectionBlueprint` fields:

- `openai`
- `leonardo`
- `runway`
- `sora`
- `kling`
- `prompt`
- `image_model`
- `render_provider`

### 15.3 Contract Hygiene Rules
`DirectionBlueprint v1` must fail validation when:

- rendering directives appear
- provider payload syntax appears
- prompt-generation text appears
- direct asset-file ownership fields appear

## 16. Testing Strategy
Future implementation should include tests for:

- camera planning
- composition planning
- attention guidance
- pacing generation
- sensory safety
- continuity generation
- `DirectionBlueprint` validation
- explainability
- provider contamination rejection

### 16.1 Unit Tests
Unit tests should cover:

- framing selection rules
- composition simplification rules
- attention guidance ranking
- pacing adjustment rules
- sensory safety limit enforcement

### 16.2 Integration Tests
Integration tests should cover:

- compatibility with `PerformanceBlueprint`
- `DevelopmentSnapshot` sensory constraint influence
- continuity generation across multi-scene lessons
- downstream compatibility with Character Brain / Render Brain contracts

### 16.3 Fixture Tests
Use deterministic fixtures for:

- object identification scene
- action modeling scene
- celebration scene
- low-sensory-tolerance learner
- runtime context that requires reduced pacing intensity

## 17. Non-Goals
The Director Brain must not:

- generate lessons
- modify Growth Plans
- modify Development Brain
- modify Lesson Blueprints
- render media
- select AI providers
- choose actual pose assets
- generate prompts
- own Yimma identity

It is a direction and staging layer only.

## 18. Engineering Readiness Checklist
Future implementation readiness should explicitly confirm:

- Architecture approved
- Contracts approved
- Dependencies approved
- Algorithms defined
- Camera engine complete
- Composition engine complete
- Attention engine complete
- Pacing engine complete
- Sensory engine complete
- Continuity engine complete
- Storage designed
- Validation complete
- Tests designed
- Ready for implementation

## 19. Definition of Done
This specification is complete when another engineer can implement the Director Brain solely from this document without making additional engineering, staging, camera, composition, pacing, sensory-safety, continuity, or explainability decisions.
