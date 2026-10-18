# Yimma Engineering Spec v1

## Performance Blueprint Engineering Specification

## Status
Engineering design only. No production code, app behavior, caregiver flow, lesson-player behavior, proxy behavior, rendering behavior, Knowledge Graph data, Knowledge Graph service code, existing architecture specifications, or existing engineering specifications are modified in this phase.

## 1. Purpose
This document defines how the Yimma Performance Blueprint layer should be engineered when implementation begins.

The Performance Blueprint layer converts:

- `LessonBlueprint v1`

into:

- `PerformanceBlueprint v1`

It answers:

> How should this lesson be performed moment by moment?

It is the bridge between educational design and character delivery. It does not render media, create provider prompts, choose pose assets, or redesign lesson objectives.

## 2. Dependencies

### 2.1 Required Upstream Dependencies
The Performance Blueprint layer depends on:

- `LessonBlueprint v1`
- `DevelopmentSnapshot v1`
- the Knowledge Graph service at [knowledgeGraphService.js](C:/dev/yimmaapp2-yms87a1fxzrcwyeckuo/lib/knowledge-graph/knowledgeGraphService.js)
- `PerformanceBlueprint v1` as the canonical performance output contract
- caregiver context
- `graphVersion`

### 2.2 Graph Dependency Rule
The layer must never read raw graph JSON files directly.

It must use only the Knowledge Graph service for:

- canonical ID resolution
- scene template lookup
- character action lookup
- assessment method lookup
- related concept lookup when needed for performance explanation
- graph version access

### 2.3 Upstream Boundary Rule
The Performance Blueprint layer may translate `LessonBlueprint v1` into performance intent, but it must not alter:

- lesson objective
- growth priorities
- learner-state source of truth
- canonical Knowledge Graph ownership

## 3. Core Responsibilities

### 3.1 Scene Performance Generation
Convert lesson structure and scene requirements into ordered instructional performance moments.

### 3.2 Yimma Intent Definition
Define what Yimma should do educationally in each scene, including:

- action intent
- emotion intent
- speech intent
- wait behavior

### 3.3 Caregiver Role Definition
Define explicit caregiver participation for each moment when relevant.

### 3.4 Learner Expectation Definition
Define what the learner is expected to attempt in each scene, plus measurable success and partial-success criteria.

### 3.5 Timing Plan Generation
Design per-scene timing, wait time, repeat limits, and pacing constraints.

### 3.6 Transition Plan Generation
Define how the performance moves between scenes and outcomes.

### 3.7 Fallback Path Generation
Define what should happen when the learner or session departs from the primary path.

### 3.8 Assessment Moment Mapping
Translate lesson-level assessment plans into recordable scene-level performance moments.

### 3.9 Explainability
Every performance decision must be explainable using Lesson Blueprint fields, Development Snapshot constraints, caregiver context, and Knowledge Graph references.

## 4. Data Inputs

### 4.1 Top-Level Request Shape
Future implementations should support an input envelope shaped like:

```yaml
PerformanceBlueprintInput:
  lessonBlueprintId: string
  lessonBlueprint: LessonBlueprint
  developmentSnapshot: DevelopmentSnapshot
  caregiverContext: CaregiverContext
  sessionConstraints: SessionConstraints
  knowledgeGraphReferences: KnowledgeGraphReferenceContext
  requestedAt: string
```

### 4.2 lessonBlueprintId
Required.

Purpose:

- binds the performance plan to one instructional blueprint

### 4.3 LessonBlueprint v1
Required.

Expected to supply:

- objective
- prerequisite status
- teaching strategy
- lesson structure
- reinforcement plan
- assessment plan
- adaptation rules
- caregiver role
- completion criteria

### 4.4 DevelopmentSnapshot v1
Required.

Expected to supply delivery constraints such as:

- communication profile
- sensory profile
- engagement profile
- recommended constraints
- attention and pacing signals

### 4.5 caregiverContext
Required.

Expected shape:

```yaml
CaregiverContext:
  caregiverGoal: string | null
  caregiverParticipationTolerance: low | medium | high | unknown
  contextualNotes: string[]
  preferredSupportStyle: string[]
```

### 4.6 sessionConstraints
Required.

Expected shape:

```yaml
SessionConstraints:
  maxDurationMinutes: number | null
  maxTransitionCount: number | null
  avoidSensoryTriggers: string[]
  requireCaregiverPresence: boolean | null
  notes: string[]
```

### 4.7 Knowledge Graph references
Required.

Expected shape:

```yaml
KnowledgeGraphReferenceContext:
  graphVersion: string
  targetSkillId: string
  sceneTemplateIds: string[]
  characterActionIds: string[]
  assessmentMethodIds: string[]
```

