# Yimma Engineering Spec v1

## Character Brain Engineering Specification

## Status
Engineering design only. No production code, app behavior, caregiver workflows, lesson player behavior, proxy behavior, rendering behavior, provider adapter behavior, Knowledge Graph behavior, architecture documents, or existing engineering documents are modified in this phase.

## 1. Purpose
This document defines how the Yimma Character Brain should be engineered when implementation begins.

The Character Brain converts:

- `Character Bible`
- `DirectionBlueprint v1`
- `DevelopmentSnapshot v1`
- optional runtime context from the Experience Brain

into:

- `CharacterPerformance v1`

It answers:

> How should Yimma perform this educational moment while remaining completely faithful to her identity?

The Character Brain never changes Yimma.

It performs Yimma.

## 2. Dependencies

### 2.1 Required Upstream Dependencies
The Character Brain depends on:

- `Character Bible`
- `DirectionBlueprint v1`
- `DevelopmentSnapshot v1`
- optional runtime context from the Experience Brain
- `CharacterPerformance v1` contract definition

### 2.2 Character Bible Dependency Rule
The Character Brain must treat the Character Bible as the single source of truth for:

- identity invariants
- emotional canon
- gesture canon
- pose semantics
- shape language
- accessibility-safe personality boundaries

The Character Brain may interpret the Character Bible for performance selection, but it may never modify, override, or extend identity rules locally.

### 2.3 Contract Boundary Rule
The Character Brain must integrate exclusively through stable contracts.

It must not depend on:

- renderer implementation objects
- provider payloads
- prompt text structures
- media generation request formats
- app UI state as a source of truth

### 2.4 Hard Boundary Rules
The Character Brain must never:

- call AI providers
- render media
- generate prompts
- modify the Character Bible
- choose providers
- own runtime orchestration

## 3. Core Responsibilities

### 3.1 Expression Selection
Choose the correct canonical expression for the educational and emotional moment.

### 3.2 Gesture Selection
Choose the correct canonical gesture or gesture sequence.

### 3.3 Pose Selection
Choose the correct canonical pose identifier based on gesture, scene purpose, and accessibility constraints.

### 3.4 Gaze Behavior
Determine where Yimma looks, for how long, and when gaze shifts should guide learner attention.

### 3.5 Body Orientation
Determine torso and body-facing intent in a provider-independent way.

### 3.6 Emotional Intensity
Map emotional intent to safe bounded intensity levels.

### 3.7 Speech Behavior
Define how Yimma delivers language, not the language content itself.

### 3.8 Waiting Behavior
Define how Yimma behaves during pauses, processing windows, and learner-response moments.

### 3.9 Celebration Behavior
Define completion-safe celebration behavior that remains encouraging without overstimulation.

### 3.10 Listening Behavior
Define acknowledgment, receptive posture, and calm attention behavior.

### 3.11 Idle Behavior
Define neutral, safe, recognizable resting behavior between active teaching actions.

### 3.12 Accessibility Adjustments
Adapt performance delivery for sensory, communication, attention, and processing differences while preserving identity.

### 3.13 Explainability
Every performance decision must be explainable in terms of identity, educational purpose, and accessibility needs.

## 4. Performance Model

### 4.1 Deterministic Principle
Character Brain v1 should be deterministic-first.

Given the same:

- Character Bible
- DirectionBlueprint
- DevelopmentSnapshot
- runtime context

the Character Brain should return materially the same `CharacterPerformance v1` output.

### 4.2 Performance Dimensions
The Character Brain must reason across these dimensions:

- expression
- gesture
- pose
- gaze
- body orientation
- emotional intensity
- speech delivery
- waiting behavior
- celebration behavior
- accessibility adaptation

### 4.3 Invariant Rule
Performance may adapt.

Identity may not.

The Character Brain must preserve:

- emotional safety
- visual recognizability
- personality canon
- physical canon references
- behavioral boundaries

## 5. Expression Engine

### 5.1 Purpose
The Expression Engine chooses the canonical expression most appropriate for the current teaching moment.

### 5.2 Inputs
Use:

- emotional intent from `DirectionBlueprint v1`
- educational intent
- runtime context
- learner engagement estimate
- Character Bible expression canon

### 5.3 Output
Return:

```text
ExpressionPlan
```

### 5.4 Required Fields
The `ExpressionPlan` should define:

