# Yimma Architecture v1.0

## Phase 6: Director Brain Foundation

## Status
Architecture only. No production code, app behavior, caregiver workflow, lesson-player behavior, proxy behavior, rendering behavior, or changes to existing architecture specifications are defined in this phase.

## 1. Mission
Design the permanent architecture for the Director Brain.

The Director Brain is Yimma's educational cinematography and scene-direction layer.

It answers one question:

> How should this teaching moment be staged, paced, framed, and visually guided?

It translates teaching performance into clear visual direction while remaining independent from media rendering and provider-specific implementation details.

## 2. Vision
The Director Brain does not decide what to teach, whether the learner is ready, who Yimma is, or how a provider should render the scene.

Its job is to define visual teaching direction.

The Director Brain is the layer that turns educational performance into intentional staging, camera logic, sensory-safe pacing, and clear learner attention guidance.

## 3. Why This Layer Exists
Yimma previously risked collapsing several distinct concerns into one step:

- lesson design
- character behavior
- scene staging
- visual composition
- provider rendering

That creates architectural confusion and weakens explainability.

The Director Brain separates these concerns.

Layer responsibilities become:

- Lesson Brain decides the education
- Performance Blueprint defines the teaching performance
- Experience Brain manages runtime flow
- Director Brain defines staging and visual storytelling
- Character Brain performs Yimma
- Render Brain adapts the direction to available providers

## 4. Non-Goals
The Director Brain does not:

- decide the lesson objective
- change the Growth Plan
- store learner history
- own Yimma's appearance
- select AI providers
- generate media
- write prompts
- decide actual character pose assets

It directs the scene. It does not render the scene.

## 5. Inputs
The Director Brain consumes four main inputs.

### 5.1 PerformanceBlueprint v1
Provides:

- scene order
- educational intent
- Yimma behavior intent
- caregiver behavior
- learner expectation
- transitions
- assessment opportunities
- fallback paths

### 5.2 DevelopmentSnapshot v1
Used only for visual and sensory constraints such as:

- sensory sensitivity
- attention estimate
- visual preference
- auditory preference
- transition tolerance
- pacing needs

Boundary rule:
The Director Brain may use Development Snapshot to shape direction, but may not reinterpret long-term learner understanding.

### 5.3 Knowledge Graph
Provides canonical references for:

- scene templates
- environment types
- objects
- visual supports
- sensory constraints
- teaching strategies

### 5.4 Experience Brain Runtime Context
Optional input for interactive sessions:

- current session state
- learner engagement estimate
- retry count
- current transition
- runtime adaptation need

This input is optional because some direction plans may be generated before runtime begins.

## 6. Core Responsibilities

### 6.1 Scene Direction
Define, for each teaching moment:

- camera framing
- camera distance
- visual focus
- object emphasis
- environment focus
- emotional tone
- transition style
- visual hierarchy

### 6.2 Attention Guidance
Direct learner attention using:

- camera focus
- object placement
- pacing
- pause timing
- simplified composition
- motion emphasis
- visual contrast limits
- gentle highlighting

The Director Brain should support children with attention and sensory differences.

### 6.3 Educational Cinematography
Translate educational purpose into cinematic choices.

Example:

If the purpose is `find the hairbrush`:

- camera includes Yimma and hairbrush
- hairbrush is clearly visible
- background is uncluttered
- Yimma may direct gaze or gesture toward the hairbrush
- shot pauses long enough for recognition

If the purpose is `celebrate completion`:

- framing may widen
- lighting warmth may increase slightly
- motion may become more expressive
- transition may soften

### 6.4 Pacing And Rhythm
Define:

- scene tempo
- wait moments
- pause duration
- transition speed
- repetition rhythm
- animation intensity

Pacing must respect Development Snapshot constraints.

### 6.5 Sensory Safety
Ensure direction avoids:

- sudden cuts
- flashing lights
- high-contrast overload
- chaotic backgrounds
- fast camera motion
- excessive sound or motion density

The Director Brain owns sensory-safe direction.

### 6.6 Visual Continuity
Maintain consistency across scenes, including:

- environment continuity
- object continuity
- camera continuity
- Yimma placement continuity
- lesson flow continuity

## 7. Architectural Boundaries