## 5. Output Contract

### 5.1 PerformanceBlueprint v1
Future implementations should produce `PerformanceBlueprint v1` shaped like:

```yaml
PerformanceBlueprint:
  performanceBlueprintId: string
  lessonBlueprintId: string
  childId: string
  graphVersion: string
  generatedAt: string
  scenePerformances: ScenePerformance[]
  timingPlan: TimingPlan
  transitionPlan: TransitionPlan
  caregiverRoles: CaregiverRoleAssignment[]
  learnerExpectations: LearnerExpectation[]
  assessmentMoments: AssessmentMoment[]
  fallbackPaths: FallbackPath[]
  explanation: PerformanceExplanation
```

### 5.2 scenePerformances
Suggested shape:

```yaml
ScenePerformance:
  sceneId: string
  order: number
  purpose: string
  educationalIntent: string
  yimmaIntent: YimmaIntent
  caregiverIntent: CaregiverIntent
  learnerExpectationId: string
  transitionRuleIds: string[]
  assessmentMomentIds: string[]
```

### 5.3 timingPlan
Suggested shape:

```yaml
TimingPlan:
  totalEstimatedDurationSeconds: number
  perSceneTiming:
    - sceneId: string
      estimatedDurationSeconds: number
      waitTimeSeconds: number
      repeatLimit: number
      transitionDelaySeconds: number
  pacingProfile:
    tempo: slow | moderate | dynamic
    attentionProtection: string[]
    overloadAvoidance: string[]
```

### 5.4 transitionPlan
Suggested shape:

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

### 5.5 caregiverRoles
Suggested shape:

```yaml
CaregiverRoleAssignment:
  sceneId: string
  role: observe | wait | verbal_prompt | model | physical_support | reinforce
  promptLevel: none | low | medium | high
  instructions: string[]
```

### 5.6 learnerExpectations
Suggested shape:

```yaml
LearnerExpectation:
  sceneId: string
  expectedAction: string[]
  successCriteria: string[]
  partialSuccessCriteria: string[]
```

### 5.7 assessmentMoments
Suggested shape:

```yaml
AssessmentMoment:
  momentId: string
  sceneId: string
  evidenceType: string
  recordableOutcomes: string[]
  successEvidence: string[]
  partialEvidence: string[]
```

### 5.8 fallbackPaths
Suggested shape:

```yaml
FallbackPath:
  fallbackPathId: string
  sceneId: string
  trigger: no_response | partial_success | refusal | frustration | caregiver_interruption | quick_success | repeated_failure
  fallbackAction: simplify | repeat | add_prompt | pause | shorten | move_to_completion | stop_and_review
  rationale: string
```

### 5.9 explanation
Suggested shape:

```yaml
PerformanceExplanation:
  summary: string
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
    caregiverContextFields: string[]
```

### 5.10 Forbidden Fields
`PerformanceBlueprint v1` must not include:

- rendering fields
- provider prompts
- character pose asset references
- provider payload fields
- image model configuration
- render execution directives

## 6. Deterministic v1 Algorithms
This section defines deterministic v1 design rules, not runtime code.

### 6.1 Scene Performance Generation

#### 6.1.1 Inputs
Use:

- `LessonBlueprint.sceneRequirements` or equivalent scene plan fields
- lesson structure
- assessment plan
- reinforcement plan

#### 6.1.2 Output
Return:

- ordered `scenePerformances`

#### 6.1.3 Generation Rules
- preserve instructional order from the lesson blueprint
- preserve one educational purpose per scene
- attach Yimma intent, caregiver role, learner expectation, transition references, and assessment references to each scene
- keep scene intent educational rather than visual

### 6.2 Yimma Intent Mapping

#### 6.2.1 Inputs
Use:

- scene purpose
- educational intent
- Knowledge Graph character actions

#### 6.2.2 Output
Return:

- Yimma action intent
- emotion intent
- speech intent
- wait behavior

#### 6.2.3 Suggested Rules
- if the scene teaches attention to an object, prefer pointing, orienting, or modeling intent
- if the scene teaches action imitation, prefer modeling and supportive wait behavior
- if the scene marks completion, prefer calm celebration intent
- speech intent must stay instructional and concise

### 6.3 Caregiver Role Mapping

#### 6.3.1 Inputs
Use:

- learner support needs
- lesson strategy
- prompt level
- scene purpose

#### 6.3.2 Output
Return one or more of:

- observe
- wait
- verbal prompt
- model
- physical support
- reinforce

#### 6.3.3 Suggested Rules
- if prompt complexity should stay low, favor observe and wait before verbal prompting
- if physical support is allowed, reserve it for strong support conditions only
- caregiver role must remain explicit, not implied