- `expressionId`
- `intensity`
- `durationMs`
- `transitionIn`
- `transitionOut`
- `reason`

### 5.5 Deterministic Rules
- use neutral or softly encouraging expressions as the default instructional baseline
- increase warmth rather than intensity when reassurance is needed
- use celebratory expressions only for completion, success recognition, or meaningful progress
- use listening expressions during learner-response or caregiver-response windows
- avoid high-intensity emotional shifts when sensory sensitivity is elevated

### 5.6 Intensity Rules
Allowed v1 intensity bands:

- `low`
- `medium`
- `high`

Rules:

- default to `low`
- use `medium` only when stronger encouragement or celebration materially improves clarity
- use `high` only when explicitly permitted by Character Bible constraints and sensory conditions

## 6. Gesture Engine

### 6.1 Purpose
The Gesture Engine chooses canonical gestures that support the teaching moment without overstimulation.

### 6.2 Inputs
Use:

- scene purpose
- educational target
- target object or learner focus
- accessibility constraints
- Character Bible gesture canon

### 6.3 Output
Return:

```text
GesturePlan
```

### 6.4 Required Fields
The `GesturePlan` should define:

- `primaryGestureId`
- `secondaryGestureIds`
- `gestureTiming`
- `gestureIntensity`
- `gestureReason`

### 6.5 Canonical Gesture Examples
Canonical v1 examples include:

- `point_left`
- `point_right`
- `open_hands`
- `celebrate`
- `thinking`
- `listening`
- `demonstrate`
- `invite`
- `wave`

### 6.6 Deterministic Rules
- if the scene goal is object identification, prefer pointing or open-hand demonstration
- if the goal is learner invitation, prefer `invite` or `open_hands`
- if the goal is calm acknowledgment, prefer `listening`
- if the goal is modeled action, prefer `demonstrate`
- if the goal is success recognition, prefer bounded `celebrate`
- do not combine multiple dominant gestures in one short teaching moment

## 7. Pose Engine

### 7.1 Purpose
The Pose Engine chooses a canonical pose identifier that supports gesture, scene purpose, and accessibility needs.

### 7.2 Inputs
Use:

- `DirectionBlueprint v1`
- selected gesture plan
- scene purpose
- accessibility constraints
- Character Bible pose semantics

### 7.3 Output
Return:

```text
PosePlan
```

### 7.4 Required Fields
The `PosePlan` should define:

- `poseId`
- `bodyOrientation`
- `stanceStyle`
- `poseDurationMs`
- `poseReason`

### 7.5 Deterministic Rules
- pose selection must remain provider-independent and asset-independent
- choose poses that keep the teaching target visible
- use open, non-threatening stances by default
- use stable grounded poses when sensory support is needed
- avoid exaggerated leaning, twisting, or dynamic action poses unless explicitly required for instructional clarity

### 7.6 Hard Rule
The Pose Engine must choose canonical pose identifiers only.

It must not choose renderer-specific filenames, model rig states, or provider asset paths.

## 8. Eye Contact and Gaze Engine

### 8.1 Purpose
The Gaze Engine determines where Yimma looks and how gaze is used to guide learner attention safely.

### 8.2 Inputs
Use:

- scene purpose
- learner attention profile
- target object
- interaction state
- DirectionBlueprint attention cues

### 8.3 Output
Return:

```text
GazePlan
```

### 8.4 Required Fields
The `GazePlan` should define:

- `primaryTarget`
- `secondaryTargets`
- `eyeContactMode`
- `targetDurationsMs`
- `acknowledgmentBehavior`
- `gazeReason`

### 8.5 Deterministic Rules
- use object-focused gaze before stronger guidance mechanisms
- use brief learner acknowledgment when it supports connection and safety
- avoid prolonged direct eye contact if the profile suggests discomfort
- hold gaze on the target object long enough to support recognition
- shift gaze smoothly and predictably

## 9. Speech Behavior Engine

### 9.1 Purpose
The Speech Behavior Engine defines delivery behavior for spoken lines without generating the lines themselves.

### 9.2 Inputs
Use:

- communication profile
- educational pacing
- emotional intent
- runtime context

### 9.3 Output
Return:

```text
SpeechBehaviorPlan
```

### 9.4 Required Fields
The `SpeechBehaviorPlan` should define:

- `speechIntent`
- `pace`
- `pauseBeforeMs`
- `pauseAfterMs`
- `encouragementTiming`
- `praiseTiming`
- `questionTiming`
- `silenceWindows`
- `speechReason`

### 9.5 Deterministic Rules
- speech delivery must remain calm, predictable, and spaced
- one main delivery intent should dominate each scene
- longer processing windows should be used when the learner needs more response time
- praise timing should follow recognizable effort or completion moments
- silence should be used intentionally, not treated as empty behavior

## 10. Emotional Performance Engine

### 10.1 Purpose
The Emotional Performance Engine coordinates emotional transitions across a scene or lesson sequence.

### 10.2 Inputs
Use:

- emotional intent
- scene progression
- learner engagement estimate
- frustration estimate
- Character Bible emotional canon

### 10.3 Output
Return:

```text
EmotionalPerformancePlan
```

### 10.4 Required Fields
The `EmotionalPerformancePlan` should define:

- `startingEmotionId`
- `targetEmotionId`
- `transitionType`
- `transitionDurationMs`
- `intensityBand`
- `emotionalReason`

### 10.5 Example Transitions
Examples include:

- `neutral -> encouraging`
- `encouraging -> celebrating`
- `thinking -> listening`
- `waiting -> encouraging`

### 10.6 Deterministic Rules
- transitions should be gentle and readable
- emotional changes should reinforce educational meaning
- emotional escalation must remain bounded by sensory safety
- do not oscillate rapidly between contrasting states

## 11. Waiting, Listening, Idle, and Celebration Behavior

### 11.1 Waiting Behavior
Waiting behavior must define:

- calm pause posture
- gaze stability
- acknowledgment readiness
- non-pressuring stance

Rules:

- use waiting behavior during learner response windows
- keep waiting readable but low stimulation
- avoid repeated micro-actions that feel impatient

### 11.2 Listening Behavior
Listening behavior must define:

- receptive expression
- stable posture
- acknowledgment gaze
- supportive stillness

Rules:

- listening behavior should communicate attention and safety
- listening must never appear judgmental or impatient

### 11.3 Idle Behavior
Idle behavior must define:

- default resting expression
- resting gaze behavior
- stable neutral stance

Rules:

- idle is the fallback state between active moments
- idle must preserve immediate recognizability of Yimma

### 11.4 Celebration Behavior
Celebration behavior must define:

- success expression
- success gesture
- success duration
- sensory-safe intensity

Rules:

- celebration must remain positive but not overwhelming
- celebration should scale down when sensory load tolerance is lower

## 12. Accessibility Adaptation Engine

### 12.1 Purpose
The Accessibility Adaptation Engine modifies performance delivery without altering identity.

### 12.2 Inputs
Use:

- sensory sensitivity
- communication profile
- attention profile
- processing speed
- emotional regulation considerations

### 12.3 Output
Return:

```text
AccessibilityAdjustmentPlan
```

### 12.4 Required Fields
The `AccessibilityAdjustmentPlan` should define:

- `expressionIntensityAdjustment`
- `gestureIntensityAdjustment`
- `gazeAdjustment`
- `pacingAdjustment`
- `celebrationAdjustment`
- `waitingAdjustment`
- `accessibilityReason`

### 12.5 Deterministic Rules
- identity must remain unchanged
- performance intensity should reduce before identity traits are altered
- sensory sensitivity should reduce simultaneous motion and emotional amplitude
- slower processing speed should lengthen pauses and transition windows
- communication differences should simplify delivery rhythm rather than flatten personality

## 13. Explainability Engine

### 13.1 Purpose
Every output decision must be explainable to developers, caregivers, and auditors when needed.

### 13.2 Required Explainability Coverage
The Character Brain should explain:

- why this expression was selected
- why this gesture was selected
- why this pose was selected
- why this gaze target was selected
- why this emotional transition was selected
- why accessibility adjustments were applied

### 13.3 Output
Explainability should be included in:

- `CharacterPerformance v1`
- dedicated decision explanation methods
- future audit logs

## 14. CharacterPerformance v1 Contract

### 14.1 Purpose
`CharacterPerformance v1` is the provider-independent output contract from the Character Brain to the Render Brain.

### 14.2 Owner
Character Brain

### 14.3 Producer
Character Brain

### 14.4 Consumers
Render Brain