### 7.1 Upstream Inputs
The Director Brain depends on:

- Performance Blueprint for teaching-performance intent
- Development Snapshot for sensory and pacing constraints
- Knowledge Graph for canonical direction concepts
- Experience Brain runtime context when interactive or adaptive direction is needed

### 7.2 Downstream Consumers
The Director Brain may produce outputs for:

- Character Brain
- Render Brain

### 7.3 Boundary Rule
The Director Brain may translate teaching performance into visual direction, but it may not:

- redesign the lesson
- redefine learner expectations
- select provider implementation details
- collapse direction into rendering syntax

## 8. DirectionBlueprint v1
The Director Brain produces:

```text
DirectionBlueprint v1
```

This contract is consumed by the Character Brain and Render Brain.

It must remain provider-independent.

### 8.1 Required Fields

- `directionId`
- `performanceBlueprintId`
- `graphVersion`
- `sceneDirections`
- `visualContinuityRules`
- `sensorySafetyRules`
- `pacingRules`
- `attentionGuidance`
- `explainability`

### 8.2 Contract Shape

```yaml
DirectionBlueprint:
  directionId: string
  performanceBlueprintId: string
  childId: string
  graphVersion: string
  producedAt: string
  sceneDirections: SceneDirection[]
  visualContinuityRules: ContinuityPlan
  sensorySafetyRules: SensorySafetyDirection
  pacingRules: PacingDirection
  attentionGuidance: AttentionGuidancePlan
  explainability: DirectionExplanation
```

### 8.3 Contract Rules

- no provider prompts
- no OpenAI syntax
- no Leonardo syntax
- no rendering commands
- no direct ownership of character-asset choice

## 9. SceneDirection Model
Each scene direction defines one directed visual teaching moment.

### 9.1 Model

```yaml
sceneDirection:
  sceneId: string
  educationalIntent: string
  cinematicIntent: string
  camera:
    framing: string
    distance: string
    angle: string
    movement: string
  composition:
    primaryFocus: string
    secondaryFocus: string[]
    visualHierarchy: string[]
    backgroundComplexity: string
    objectEmphasis: string[]
  pacing:
    tempo: string
    pauseDuration: number
    transitionStyle: string
    motionIntensity: string
  sensory:
    contrastLevel: string
    motionDensity: string
    audioIntensity: string
    visualClutter: string
  continuity:
    environmentState: string
    objectState: string[]
    characterPlacement: string
  explainability:
    reason: string[]
    sourceInputs: string[]
```

### 9.2 SceneDirection Rules

- each scene must have one clear cinematic teaching intent
- composition must support educational purpose, not aesthetic novelty alone
- pacing and sensory rules must be explicit
- continuity must preserve flow across adjacent scenes

## 10. Camera Model

### 10.1 Purpose
Define how the learner sees the teaching moment.

### 10.2 CameraPlan Contract

```yaml
CameraPlan:
  framing: close | medium | wide | detail
  distance: intimate | near | moderate | far
  angle: eye_level | slight_high | slight_low | top_down
  movement: static | gentle_pan | gentle_push | gentle_pull | follow
  reason: string[]
```

### 10.3 Camera Rules

- camera should serve recognition, imitation, and clarity
- fast or disorienting movement is contraindicated unless explicitly justified
- framing should preserve the key instructional objects and Yimma's intent

## 11. Composition Model

### 11.1 Purpose
Define what the learner's eye should notice first and second.

### 11.2 CompositionPlan Contract

```yaml
CompositionPlan:
  primaryFocus: string
  secondaryFocus: string[]
  visualHierarchy: string[]
  backgroundComplexity: low | medium | high
  objectEmphasis: string[]
  clutterSuppression: string[]
```

### 11.3 Composition Rules

- one educational focus should dominate each moment
- backgrounds should be simplified enough for comprehension
- object emphasis must not become overstimulating

## 12. Attention Guidance Model

### 12.1 Purpose
Guide learner attention through visual structure rather than noisy overlays.

### 12.2 AttentionGuidancePlan Contract

```yaml
AttentionGuidancePlan:
  sceneId: string | null
  guidanceMethods:
    - gaze_direction
    - object_placement
    - pause
    - motion_emphasis
    - simplification
    - gentle_highlight
  primaryAttentionTarget: string
  supportReason: string[]
```

