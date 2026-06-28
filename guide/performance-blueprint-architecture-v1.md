# Yimma Architecture v1.0

## Phase 4: Performance Blueprint Foundation

## Status
Architecture only. No production code, app behavior, caregiver workflow, lesson-player behavior, proxy behavior, rendering behavior, or changes to existing architecture specifications are defined in this phase.

## 1. Mission
Design the permanent architecture for the Performance Blueprint layer.

The Performance Blueprint translates educational intent into teachable performance.

The Lesson Brain answers:

> How should this skill be taught?

The Performance Blueprint answers:

> How should Yimma and the caregiver perform this lesson moment by moment?

It is the bridge between educational design and character delivery.

## 2. Vision
The Performance Blueprint is the instructional performance layer between the `LessonBlueprint` and the `CharacterPerformance`.

Its job is to turn lesson-level educational design into ordered teaching moments with explicit:

- Yimma delivery intent
- caregiver participation
- learner expectations
- timing and pacing
- fallback behavior
- assessment opportunities

It does not render, prompt providers, or redesign the lesson objective.

## 3. Non-Goals
The Performance Blueprint does not:

- render media
- select AI providers
- create image prompts
- own Yimma's appearance
- store child history
- change the lesson objective
- change the Growth Plan
- invent canonical concept IDs outside the Knowledge Graph

It translates lesson design into performance intent only.

## 4. Inputs
The Performance Blueprint layer consumes three main inputs.

### 4.1 LessonBlueprint v1
Produced by Lesson Brain.

Key inputs include:

- lesson objective
- target skill
- instructional strategy
- reinforcement strategy
- assessment plan
- completion criteria
- scene requirements
- adaptation rules

### 4.2 Knowledge Graph
Provides canonical references for:

- scene types
- Yimma actions
- caregiver roles
- learner expectations
- assessments
- transitions
- reinforcement moments

### 4.3 DevelopmentSnapshot v1
Used only for delivery constraints such as:

- communication profile
- sensory profile
- attention estimate
- pacing needs

Boundary rule:
The Performance Blueprint may use Development Snapshot to shape delivery, but must not redefine the learner model or change long-term planning.

## 5. Core Responsibilities

### 5.1 Scene Sequencing
Convert lesson structure into ordered teaching moments.

Each scene must include:

- purpose
- expected learner action
- Yimma behavior
- caregiver behavior
- transition rule
- assessment opportunity

### 5.2 Yimma Delivery Intent
Define what Yimma should do educationally.

Examples:

- greet learner warmly
- point to hairbrush
- model brushing motion
- pause for learner response
- celebrate success
- gently repeat instruction

The Performance Blueprint defines educational intent, not render syntax.

### 5.3 Caregiver Role
Define what the caregiver should do in each moment.

Examples:

- observe
- prompt verbally
- provide physical support
- wait silently
- reinforce completion

### 5.4 Learner Expectation
Define what the learner is expected to do in each moment.

Examples:

- look at object
- point to object
- touch object
- imitate motion
- complete step independently

### 5.5 Timing and Pacing
Define performance timing values such as:

- scene duration estimate
- pause duration
- wait time
- transition timing
- repetition count

### 5.6 Fallback Paths
Define what happens if the learner:

- does not respond
- becomes frustrated
- partially completes the step
- needs prompting
- refuses
- disengages

### 5.7 Assessment Moments
Identify where evidence should be captured and what outcomes are recordable.

Examples:

- independent success
- prompted success
- partial success
- refusal
- no response

## 6. Architectural Boundaries

### 6.1 Upstream Inputs
The Performance Blueprint depends on:

- Lesson Brain for educational design
- Knowledge Graph for canonical delivery concepts
- Development Snapshot for delivery constraints

### 6.2 Downstream Consumers
The Performance Blueprint may produce data for:

- Character Brain
- Experience Brain

### 6.3 Boundary Rule
The Performance Blueprint may translate lesson design into performance intent, but it may not alter:

- lesson objective
- growth priorities
- learner developmental history
- canonical concept ownership
- provider execution logic

## 7. Output Contract
The layer produces:

```text
PerformanceBlueprint v1
```

This contract is consumed by the Character Brain.

It must include:

- `performanceId`
- `lessonBlueprintId`
- `graphVersion`
- `scenePerformances`
- `caregiverRoles`
- `learnerExpectations`
- `timingPlan`
- `transitionPlan`
- `assessmentMoments`
- `fallbackPaths`
- `explainability`

### 7.1 Output Contract Shape

```yaml
PerformanceBlueprint:
  performanceId: string
  lessonBlueprintId: string
  childId: string
  graphVersion: string
  producedAt: string
  scenePerformances: ScenePerformance[]
  caregiverRoles: CaregiverIntent[]
  learnerExpectations: LearnerExpectation[]
  timingPlan: TimingPlan
  transitionPlan: TransitionPlan
  assessmentMoments: AssessmentMoment[]
  fallbackPaths: FallbackPath[]
  explainability: PerformanceExplanation
```

### 7.2 Output Rules

- no provider prompts
- no rendering details
- no direct pose or image syntax
- educational intent only