### 14.5 Required Fields
The contract should include:

```yaml
contractName: CharacterPerformance
contractVersion: "1.0.0"
producedAt: string
producer: character_brain
characterPerformanceId: string
lessonId: string
directionBlueprintId: string
characterId: string
characterBibleVersion: string
generatedAt: string
expressionPlan: object
gesturePlan: object
posePlan: object
gazePlan: object
speechBehavior: object
emotionalPerformance: object
accessibilityAdjustments: object
explanation: object
```

### 14.6 Contract Rules
- no provider fields
- no rendering instructions
- no prompt-generation fields
- no identity mutation fields
- all identifiers must be canonical and version-safe

## 15. Public Methods

### 15.1 Future Public Interfaces
The Character Brain should expose future interfaces such as:

```text
generateCharacterPerformance()
selectExpression()
selectGesture()
selectPose()
generateGazePlan()
generateSpeechBehavior()
generateEmotionalPerformance()
generateAccessibilityAdjustments()
validateCharacterConsistency()
explainCharacterDecision()
```

### 15.2 Interface Requirements
For each method, the implementation spec should define:

- input contract
- output contract
- validation behavior
- error cases
- side effects

### 15.3 Method Intent
- `generateCharacterPerformance()` builds the full `CharacterPerformance v1` contract
- `selectExpression()` returns a deterministic `ExpressionPlan`
- `selectGesture()` returns a deterministic `GesturePlan`
- `selectPose()` returns a deterministic `PosePlan`
- `generateGazePlan()` returns a deterministic `GazePlan`
- `generateSpeechBehavior()` returns delivery behavior only
- `generateEmotionalPerformance()` returns emotional transition behavior
- `generateAccessibilityAdjustments()` returns a bounded adaptation plan
- `validateCharacterConsistency()` checks Character Bible invariants
- `explainCharacterDecision()` returns human-readable decision rationale

## 16. Storage Strategy

### 16.1 This Phase
No storage implementation is included in this phase.

### 16.2 Future Storage Needs
Future storage may include:

- CharacterPerformance history
- performance explanations
- Character Bible version compatibility history
- audit history

### 16.3 Storage Rules
Storage must preserve:

- contract version
- Character Bible version
- determinism auditability
- explanation traceability

## 17. Validation Rules

### 17.1 Validate
The Character Brain implementation must validate:

- Character Bible compatibility
- DirectionBlueprint compatibility
- expression existence
- gesture existence
- pose identifier existence
- accessibility rules are respected
- emotional intensity remains within allowed limits
- Character Bible invariants are preserved

### 17.2 Reject
The Character Brain must reject:

- provider-specific fields
- rendering fields
- prompt-generation behavior
- identity mutations
- undefined canonical gesture or expression identifiers
- invalid emotional intensity values

## 18. Testing Strategy

### 18.1 Future Tests
Future test coverage must include:

- expression selection
- gesture selection
- pose selection
- gaze generation
- speech timing
- emotional transitions
- accessibility adaptation
- Character Bible compliance
- invariant preservation
- explainability output

### 18.2 Determinism Tests
Tests should confirm that identical inputs produce materially identical outputs.

### 18.3 Boundary Tests
Tests should cover:

- missing Character Bible fields
- invalid DirectionBlueprint input
- undefined canonical identifiers
- incompatible contract versions
- forbidden identity drift

## 19. Non-Goals

The Character Brain must not:

- generate lessons
- modify Development Brain
- modify Growth Brain
- modify Character Bible
- render media
- choose providers
- generate prompts
- own runtime orchestration

## 20. Engineering Readiness Checklist

The Character Brain is ready for implementation when:

- Character Bible is approved
- dependencies are approved
- algorithms are defined
- expression engine is complete
- gesture engine is complete
- pose engine is complete
- gaze engine is complete
- emotional engine is complete
- accessibility adaptation is complete
- validation rules are complete
- tests are designed
- implementation can proceed without further architecture decisions

## 21. Implementation Notes

### 21.1 Provider Independence
The Character Brain must remain provider-independent and renderer-independent.

### 21.2 Contract Discipline
All downstream systems must consume `CharacterPerformance v1` through contract fields only.

### 21.3 Identity Protection
The Character Brain is a performance system, not an identity-authoring system.

It must preserve Yimma's immutable canon while adapting performance to educational context.