### 12.3 Attention Guidance Rules

- attention guidance should remain gentle and child-centered
- support children with attention and sensory differences
- avoid chaotic, flashing, or high-pressure techniques

## 13. Pacing And Rhythm Model

### 13.1 Purpose
Align visual rhythm to learner needs and educational clarity.

### 13.2 PacingDirection Contract

```yaml
PacingDirection:
  overallTempo: slow | moderate | dynamic
  sceneRhythm:
    - sceneId: string
      tempo: slow | moderate | dynamic
      pauseDuration: number
      transitionSpeed: slow | moderate | fast
      repetitionRhythm: single | repeated | adaptive
      motionIntensity: low | medium | high
```

### 13.3 Pacing Rules

- pacing should respect attention estimate and transition tolerance
- pause timing should support recognition and imitation
- motion intensity should remain aligned to sensory safety

## 14. Sensory Safety Model

### 14.1 Purpose
Keep visual direction safe for learners with sensory sensitivities.

### 14.2 SensorySafetyDirection Contract

```yaml
SensorySafetyDirection:
  contrastLimit: low | medium | high
  motionDensityLimit: low | medium | high
  clutterLimit: low | medium | high
  cutSpeedLimit: gentle | moderate | unrestricted
  forbiddenPatterns: string[]
  adaptationNotes: string[]
```

### 14.3 Sensory Safety Rules

- avoid sudden cuts
- avoid flashing lights
- avoid high visual clutter
- avoid rapid camera moves unless explicitly justified and safe
- safety rules should be traceable to Development Snapshot constraints

## 15. Continuity Model

### 15.1 Purpose
Preserve visual consistency and lesson flow across scenes.

### 15.2 ContinuityPlan Contract

```yaml
ContinuityPlan:
  environmentContinuity: string[]
  objectContinuity: string[]
  cameraContinuity: string[]
  yimmaPlacementContinuity: string[]
  lessonFlowContinuity: string[]
```

### 15.3 Continuity Rules

- visual continuity should reinforce learning, not cinematic novelty
- environment shifts should be intentional and explainable
- object states should remain understandable across scenes

## 16. Explainability Model

### 16.1 Purpose
Every direction decision must be explainable.

The Director Brain must answer questions such as:

- why is the camera close
- why is the background simplified
- why is the transition slow
- why is the hairbrush visually emphasized
- why is motion intensity low

### 16.2 Source Attribution
Explanations must reference:

- PerformanceBlueprint
- DevelopmentSnapshot
- Knowledge Graph
- Experience Brain runtime context when available

### 16.3 DirectionExplanation Contract

```yaml
DirectionExplanation:
  directionId: string
  sceneReasons:
    - sceneId: string
      cameraReason: string[]
      compositionReason: string[]
      pacingReason: string[]
      sensoryReason: string[]
      continuityReason: string[]
  sourceReferences:
    performanceBlueprintFields: string[]
    developmentSnapshotFields: string[]
    knowledgeGraphNodeIds: string[]
    runtimeContextFields: string[]
```

## 17. Public Interfaces
Interfaces only. No implementation is defined in this phase.

### 17.1 `generateDirectionBlueprint(performanceBlueprint, developmentSnapshot)`
Purpose:
Generate the full provider-independent direction plan for one performance blueprint.

### 17.2 `generateSceneDirection(scenePerformance)`
Purpose:
Generate one scene-level direction plan from teaching-performance intent.

### 17.3 `selectCameraPlan(scenePerformance)`
Purpose:
Select camera framing, distance, angle, and movement for a scene.

### 17.4 `defineVisualHierarchy(scenePerformance)`
Purpose:
Define primary and secondary visual focus.

### 17.5 `defineAttentionGuidance(scenePerformance)`
Purpose:
Determine how learner attention should be guided.

### 17.6 `definePacingRules(scenePerformance, developmentSnapshot)`
Purpose:
Determine tempo, pause, transition speed, and motion intensity.

### 17.7 `defineSensorySafetyRules(developmentSnapshot)`
Purpose:
Determine sensory-safe visual constraints.

### 17.8 `defineContinuityRules(performanceBlueprint)`
Purpose:
Determine cross-scene continuity rules.