## 8. ScenePerformance Model
Each scene performance defines one moment of educational delivery.

### 8.1 Model

```yaml
scenePerformance:
  sceneId: string
  purpose: string
  educationalIntent: string
  yimmaIntent:
    action: string
    emotion: string
    expression: string
    gesture: string[]
    speechIntent: string | null
    waitBehavior: string
  caregiverIntent:
    role: string
    promptLevel: string
    supportType: string
  learnerExpectation:
    expectedAction: string[]
    successCriteria: string[]
    partialSuccessCriteria: string[]
  timing:
    estimatedDuration: number
    waitTime: number
    repeatLimit: number
  transition:
    onSuccess: string
    onPartial: string
    onNoResponse: string
    onFrustration: string
  assessment:
    evidenceType: string
    recordableOutcomes: string[]
```

### 8.2 ScenePerformance Rules

- each scene must have one educational purpose
- Yimma intent must be educationally meaningful, not purely visual
- caregiver intent must be explicit when caregiver participation is expected
- learner expectation must be measurable
- transitions must be defined for multiple outcomes

## 9. Timing And Pacing Model

### 9.1 Purpose
Timing and pacing ensure the lesson remains developmentally appropriate and responsive.

### 9.2 TimingPlan Contract

```yaml
TimingPlan:
  totalEstimatedDurationSeconds: number
  perSceneTiming:
    - sceneId: string
      estimatedDurationSeconds: number
      waitTimeSeconds: number
      transitionDelaySeconds: number
      repeatLimit: number
  pacingProfile:
    tempo: slow | moderate | dynamic
    attentionProtection: string[]
    overloadAvoidance: string[]
```

### 9.3 Timing Rules

- timing must respect learner pacing needs from Development Snapshot
- waiting should be intentional, not arbitrary
- repeat limits must prevent over-prompting or overload

## 10. Transition Model

### 10.1 Purpose
Transitions define what performance move should happen next depending on learner response.

### 10.2 TransitionPlan Contract

```yaml
TransitionPlan:
  transitions:
    - sceneId: string
      onSuccess: string
      onPartial: string
      onNoResponse: string
      onFrustration: string
      onCaregiverInterrupt: string | null
```

### 10.3 Transition Rules

- success transitions should move the lesson forward
- partial success may repeat, simplify, or continue with support
- frustration transitions should reduce load or pause
- interruption transitions should preserve recoverability

## 11. Fallback Model

### 11.1 Purpose
Fallback paths define how the lesson remains safe and teachable when the primary plan does not work in the moment.

### 11.2 FallbackPath Contract

```yaml
FallbackPath:
  id: string
  sceneId: string
  trigger: no_response | frustration | repeated_failure | refusal | caregiver_interrupt
  fallbackAction: simplify | repeat | add_prompt | pause | skip_to_completion | stop_session
  rationale: string
```

### 11.3 Fallback Rules

- fallback paths must preserve child dignity
- fallback must not silently rewrite the educational goal
- fallback should prefer safe completion over forced persistence

## 12. Assessment Moments

### 12.1 Purpose
Assessment moments define where evidence can be captured during performance.

### 12.2 AssessmentMoment Contract

```yaml
AssessmentMoment:
  id: string
  sceneId: string
  evidenceType: string
  recordableOutcomes:
    - independent
    - prompted
    - partial
    - refusal
    - no_response
  successEvidence: string[]
  partialEvidence: string[]
  promptThresholdRule: string
```

### 12.3 Assessment Rules

- assessment opportunities must align with Lesson Blueprint assessment plan
- evidence types should align with Knowledge Graph assessment concepts
- moments must be explicit enough for downstream runtime capture

## 13. Explainability Model

### 13.1 Purpose
Every performance decision must be explainable.

The Performance Blueprint must answer questions such as:

- why did Yimma pause for 5 seconds
- why did the caregiver prompt verbally
- why did the lesson repeat Scene 2
- why did Yimma celebrate here

### 13.2 Source Attribution
Explanations must reference:

- LessonBlueprint
- DevelopmentSnapshot
- Knowledge Graph

### 13.3 PerformanceExplanation Contract

```yaml
PerformanceExplanation:
  performanceId: string
  sceneReasons:
    - sceneId: string
      sequencingReason: string[]
      yimmaIntentReason: string[]
      caregiverRoleReason: string[]
      learnerExpectationReason: string[]
      timingReason: string[]
      fallbackReason: string[]
  sourceReferences:
    lessonBlueprintFields: string[]
    developmentSnapshotFields: string[]
    knowledgeGraphNodeIds: string[]
```

## 14. Public Interfaces
Interfaces only. No implementation is defined in this phase.

### 14.1 `generatePerformanceBlueprint(lessonBlueprint, developmentSnapshot)`
Purpose:
Generate the full provider-independent performance plan for one lesson.

Output:

```yaml
PerformanceBlueprint
```

### 14.2 `generateScenePerformances(lessonBlueprint)`
Purpose:
Translate lesson structure into ordered teaching moments.

Output:

```yaml
ScenePerformance[]
```

