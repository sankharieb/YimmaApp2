# Yimma Engineering Spec v1

## Lesson Brain Engineering Specification

## Status
Engineering design only. No production code, app behavior, caregiver flow, lesson-player behavior, proxy behavior, rendering behavior, Knowledge Graph data, Knowledge Graph service code, existing architecture specifications, or existing engineering specifications are modified in this phase.

## 1. Purpose
This document defines how the Yimma Lesson Brain should be engineered when implementation begins.

The Lesson Brain is the subsystem that answers:

> How should this concept be taught today?

It consumes:

- `DevelopmentSnapshot v1`
- `GrowthPlan v1`
- Knowledge Graph service outputs
- caregiver context

It produces:

- `LessonBlueprint v1`
- instructional strategy decisions
- lesson structure decisions
- reinforcement plans
- assessment plans
- adaptation rules
- explainability output

The Lesson Brain is an instructional-design subsystem. It does not render media, generate provider prompts, own Yimma’s character identity, or manage runtime session state.

## 2. Dependencies

### 2.1 Required Upstream Dependencies
The Lesson Brain depends on:

- `DevelopmentSnapshot v1`
- `GrowthPlan v1`
- the Knowledge Graph service at [knowledgeGraphService.js](C:/dev/yimmaapp2-yms87a1fxzrcwyeckuo/lib/knowledge-graph/knowledgeGraphService.js)
- `LessonBlueprint v1` as the canonical planning output contract
- caregiver session context
- `graphVersion`

### 2.2 Graph Dependency Rule
The Lesson Brain must never read raw graph JSON files directly.

It must use only the Knowledge Graph service for:

- target skill lookup
- canonical ID resolution
- prerequisite lookup
- subskill lookup
- teaching strategy lookup
- scene template lookup
- character action lookup
- assessment method lookup
- graph version access

### 2.3 Contract Dependency Rule
The Lesson Brain must consume:

- `DevelopmentSnapshot v1` as the canonical learner-state read model
- `GrowthPlan v1` as the canonical developmental-direction read model

It must not directly access upstream brains’ internal storage tables or implementation objects.

## 3. Core Responsibilities

### 3.1 Objective Selection
Select the exact lesson objective for this learner at this moment.

This includes:

- narrowing broad growth focus into a teachable session objective
- honoring caregiver requested skill when appropriate
- respecting readiness and prerequisite stability

### 3.2 Target Skill Validation
Validate that the target skill:

- exists in the Knowledge Graph
- resolves to a canonical ID
- is compatible with current graph version
- is not blocked by invalid prerequisites or stale graph references

### 3.3 Prerequisite Verification
Verify prerequisite state using:

- Knowledge Graph prerequisite traversal
- `DevelopmentSnapshot` skill progress summary
- `GrowthPlan` readiness and blocker signals

### 3.4 Instructional Strategy Selection
Choose the best instructional approach for the learner’s current state and the target skill.

### 3.5 Lesson Structure Generation
Design lesson duration, step count, repetition, transitions, and assessment placement.

### 3.6 Reinforcement Planning
Define:

- reinforcement type
- reinforcement timing
- reinforcement fading logic
- caregiver role in reinforcement delivery

### 3.7 Assessment Planning
Define:

- what success looks like
- what partial success looks like
- which moments should record evidence
- which Knowledge Graph assessment methods apply

### 3.8 Cognitive Load Control
Constrain lesson complexity so it remains appropriate for the learner’s current communication, engagement, sensory, and frustration profile.

### 3.9 Adaptation Rule Generation
Define deterministic adaptation rules for common live-session conditions.

### 3.10 Explainability
All Lesson Brain decisions must be explainable through Development Brain inputs, Growth Brain inputs, Knowledge Graph references, and caregiver context.

## 4. Data Inputs

### 4.1 Top-Level Request Shape
Future implementations should support an input envelope shaped like:

```yaml
LessonBrainInput:
  childId: string
  targetSkillId: string
  developmentSnapshot: DevelopmentSnapshot
  growthPlan: GrowthPlan
  caregiverContext: CaregiverContext
  requestedDurationMinutes: number | null
  environmentContext: EnvironmentContext
  sessionConstraints: SessionConstraints
  requestedAt: string
```