### 17.9 `explainDirectionDecision(directionBlueprintId)`
Purpose:
Return a human-reviewable explanation for direction decisions.

## 18. Core Data Model
This phase defines structure and contracts only. No runtime implementation is defined here.

### 18.1 DirectionBlueprint
Defined in Section 8.

### 18.2 SceneDirection
Defined in Section 9.

### 18.3 CameraPlan
Defined in Section 10.

### 18.4 CompositionPlan
Defined in Section 11.

### 18.5 AttentionGuidancePlan
Defined in Section 12.

### 18.6 PacingDirection
Defined in Section 13.

### 18.7 SensorySafetyDirection
Defined in Section 14.

### 18.8 ContinuityPlan
Defined in Section 15.

### 18.9 DirectionExplanation
Defined in Section 16.

## 19. Entity Relationships

```mermaid
classDiagram
  PerformanceBlueprint --> DirectionBlueprint
  DevelopmentSnapshot --> DirectionBlueprint
  KnowledgeGraph --> DirectionBlueprint
  DirectionBlueprint "1" --> "many" SceneDirection
  SceneDirection "1" --> "1" CameraPlan
  SceneDirection "1" --> "1" CompositionPlan
  DirectionBlueprint "1" --> "1" AttentionGuidancePlan
  DirectionBlueprint "1" --> "1" PacingDirection
  DirectionBlueprint "1" --> "1" SensorySafetyDirection
  DirectionBlueprint "1" --> "1" ContinuityPlan
  DirectionBlueprint "1" --> "1" DirectionExplanation
```

## 20. Relationship To Performance Blueprint
Performance Blueprint says:

> Yimma should help the learner identify the hairbrush.

Director Brain says:

> Use a medium shot, place hairbrush on the right side of frame, keep background uncluttered, guide attention through Yimma's gaze and a slow pause.

Boundary rule:
The Director Brain stages the teaching moment but does not redesign its educational purpose.

## 21. Relationship To Character Brain
Character Brain consumes `DirectionBlueprint v1`.

It translates direction into:

```text
CharacterPerformance v1
```

Director Brain says:

> Yimma should visually guide attention toward the hairbrush.

Character Brain decides:

> Yimma uses pointing_right, encouraging expression, soft gaze, short verbal cue.

Boundary rule:
The Character Brain decides exact expression and pose implementation; the Director Brain decides staging intent.

## 22. Relationship To Render Brain
Render Brain consumes `DirectionBlueprint` and `CharacterPerformance`.

It translates them into provider-specific render requests.

The Director Brain does not care whether the final output is produced by:

- OpenAI
- Leonardo
- Runway
- Sora
- Kling
- Blender
- future providers

Boundary rule:
The Director Brain remains provider-independent and render-independent.

## 23. Extension Strategy
The architecture must support future:

- interactive animation
- video generation
- AR lessons
- multi-character scenes
- classroom mode
- therapist-directed lessons
- adaptive live camera experiences
- robotics or embodied Yimma

without redesigning the direction contract foundation.

Extension rules:

- new visual-direction features should be additive where possible
- direction intent must remain separable from provider execution
- sensory safety must remain first-class as the platform expands

## 24. Design Principles
The Director Brain must be:

- provider-independent
- render-independent
- sensory-safe
- explainable
- child-centered
- visually intentional
- compatible with animation
- compatible with video
- compatible with interactive runtime sessions

## 25. Implementation Guardrails

- do not place provider prompts inside `DirectionBlueprint`
- do not place rendering syntax inside `DirectionBlueprint`
- do not let direction logic silently change lesson objectives
- keep visual staging separate from character-asset implementation
- ensure sensory safety is explicit and auditable
- keep continuity logic explainable

## 26. Open Decisions Deferred To Implementation
These are intentionally deferred:

- exact camera-rule execution engine
- runtime direction adaptation mechanism
- persistence format for direction blueprints
- provider-specific translation logic
- sensory-safety verification tooling

These are implementation choices, not architecture omissions.

## 27. Definition Of Done
This phase is complete when another engineer can implement the Director Brain solely from this specification without inferring missing staging, pacing, sensory-safety, or visual-direction decisions.

This document becomes the Director Brain chapter of Yimma Architecture v1.0.