### 6.4 Learner Expectation Mapping

#### 6.4.1 Inputs
Use:

- target skill
- subskill
- assessment method
- lesson objective

#### 6.4.2 Output
Return:

- expected action
- success criteria
- partial success criteria

#### 6.4.3 Suggested Rules
- expected action must be measurable
- success criteria must map cleanly to recordable evidence
- partial success must remain distinguishable from refusal and no response

### 6.5 Timing Plan

#### 6.5.1 Inputs
Use:

- attention estimate
- lesson duration
- scene count
- wait tolerance

#### 6.5.2 Output
Return:

- estimated scene duration
- wait time
- repeat limit
- transition timing

#### 6.5.3 Suggested Deterministic Rules
- divide total estimated lesson duration across scenes with heavier weight for core teaching scenes
- shorter attention tolerance reduces repeat limit and transition delay
- low wait tolerance reduces idle wait duration and increases support-transition likelihood

### 6.6 Fallback Path Generation

#### 6.6.1 Required Triggers
Handle:

- no response
- partial success
- refusal
- frustration
- caregiver interruption
- quick success
- repeated failure

#### 6.6.2 Suggested Response Rules
- `no_response`:
  - simplify, repeat, or add prompt
- `partial_success`:
  - reinforce, repeat target portion, record partial evidence
- `refusal`:
  - pause, shorten, or move to safe completion
- `frustration`:
  - reduce load, pause, or stop-and-review
- `caregiver_interruption`:
  - pause safely or shorten
- `quick_success`:
  - fade support or move forward
- `repeated_failure`:
  - simplify or stop-and-review

### 6.7 Assessment Moment Mapping

#### 6.7.1 Inputs
Use:

- lesson assessment plan
- learner expectation
- scene order

#### 6.7.2 Output
Return:

- scene-level recordable moments

#### 6.7.3 Mapping Rules
- every assessment moment must map to one scene
- every recordable outcome must align with Lesson Brain assessment definitions
- evidence wording must be compatible with Development Brain evidence ingestion

## 7. Public Methods
This section defines future service interfaces only.

### 7.1 generatePerformanceBlueprint(lessonBlueprint, developmentSnapshot, options)

#### Purpose
Generate a full `PerformanceBlueprint v1`.

#### Input
```yaml
lessonBlueprint: LessonBlueprint
developmentSnapshot: DevelopmentSnapshot
options:
  caregiverContext: object | null
  sessionConstraints: object | null
```

#### Output
```yaml
PerformanceBlueprint
```

#### Error Cases
- invalid `LessonBlueprint` contract version
- invalid `DevelopmentSnapshot` contract version
- graphVersion mismatch
- scene requirements missing
- invalid Knowledge Graph references

#### Dependency Contracts
- must consume `LessonBlueprint v1`
- must consume `DevelopmentSnapshot v1`
- must use Knowledge Graph service only

### 7.2 generateScenePerformances(context)

#### Purpose
Translate lesson structure into ordered teaching moments.

#### Input
```yaml
context: PerformanceBlueprintInput
```

#### Output
```yaml
ScenePerformance[]
```

#### Error Cases
- missing lesson scenes
- invalid ordering inputs

### 7.3 defineYimmaIntent(scenePlan, context)

#### Purpose
Define Yimma’s instructional intent for a scene.

#### Input
```yaml
scenePlan: object
context: PerformanceBlueprintInput
```

#### Output
```yaml
YimmaIntent
```

#### Error Cases
- no graph-valid character action available
- unsupported scene purpose

### 7.4 defineCaregiverRole(scenePlan, context)

#### Purpose
Define caregiver participation for a scene.

#### Input
```yaml
scenePlan: object
context: PerformanceBlueprintInput
```

#### Output
```yaml
CaregiverRoleAssignment
```

#### Error Cases
- caregiver context conflicts with required support level

### 7.5 defineLearnerExpectation(scenePlan, context)

#### Purpose
Define the expected learner action and measurable criteria.

#### Input
```yaml
scenePlan: object
context: PerformanceBlueprintInput
```

#### Output
```yaml
LearnerExpectation
```

#### Error Cases
- no measurable expectation can be formed
- lesson objective and scene objective conflict

### 7.6 defineTimingPlan(context)

#### Purpose
Generate the timing and pacing plan.

#### Input
```yaml
context: PerformanceBlueprintInput
```

#### Output
```yaml
TimingPlan
```

#### Error Cases
- impossible duration constraints
- unsupported attention profile inputs

### 7.7 defineTransitionPlan(context)

#### Purpose
Generate transition behavior across outcomes.

#### Input
```yaml
context: PerformanceBlueprintInput
```

#### Output
```yaml
TransitionPlan
```