### 4.2 childId
Required.

Purpose:

- scopes the lesson to one learner
- validates contract lineage across Development and Growth inputs

### 4.3 targetSkillId
Required.

Purpose:

- identifies the intended target skill for today’s lesson

Rule:
Must be resolved through Knowledge Graph canonical ID rules before lesson generation proceeds.

### 4.4 DevelopmentSnapshot
Required.

Expected to supply:

- learner profile summary
- communication profile
- sensory profile
- engagement profile
- skill progress summary
- strengths
- current challenges
- readiness signals
- recommended constraints

### 4.5 GrowthPlan
Required.

Expected to supply:

- current focus
- next recommended skills
- readiness assessments
- regression risks
- adaptive difficulty recommendations
- explanation and confidence summary

### 4.6 caregiverContext
Required.

Expected shape:

```yaml
CaregiverContext:
  caregiverGoal: string | null
  caregiverParticipationTolerance: low | medium | high | unknown
  preferredLessonStyle: string[]
  contextualNotes: string[]
```

### 4.7 requestedDuration
Optional.

Purpose:

- constrain lesson duration when caregiver or system explicitly requests a time window

### 4.8 environmentContext
Required.

Expected shape:

```yaml
EnvironmentContext:
  environmentId: string | null
  locationType: home | clinic | school | community | unknown
  availableObjects: string[]
  noiseLevel: low | medium | high | unknown
  spaceConstraints: string[]
```

### 4.9 sessionConstraints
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

## 5. Output Contract

### 5.1 LessonBlueprint v1
Future implementations should produce `LessonBlueprint v1` shaped like:

```yaml
LessonBlueprint:
  lessonBlueprintId: string
  childId: string
  targetSkillId: string
  graphVersion: string
  generatedAt: string
  objective: LessonObjective
  prerequisiteStatus: PrerequisiteStatus
  teachingStrategy: TeachingStrategySelection
  lessonStructure: LessonStructure
  reinforcementPlan: ReinforcementPlan
  assessmentPlan: AssessmentPlan
  adaptationRules: AdaptationRule[]
  caregiverRole: CaregiverRole
  completionCriteria: CompletionCriteria
  explanation: LessonExplanation
```

### 5.2 objective
Suggested shape:

```yaml
LessonObjective:
  selectedSkillId: string
  todaysGoal: string
  learnerStateTarget: introduced | practicing | emerging | maintenance | review
  reason: string
  confidence: number
```

### 5.3 prerequisiteStatus
Suggested shape:

```yaml
PrerequisiteStatus:
  satisfied: string[]
  unstable: string[]
  missing: string[]
  overallStatus: clear | partial | blocked
  rationale: string[]
```

### 5.4 teachingStrategy
Suggested shape:

```yaml
TeachingStrategySelection:
  primaryStrategyId: string
  secondaryStrategyIds: string[]
  reasons: string[]
  graphReferences: string[]
```

### 5.5 lessonStructure
Suggested shape:

```yaml
LessonStructure:
  estimatedDurationMinutes: number
  maxSteps: number
  repetitionPlan: string[]
  reviewMoments: string[]
  cognitiveLoadProfile:
    languageComplexity: low | medium | high
    visualDensity: low | medium | high
    transitionCount: low | medium | high
    promptComplexity: low | medium | high
```

### 5.6 reinforcementPlan
Suggested shape:

```yaml
ReinforcementPlan:
  reinforcementType: social | visual | token | sensory | activity | praise
  timing: after_each_success | intermittent | completion_only | adaptive
  fadingPlan: string[]
  rationale: string[]
```

### 5.7 assessmentPlan
Suggested shape:

```yaml
AssessmentPlan:
  assessmentMethodIds: string[]
  assessmentMoments:
    - momentId: string
      purpose: string
      evidenceTypes: string[]
      recordableOutcomes: string[]
  rationale: string[]
```

### 5.8 adaptationRules
Suggested shape:

```yaml
AdaptationRule:
  ruleId: string
  triggerType: no_response | partial_success | frustration | quick_success | repeated_failure | caregiver_interruption
  response: simplify | repeat | pause | shorten | increase_support | fade_support | move_to_completion | stop_and_review
  rationale: string
```

### 5.9 caregiverRole
Suggested shape:

```yaml
CaregiverRole:
  expectedParticipation: none | low | medium | high
  responsibilities: string[]
  supportPrompts: string[]
```

### 5.10 completionCriteria
Suggested shape:

```yaml
CompletionCriteria:
  fullSuccess: string[]
  partialSuccess: string[]
  stopConditions: string[]
  masteryEvidenceThreshold: string[]
```

### 5.11 explanation
Suggested shape:

```yaml
LessonExplanation:
  summary: string
  objectiveReason: string[]
  strategyReason: string[]
  pacingReason: string[]
  reinforcementReason: string[]
  assessmentReason: string[]
  sourceReferences:
    developmentSnapshotFields: string[]
    growthPlanFields: string[]
    knowledgeGraphNodeIds: string[]
    caregiverContextFields: string[]
```

### 5.12 Forbidden Fields
`LessonBlueprint v1` must not include:

- rendering fields
- provider prompts
- character pose asset references
- provider payloads
- image model configuration
- render execution directives

## 6. Deterministic v1 Algorithms
This section defines deterministic v1 design rules, not runtime code.

### 6.1 Objective Selection

#### 6.1.1 Inputs
Use:

- `GrowthPlan.currentFocus`
- caregiver requested skill
- readiness assessment
- Knowledge Graph skill relationships

#### 6.1.2 Output
Return:

- selected objective
- reason
- confidence

#### 6.1.3 Candidate Rules
Objective candidates should come from:

- explicitly requested skill when valid
- `GrowthPlan.currentFocus`
- highest-priority `nextRecommendedSkills`
- review candidates when readiness for advancement is weak

#### 6.1.4 Selection Rules
- prefer requested skill when it is canonical, graph-valid, and not blocked
- otherwise prefer the highest-priority focus skill with adequate readiness
- otherwise prefer a prerequisite review objective

#### 6.1.5 Suggested Deterministic Formula
Initial objective score:

```text
objectiveScore =
  (0.35 * readinessScore) +
  (0.25 * growthPriorityScore) +
  (0.20 * caregiverGoalAlignmentScore) +
  (0.20 * prerequisiteStabilityScore)
```

#### 6.1.6 Confidence Mapping
Suggested confidence output:

- `high` confidence when score >= 0.80 and no unresolved blockers
- `medium` confidence when score >= 0.60 and < 0.80
- `low` confidence when score < 0.60 or objective is a fallback review goal

### 6.2 Teaching Strategy Selection

#### 6.2.1 Inputs
Use:

- skill type
- learner communication profile
- sensory profile
- engagement profile
- Knowledge Graph teaching strategies

#### 6.2.2 Output
Return:

- primary strategy
- secondary strategy
- reason

#### 6.2.3 Selection Rules
- pull strategy candidates from Knowledge Graph `taught_by` relationships
- prioritize strategies matching communication and sensory needs
- prefer lower-complexity strategies when frustration or overload signals are present

#### 6.2.4 Suggested Deterministic Formula
Initial strategy score:

```text
strategyScore =
  (0.30 * graphAlignmentScore) +
  (0.25 * communicationFitScore) +
  (0.20 * sensoryFitScore) +
  (0.15 * engagementFitScore) +
  (0.10 * caregiverContextFitScore)
```

### 6.3 Cognitive Load Control

#### 6.3.1 Inputs
Use:

- attention estimate
- communication profile
- recent frustration signals
- skill complexity

#### 6.3.2 Output
Return:

- max steps
- language complexity
- visual density
- transition count

#### 6.3.3 Suggested Deterministic Rules
- shorter attention estimate lowers max steps
- communication support needs lower language complexity
- recent frustration lowers transition count and prompt complexity
- higher skill complexity requires either more supports or reduced scene complexity

#### 6.3.4 Initial Mapping
- low capacity:
  - `maxSteps: 3-4`
  - `languageComplexity: low`
  - `visualDensity: low`
  - `transitionCount: low`
- medium capacity:
  - `maxSteps: 4-6`
  - `languageComplexity: low-medium`
  - `visualDensity: low-medium`
  - `transitionCount: low-medium`
- high capacity:
  - `maxSteps: 6-8`
  - `languageComplexity: medium`
  - `visualDensity: medium`
  - `transitionCount: medium`