### 14.3 `defineYimmaIntent(scenePlan)`
Purpose:
Determine Yimma's educational behavior for a scene.

Output:

```yaml
YimmaIntent
```

### 14.4 `defineCaregiverRole(scenePlan)`
Purpose:
Determine caregiver participation for a scene.

Output:

```yaml
CaregiverIntent
```

### 14.5 `defineLearnerExpectation(scenePlan)`
Purpose:
Define the expected learner action and measurable criteria.

Output:

```yaml
LearnerExpectation
```

### 14.6 `defineTransitionPlan(scenePlan)`
Purpose:
Define transition behavior for scene outcomes.

Output:

```yaml
TransitionPlan
```

### 14.7 `defineAssessmentMoments(scenePlan)`
Purpose:
Define evidence capture opportunities.

Output:

```yaml
AssessmentMoment[]
```

### 14.8 `explainPerformanceDecision(performanceBlueprintId)`
Purpose:
Return a human-reviewable explanation of why the performance plan was designed this way.

Output:

```yaml
PerformanceExplanation
```

## 15. Core Data Model
This phase defines structure and contracts only. No runtime implementation is defined here.

### 15.1 PerformanceBlueprint
Defined in Section 7.

### 15.2 ScenePerformance
Defined in Section 8.

### 15.3 YimmaIntent

```yaml
YimmaIntent:
  action: string
  emotion: string
  expression: string
  gesture: string[]
  speechIntent: string | null
  waitBehavior: string
```

### 15.4 CaregiverIntent

```yaml
CaregiverIntent:
  role: string
  promptLevel: string
  supportType: string
  instructions: string[]
```

### 15.5 LearnerExpectation

```yaml
LearnerExpectation:
  expectedAction: string[]
  successCriteria: string[]
  partialSuccessCriteria: string[]
```

### 15.6 TimingPlan
Defined in Section 9.

### 15.7 TransitionPlan
Defined in Section 10.

### 15.8 FallbackPath
Defined in Section 11.

### 15.9 AssessmentMoment
Defined in Section 12.

### 15.10 PerformanceExplanation
Defined in Section 13.

## 16. Entity Relationships

```mermaid
classDiagram
  LessonBlueprint --> PerformanceBlueprint
  DevelopmentSnapshot --> PerformanceBlueprint
  KnowledgeGraph --> PerformanceBlueprint
  PerformanceBlueprint "1" --> "many" ScenePerformance
  ScenePerformance "1" --> "1" YimmaIntent
  ScenePerformance "1" --> "1" CaregiverIntent
  ScenePerformance "1" --> "1" LearnerExpectation
  PerformanceBlueprint "1" --> "1" TimingPlan
  PerformanceBlueprint "1" --> "1" TransitionPlan
  PerformanceBlueprint "1" --> "many" FallbackPath
  PerformanceBlueprint "1" --> "many" AssessmentMoment
  PerformanceBlueprint "1" --> "1" PerformanceExplanation
```

## 17. Relationship To Character Brain
The Character Brain consumes `PerformanceBlueprint v1`.

It translates Yimma delivery intent into:

```text
CharacterPerformance v1
```

The Performance Blueprint says:

> Yimma should encourage and point to the hairbrush.

The Character Brain decides:

> Which exact pose, expression, voice tone, and animation cues represent that intent.

Boundary rule:
The Character Brain may interpret performance intent into character expression, but it may not redesign the instructional performance objective.

## 18. Relationship To Experience Brain
The Experience Brain may use `PerformanceBlueprint` during runtime to manage:

- pacing
- waiting
- retry
- caregiver prompts
- session adaptation
- interruption recovery

Boundary rule:
The Experience Brain may execute runtime adjustments inside allowed fallback and transition rules, but it should not silently redefine the blueprint's educational purpose.

## 19. Design Principles
The Performance Blueprint must be:

- provider-independent
- render-independent
- child-centered
- explainable
- instructionally grounded
- compatible with animation
- compatible with interactive sessions
- compatible with future video generation

## 20. Extension Strategy
The architecture must support future:

- lesson domains
- additional caregiver support modes
- richer interaction models
- multimodal Yimma delivery
- future video and interactive renderers

without redesigning the core performance contract.

Extension rules:

- new intent fields should be additive and optional where possible
- canonical references should come from the Knowledge Graph
- performance intent must remain separate from render execution

## 21. Implementation Guardrails

- do not place provider prompts inside Performance Blueprint
- do not place rendering syntax inside Performance Blueprint
- do not let performance logic silently change lesson objectives
- keep Yimma delivery intent separate from character-expression implementation
- keep caregiver and learner roles explicit
- ensure fallback and transition paths remain explainable

## 22. Open Decisions Deferred To Implementation
These are intentionally deferred:

- exact runtime scheduler behavior
- persistence format for blueprints
- offline sync strategy
- performance validation tooling
- live orchestration implementation

These are implementation choices, not architectural omissions.

## 23. Definition Of Done
This phase is complete when another engineer can implement the Performance Blueprint layer entirely from this specification without inferring missing educational or architectural decisions.

This document becomes the Performance Blueprint chapter of Yimma Architecture v1.0.