#### Error Cases
- missing scene outcome rules
- incompatible fallback configuration

### 7.8 defineFallbackPaths(context)

#### Purpose
Generate explicit fallback paths.

#### Input
```yaml
context: PerformanceBlueprintInput
```

#### Output
```yaml
FallbackPath[]
```

#### Error Cases
- required trigger categories missing

### 7.9 defineAssessmentMoments(context)

#### Purpose
Map assessment logic into scene-level recordable events.

#### Input
```yaml
context: PerformanceBlueprintInput
```

#### Output
```yaml
AssessmentMoment[]
```

#### Error Cases
- assessment plan missing
- recordable outcomes do not map to scenes

### 7.10 explainPerformanceDecision(performanceBlueprintId)

#### Purpose
Return a human-reviewable explanation for the performance plan.

#### Input
```yaml
performanceBlueprintId: string
```

#### Output
```yaml
PerformanceExplanation
```

#### Error Cases
- blueprint not found
- explanation audit entry missing

## 8. Storage Strategy
This phase does not implement storage.

Future implementation should plan for storage of:

- generated performance blueprints
- scene performance history
- explanation audit trail
- caregiver override history
- blueprint version history

### 8.1 Recommended Persistence Approach
Recommended v1 approach:

- file-backed or local persistence for deterministic development testing
- future relational or document-backed persistence for production
- append-oriented blueprint version history for auditability

### 8.2 Recommended Storage Entities
- `performance_blueprints`
- `scene_performance_history`
- `performance_explanation_audit`
- `caregiver_override_history`
- `performance_blueprint_versions`

### 8.3 Audit Requirements
Stored records should retain:

- upstream blueprint lineage
- graphVersion
- generated timestamp
- scene sequencing rationale
- timing rationale
- fallback rationale

## 9. Validation Rules

### 9.1 Required Validation
Future implementation must validate:

- `LessonBlueprint` contract compatibility
- `DevelopmentSnapshot` contract compatibility
- graphVersion compatibility
- required `scenePerformances` present
- every scene has Yimma intent
- every scene has learner expectation
- every assessment moment maps to a scene
- fallback paths exist for no response and frustration
- no provider-specific fields
- no rendering fields

### 9.2 Forbidden Terms
The following forbidden terms must not appear in `PerformanceBlueprint` fields:

- `openai`
- `leonardo`
- `runway`
- `sora`
- `kling`
- `prompt`
- `image_model`
- `render_provider`

### 9.3 Contract Hygiene Rules
`PerformanceBlueprint v1` must fail validation when:

- provider payload fields appear
- prompt-generation text is embedded as structure
- rendering directives appear
- pose or asset file paths appear

## 10. Testing Strategy
Future implementation should include tests for:

- valid `PerformanceBlueprint` generation
- invalid `LessonBlueprint` rejection
- graphVersion mismatch handling
- scene performance generation
- Yimma intent mapping
- caregiver role mapping
- learner expectation mapping
- timing plan generation
- fallback path generation
- assessment moment mapping
- explainability output
- provider contamination rejection

### 10.1 Unit Tests
Unit tests should cover:

- scene ordering logic
- Yimma intent mapping rules
- caregiver role selection
- learner expectation derivation
- timing distribution
- fallback trigger mapping

### 10.2 Integration Tests
Integration tests should cover:

- upstream contract compatibility
- Knowledge Graph service usage instead of raw graph reads
- assessment moments aligned with lesson assessment plan
- performance outputs compatible with Character Brain handoff

### 10.3 Fixture Tests
Use deterministic fixtures for:

- smooth learner success path
- learner needing repeated prompting
- learner with low wait tolerance
- caregiver interruption scenario
- frustration-triggered fallback path

### 10.4 Validation Tests
Tests should verify:

- forbidden provider terms are rejected
- rendering fields are rejected
- missing Yimma intent fails
- missing learner expectation fails
- missing no-response fallback fails

## 11. Non-Goals
The Performance Blueprint layer must not:

- render media
- select AI providers
- own Yimma character identity
- choose actual pose assets
- generate prompts
- store learner profile as source of truth
- mutate Development Brain data
- mutate Growth Brain data
- mutate Knowledge Graph data
- manage live runtime state

It is a performance-intent layer only.

## 12. Engineering Readiness Checklist
Future implementation readiness should explicitly confirm:

- Architecture approved
- Engineering spec complete
- Contracts frozen
- Dependencies defined
- Storage designed
- APIs designed
- Validation rules defined
- Tests designed
- Ready for implementation

## 13. Definition Of Done
This spec is complete when an engineer can implement Performance Blueprint v1 without making additional architecture, dependency, output-contract, validation, storage-strategy, or deterministic-algorithm decisions.