### 6.4 Reinforcement Planning

#### 6.4.1 Inputs
Use:

- `DevelopmentSnapshot` reinforcement preferences
- `GrowthPlan` adaptive difficulty recommendation
- skill challenge level

#### 6.4.2 Output
Return:

- reinforcement type
- timing
- fading plan

#### 6.4.3 Selection Rules
- when difficulty recommendation is `simplify`, reinforce earlier and more predictably
- when difficulty recommendation is `maintain`, keep current reinforcement density
- when difficulty recommendation is `increase`, plan reinforcement fading carefully
- when learner challenge is high, prefer calming and predictable reinforcement

### 6.5 Assessment Planning

#### 6.5.1 Inputs
Use:

- target skill
- Knowledge Graph assessment methods
- completion criteria
- mastery confidence needs

#### 6.5.2 Output
Return:

- assessment moments
- evidence types
- recordable outcomes

#### 6.5.3 Selection Rules
- pull assessment method IDs from Knowledge Graph `assessed_by`
- ensure outcomes map cleanly to Development Brain evidence types
- include at least one moment for partial success and one for independent success when appropriate

### 6.6 Adaptation Rule Generation

#### 6.6.1 Required Triggers
Generate explicit rules for:

- no response
- partial success
- frustration
- quick success
- repeated failure
- caregiver interruption

#### 6.6.2 Suggested Responses
- `no_response`:
  - simplify, repeat, or increase support
- `partial_success`:
  - reinforce, repeat target portion, record partial evidence
- `frustration`:
  - pause, shorten, reduce load
- `quick_success`:
  - fade support, increase challenge slightly, or move toward completion
- `repeated_failure`:
  - stop and review, simplify, or revert to prerequisite support
- `caregiver_interruption`:
  - pause safely, shorten lesson, or move to completion routine

## 7. Public Methods
This section defines future service interfaces only.

### 7.1 generateLessonBlueprint(childId, targetSkillId, options)

#### Purpose
Generate a full `LessonBlueprint v1`.

#### Input
```yaml
childId: string
targetSkillId: string
options:
  caregiverContext: object | null
  requestedDurationMinutes: number | null
  environmentContext: object | null
  sessionConstraints: object | null
```

#### Output
```yaml
LessonBlueprint
```

#### Error Cases
- missing child ID
- unresolved target skill ID
- incompatible `DevelopmentSnapshot` graph version
- incompatible `GrowthPlan` graph version
- missing graph dependencies
- blocked prerequisite chain with no safe review fallback

#### Dependency Contracts
- must consume `DevelopmentSnapshot v1`
- must consume `GrowthPlan v1`
- must use Knowledge Graph service only

### 7.2 selectObjective(context)

#### Purpose
Select the exact objective for today’s lesson.

#### Input
```yaml
context: LessonBrainInput
```

#### Output
```yaml
LessonObjective
```

#### Error Cases
- no valid skill candidate
- unresolved canonical skill ID
- all candidates blocked

### 7.3 selectTeachingStrategy(context)

#### Purpose
Choose primary and supporting strategies.

#### Input
```yaml
context: LessonBrainInput
```

#### Output
```yaml
TeachingStrategySelection
```

#### Error Cases
- no valid teaching strategy found in graph
- incompatible strategy candidates for learner constraints

### 7.4 generateLessonStructure(context)

#### Purpose
Design duration, repetition, and cognitive load shape.

#### Input
```yaml
context: LessonBrainInput
```

#### Output
```yaml
LessonStructure
```

#### Error Cases
- impossible requested duration
- session constraints conflict with learner safety constraints

### 7.5 generateReinforcementPlan(context)

#### Purpose
Choose reinforcement logic for the lesson.

#### Input
```yaml
context: LessonBrainInput
```

#### Output
```yaml
ReinforcementPlan
```

#### Error Cases
- no valid reinforcement path from available learner context

### 7.6 generateAssessmentPlan(context)

#### Purpose
Define assessment moments and recordable evidence rules.

#### Input
```yaml
context: LessonBrainInput
```

#### Output
```yaml
AssessmentPlan
```

#### Error Cases
- no graph-valid assessment methods found
- completion criteria missing

### 7.7 generateAdaptationRules(context)

#### Purpose
Define deterministic live-session adaptation rules.

#### Input
```yaml
context: LessonBrainInput
```

#### Output
```yaml
AdaptationRule[]
```

#### Error Cases
- no valid adaptation rules can be produced under constraints

### 7.8 explainLessonDecision(lessonBlueprintId)

#### Purpose
Return a human-reviewable explanation for the lesson.

#### Input
```yaml
lessonBlueprintId: string
```

#### Output
```yaml
LessonExplanation
```

#### Error Cases
- blueprint not found
- explanation audit entry missing

## 8. Storage Strategy
This phase does not implement storage.

Future implementation should plan for storage of:

- generated lesson blueprints
- lesson explanation history
- strategy selection history
- caregiver overrides
- blueprint version history

### 8.1 Recommended Persistence Approach
Recommended v1 approach:

- file-backed or local storage for deterministic development testing
- future relational or document-backed persistence for production
- append-oriented blueprint history for auditability

### 8.2 Recommended Storage Entities
- `lesson_blueprints`
- `lesson_explanations`
- `strategy_selection_history`
- `caregiver_overrides`
- `lesson_blueprint_versions`

### 8.3 Audit Requirements
Stored blueprint records should retain:

- `graphVersion`
- upstream snapshot and growth plan lineage
- generated timestamp
- objective rationale
- strategy rationale
- constraint rationale

## 9. Validation Rules

### 9.1 Required Validation
Future implementation must validate:

- target skill exists in Knowledge Graph
- `DevelopmentSnapshot` graphVersion compatibility
- `GrowthPlan` graphVersion compatibility
- prerequisite status present
- teaching strategy exists in graph
- assessment methods exist in graph
- no provider-specific fields
- no rendering fields

### 9.2 Forbidden Terms
The following forbidden terms must not appear in `LessonBlueprint` fields:

- `openai`
- `leonardo`
- `runway`
- `sora`
- `kling`
- `prompt`
- `image_model`
- `render_provider`

### 9.3 Contract Hygiene Rules
`LessonBlueprint v1` must fail validation when:

- provider payload fields appear
- prompt-generation text is embedded as output structure
- rendering directives appear
- pose or asset file paths appear

## 10. Testing Strategy
Future implementation should include tests for:

- valid `LessonBlueprint` generation
- invalid skill rejection
- Knowledge Graph service dependency
- objective selection
- teaching strategy selection
- cognitive load constraints
- reinforcement plan generation
- assessment plan generation
- adaptation rule generation
- explainability output
- provider contamination rejection

### 10.1 Unit Tests
Unit tests should cover:

- objective selection scoring
- strategy ranking behavior
- cognitive load mapping
- reinforcement decision rules
- adaptation rule mapping

### 10.2 Integration Tests
Integration tests should cover:

- graph service usage rather than raw graph reads
- contract lineage between `DevelopmentSnapshot`, `GrowthPlan`, and `LessonBlueprint`
- prerequisite verification
- graph version compatibility rules

### 10.3 Fixture Tests
Use deterministic fixtures for:

- learner ready for target skill
- learner needing prerequisite review
- caregiver-requested objective that conflicts with readiness
- learner with low attention tolerance
- learner with strong quick success pattern

### 10.4 Validation Tests
Tests should verify:

- forbidden provider terms are rejected
- rendering fields are rejected
- non-canonical skill IDs fail
- missing assessment methods fail

## 11. Non-Goals
The Lesson Brain must not:

- render media
- select AI providers
- own Yimma character identity
- generate prompts
- store child profile as source of truth
- mutate Development Brain data
- mutate Growth Brain data
- mutate Knowledge Graph data
- manage runtime session state

It is an instructional-design layer only.

## 12. Implementation Guardrails
Future implementation must preserve these rules:

- lesson planning stays separate from rendering
- lesson planning stays separate from long-term developmental forecasting
- every blueprint remains explainable
- cognitive load remains explicit
- adaptation rules remain explicit and auditable
- scene intent stays provider-independent
- downstream systems must not silently redesign Lesson Brain outputs

## 13. Definition Of Done
This spec is complete when an engineer can implement Lesson Brain v1 without making additional architecture, dependency, output-contract, storage-strategy, or deterministic-algorithm decisions.
