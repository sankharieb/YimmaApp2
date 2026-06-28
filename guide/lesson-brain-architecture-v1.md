# Yimma Architecture v1.0

## Phase 3: Lesson Brain Foundation

## Status
Architecture only. No production code, app behavior, caregiver workflow, lesson-player behavior, proxy behavior, rendering behavior, or changes to the Development Brain, Growth Brain, or Knowledge Graph specifications are defined in this phase.

## 1. Mission
The Lesson Brain is Yimma's educational intelligence.

It answers one question:

> How should this concept be taught today?

The Lesson Brain designs the optimal learning experience for one specific child at one specific developmental moment. It transforms developmental understanding, growth priorities, canonical knowledge, and current caregiver context into a provider-independent lesson plan.

## 2. Vision
The Lesson Brain does not render scenes, create media, or own Yimma's appearance.

It is responsible for instructional design.

Its role is to determine:

- what the exact lesson objective should be today
- what strategy should be used
- how much cognitive load is appropriate
- how long the lesson should be
- what reinforcement should be used
- how success should be assessed
- how the lesson should adapt if the child struggles or succeeds

The Character Brain, Render Brain, and experience systems receive instructions from the Lesson Brain. They do not redesign the lesson.

## 3. Non-Goals
The Lesson Brain does not:

- render media
- select AI providers
- own character appearance
- store developmental history
- predict long-term growth
- replace Development Brain learner modeling
- replace Growth Brain planning
- redefine canonical concepts already owned by the Knowledge Graph

It designs instructional experiences only.

## 4. Inputs
The Lesson Brain consumes structured inputs from four sources.

### 4.1 Development Brain
Required inputs may include:

- Development Snapshot
- learner profile
- strengths
- challenges
- sensory preferences
- communication profile
- engagement profile
- mastery confidence

### 4.2 Growth Brain
Required inputs may include:

- Growth Plan
- next recommended skills
- readiness assessment
- review schedule
- regression risks
- adaptive difficulty recommendation

### 4.3 Knowledge Graph
Required inputs may include:

- canonical skill definitions
- prerequisite graph
- teaching strategies
- reinforcement options
- scene templates
- assessment methods
- character actions

### 4.4 Caregiver Context
Required inputs may include:

- available time
- current environment
- caregiver goals
- session preferences
- today's constraints
- caregiver participation tolerance

## 5. Core Responsibilities

### 5.1 Learning Objective
Define the exact objective of today's lesson.

Example:

```yaml
objective:
  skill: brush_hair
  todays_goal: locate_and_pick_up_hairbrush
```

The Lesson Brain is responsible for narrowing a large developmental goal into a specific, teachable session target.

### 5.2 Instructional Strategy
Choose the best instructional approach for the learner's current state.

Example strategy families:

- visual modeling
- imitation
- prompting
- backward chaining
- forward chaining
- errorless learning
- naturalistic teaching
- play-based instruction

The Lesson Brain must explain why each chosen strategy fits the child, the skill, and the current context.

### 5.3 Lesson Structure
Design the structural shape of the lesson, including:

- lesson duration
- number of steps
- repetition schedule
- practice opportunities
- review moments
- assessment opportunities

### 5.4 Cognitive Load Management
Determine safe and appropriate load across:

- step count
- prompt complexity
- transition frequency
- visual density
- language complexity

The lesson must never exceed the learner's current capacity.

### 5.5 Reinforcement Strategy
Select reinforcement types, timing, and fading logic.

Possible examples:

- celebration
- verbal praise
- stars
- preferred animation
- sensory reward
- caregiver praise

The Lesson Brain owns reinforcement planning, not the visual implementation of reinforcement.

### 5.6 Adaptation
Define how the lesson should adapt based on live session events such as:

- learner attention
- learner success
- learner frustration
- caregiver interruption
- partial completion

The lesson is dynamic, not static.

### 5.7 Assessment Planning
For each lesson, define:

- what success looks like
- what partial success looks like
- when prompts should be introduced
- when prompts should be faded
- when mastery evidence should be recorded

## 6. Architectural Boundaries

### 6.1 Upstream Inputs
The Lesson Brain depends on:

- Development Brain for learner state
- Growth Brain for developmental direction
- Knowledge Graph for canonical educational concepts
- caregiver context for today's reality

### 6.2 Downstream Consumers
The Lesson Brain may produce instructional outputs for:

- Character Brain
- Render Brain
- Experience Brain
- caregiver review systems
- lesson execution systems

### 6.3 Boundary Rule
The Lesson Brain is the authority on lesson design, but not on learner identity, growth forecasting, character identity, or rendering.

## 7. Lesson Blueprint
The primary output of the Lesson Brain is a provider-independent `LessonBlueprint`.

The Lesson Brain never produces raw scenes, prompts, or provider payloads at this layer.

### 7.1 Example

```yaml
lessonBlueprint:
  lessonId: string
  objective: LessonObjective
  targetSkill: string
  estimatedDuration: number
  learningStrategy: TeachingStrategy[]
  reinforcementStrategy: ReinforcementPlan
  requiredScenes: ScenePlan[]
  assessmentMoments: AssessmentPlan
  caregiverParticipation: string
  completionCriteria: CompletionCriteria
  reviewRecommendation: string
```

### 7.2 Required Sections

- lesson identity
- objective
- target skill
- estimated duration
- learning strategy
- reinforcement strategy
- required scenes
- assessment moments
- caregiver participation
- completion criteria
- review recommendation

### 7.3 Design Rules

- blueprint must remain provider-independent
- blueprint must remain explainable
- blueprint must reference canonical graph IDs where applicable
- blueprint must be safe for downstream translation into character, render, and experience plans

## 8. Scene Plan
Each required scene should contain educational intent only.

The Lesson Brain defines why a scene exists, not how it is rendered.

### 8.1 Example

```yaml
scene:
  sceneId: string
  purpose: string
  learningObjective: string
  characterRole: string
  caregiverRole: string
  expectedLearnerAction: string
  successCriteria: string[]
  fallbackPlan: string[]
```

### 8.2 Scene Plan Rules

- no render instructions
- no provider syntax
- no media-generation details
- no prompt text for image or video generation
- only educational purpose and interaction intent

### 8.3 Scene Plan Responsibilities
For each scene, the Lesson Brain decides:

- what this scene is trying to teach
- what Yimma's instructional role is
- what the caregiver is expected to do
- what the learner is expected to attempt
- what counts as success
- what fallback should occur if the scene is too hard

## 9. Assessment Planning

### 9.1 Purpose
Assessment planning ensures lessons produce usable mastery evidence rather than only engagement.

### 9.2 Assessment Questions
Each lesson must define:

- what counts as full success
- what counts as partial success
- what counts as refusal or non-engagement
- what level of prompting was required
- whether evidence should count toward mastery, maintenance, or review

### 9.3 Assessment Plan Contract

```yaml
AssessmentPlan:
  lessonId: string
  targetSkillId: string
  assessmentMoments:
    - momentId: string
      sceneId: string
      assessmentType: independent | prompted | partial | refusal | maintenance_check | review_check
      successDefinition: string[]
      partialSuccessDefinition: string[]
      promptIntroductionRule: string
      promptFadingRule: string
      evidenceRecordingRule: string
```

### 9.4 Rules

- assessment must align with Knowledge Graph assessment methods
- evidence must be usable by Development Brain later
- lesson execution systems should not invent assessment criteria outside the Lesson Brain contract

## 10. Adaptation Model

### 10.1 Purpose
The adaptation model defines how a lesson responds to the learner in the moment.

### 10.2 Trigger Types
Adaptation may be triggered by:

- success faster than expected
- repeated failure
- reduced attention
- frustration signals
- caregiver interruption
- time pressure
- sensory overload indicators

### 10.3 AdaptationRule Contract

```yaml
AdaptationRule:
  id: string
  triggerType: success | repeated_failure | low_attention | frustration | interruption | timeout | sensory_overload
  condition: string
  response: simplify | repeat | pause | shorten | reduce_prompts | increase_support | move_to_completion | stop_and_review
  reason: string
```

### 10.4 Adaptation Principles

- adapt conservatively
- preserve learner dignity
- reduce overload before increasing difficulty
- prefer safe completion over forced continuation
- make adaptations explainable

## 11. Explainability Model

### 11.1 Purpose
Every lesson decision must be explainable.

The Lesson Brain must be able to answer:

- why this lesson
- why this strategy
- why this reinforcement
- why this pacing
- why these scenes

### 11.2 Source Attribution
Every explanation must reference one or more of:

- Development Brain
- Growth Brain
- Knowledge Graph
- caregiver context

### 11.3 LessonExplanation Contract

```yaml
LessonExplanation:
  lessonId: string
  objectiveReason: string[]
  strategyReason: string[]
  reinforcementReason: string[]
  pacingReason: string[]
  sceneReason:
    - sceneId: string
      reasons: string[]
  sourceReferences:
    developmentSnapshotFields: string[]
    growthPlanFields: string[]
    knowledgeGraphNodeIds: string[]
    caregiverContextFields: string[]
```

### 11.4 Explainability Rules

- no opaque recommendation without traceable rationale
- reasoning should be human-reviewable
- explanations should reference canonical IDs where appropriate

## 12. Core Data Model
This phase defines structural contracts only. No runtime implementation is defined here.

### 12.1 LessonBlueprint

```yaml
LessonBlueprint:
  lessonId: string
  childId: string
  generatedAt: string
  targetSkillId: string
  objective: LessonObjective
  teachingStrategies: TeachingStrategy[]
  lessonStructure: LessonStructure
  scenePlan: ScenePlan[]
  reinforcementPlan: ReinforcementPlan
  assessmentPlan: AssessmentPlan
  adaptationRules: AdaptationRule[]
  completionCriteria: CompletionCriteria
  explanation: LessonExplanation
  graphVersion: string
```

### 12.2 LessonObjective

```yaml
LessonObjective:
  skillId: string
  todaysGoal: string
  prerequisiteFocus: string[]
  learnerStateTarget: introduced | practicing | emerging | maintenance | review
  successFocus: string[]
```

### 12.3 TeachingStrategy

```yaml
TeachingStrategy:
  strategyId: string
  strategyType: visual_modeling | imitation | prompting | backward_chaining | forward_chaining | errorless_learning | naturalistic_teaching | play_based_instruction
  roleInLesson: primary | supporting | fallback
  reason: string
  knowledgeGraphReferences: string[]
```

### 12.4 LessonStructure

```yaml
LessonStructure:
  estimatedDurationMinutes: number
  expectedSceneCount: number
  repetitionSchedule: string[]
  practiceOpportunityCount: number
  reviewMoments: string[]
  assessmentMomentCount: number
  cognitiveLoadProfile:
    stepCount: low | medium | high
    promptComplexity: low | medium | high
    transitionFrequency: low | medium | high
    visualDensity: low | medium | high
    languageComplexity: low | medium | high
```

### 12.5 ScenePlan

```yaml
ScenePlan:
  sceneId: string
  purpose: string
  learningObjective: string
  characterRole: string
  caregiverRole: string
  expectedLearnerAction: string
  successCriteria: string[]
  fallbackPlan: string[]
```

### 12.6 ReinforcementPlan

```yaml
ReinforcementPlan:
  primaryReinforcers: string[]
  reinforcementFrequency: after_each_success | intermittent | completion_only | adaptive
  timingRules: string[]
  fadingStrategy: string[]
  caregiverParticipation: string[]
```

### 12.7 AssessmentPlan
Defined in Section 9.

### 12.8 AdaptationRule
Defined in Section 10.

### 12.9 CompletionCriteria

```yaml
CompletionCriteria:
  lessonCompletionDefinition: string[]
  partialCompletionDefinition: string[]
  stopConditions: string[]
  masteryEvidenceThreshold: string[]
```

### 12.10 LessonExplanation
Defined in Section 11.

## 13. Entity Relationships

```mermaid
classDiagram
  DevelopmentSnapshot --> LessonBlueprint
  GrowthPlan --> LessonBlueprint
  KnowledgeGraph --> LessonBlueprint
  LessonBlueprint "1" --> "1" LessonObjective
  LessonBlueprint "1" --> "many" TeachingStrategy
  LessonBlueprint "1" --> "1" LessonStructure
  LessonBlueprint "1" --> "many" ScenePlan
  LessonBlueprint "1" --> "1" ReinforcementPlan
  LessonBlueprint "1" --> "1" AssessmentPlan
  LessonBlueprint "1" --> "many" AdaptationRule
  LessonBlueprint "1" --> "1" CompletionCriteria
  LessonBlueprint "1" --> "1" LessonExplanation
```

Relationship rules:

- the Lesson Blueprint is the root output
- scene plans, reinforcement, assessment, and adaptation are subordinate to the blueprint
- explanation is a first-class required artifact, not an afterthought

## 14. Information Flow

```mermaid
flowchart LR
  A["Development Brain"] --> D["Lesson Brain"]
  B["Growth Brain"] --> D
  C["Knowledge Graph"] --> D
  E["Caregiver Context"] --> D
  D --> F["Lesson Blueprint"]
  F --> G["Character Brain"]
  F --> H["Render Brain"]
  F --> I["Experience Brain"]
```

### 14.1 Directionality Rule
The Character Brain receives instructions.

It does not redesign the lesson.

The Render Brain executes media decisions.

It does not redesign the instructional objective.

The Experience Brain sequences and delivers the lesson.

It does not redefine the educational strategy on its own.

## 15. Public Interfaces
Interfaces only. No implementation is defined in this phase.

### 15.1 `generateLessonBlueprint(childId, targetSkill)`
Purpose:
Create a provider-independent blueprint for a lesson tailored to the learner and target skill.

Input:

```yaml
childId: string
targetSkill: string
```

Output:

```yaml
LessonBlueprint
```

### 15.2 `selectTeachingStrategy(childId, targetSkill)`
Purpose:
Choose the most appropriate instructional strategies.

Output:

```yaml
TeachingStrategy[]
```

### 15.3 `designLessonStructure(childId)`
Purpose:
Determine lesson duration, repetition, practice, and cognitive load shape.

Output:

```yaml
LessonStructure
```

### 15.4 `selectReinforcementPlan(childId)`
Purpose:
Choose reinforcement timing and type.

Output:

```yaml
ReinforcementPlan
```

### 15.5 `estimateLessonDuration(childId)`
Purpose:
Estimate appropriate duration for today's lesson.

Output:

```yaml
estimatedDurationMinutes: number
confidence: number
reasons: string[]
```

### 15.6 `generateScenePlan(lessonBlueprint)`
Purpose:
Translate the lesson objective and strategy into educational scene intent.

Output:

```yaml
ScenePlan[]
```

### 15.7 `generateAssessmentPlan(lessonBlueprint)`
Purpose:
Define assessment moments and evidence rules.

Output:

```yaml
AssessmentPlan
```

### 15.8 `explainLessonDecision(lessonId)`
Purpose:
Return a human-reviewable explanation of why the lesson was designed as it was.

Output:

```yaml
LessonExplanation
```

## 16. Design Principles
The Lesson Brain must be:

- explainable
- provider-independent
- diagnosis-agnostic
- adaptive
- evidence-based
- child-centered
- extensible

## 17. Extension Strategy
The architecture must support:

- autism
- ADHD
- Down syndrome
- speech delay
- intellectual disability
- neurotypical learners
- future educational domains

without redesigning the core lesson contracts.

Extension rules:

- add strategy families without changing blueprint identity rules
- allow domain-specific lesson structures without breaking generic contracts
- keep Knowledge Graph references canonical
- preserve explainability across all future lesson types

## 18. Implementation Guardrails
Future implementation must preserve these rules:

- lesson planning remains separate from rendering
- lesson planning remains separate from long-term developmental forecasting
- every blueprint must be explainable
- cognitive load must be explicitly modeled
- adaptation rules must be explicit, not hidden heuristics
- scene plans must remain educational-intent artifacts, not render prompts
- downstream systems must not silently redesign Lesson Brain outputs

## 19. Future Extension Points

### 19.1 Multi-Session Instruction
Future versions may support lesson sequences or lesson series while keeping the single-lesson blueprint contract intact.

### 19.2 Caregiver Review Layer
Future versions may allow caregiver-adjusted lesson preferences while preserving the Lesson Brain as the instructional authority.

### 19.3 Specialized Teaching Packs
Future versions may add packs for:

- self-care
- communication
- regulation
- social skills
- academic readiness

### 19.4 Live Adaptation Engines
Future versions may let Experience Brain and session analytics trigger Lesson Brain-approved adaptation rules in real time.

## 20. Open Architectural Decisions Deferred To Implementation
These decisions are intentionally deferred:

- exact scoring formulas for strategy selection
- exact runtime session adaptation mechanism
- persistence model for blueprints
- offline caching and sync strategy
- lesson approval workflow implementation

These are implementation choices, not architecture omissions.

## 21. Definition Of Done For This Phase
This phase is complete when an engineer can implement the Lesson Brain entirely from this document without needing to infer:

- what the Lesson Brain owns
- what it does not own
- how inputs shape the lesson
- what a blueprint contains
- what a scene plan contains
- how assessment and adaptation should be modeled
- how explainability must work
- what downstream systems are and are not allowed to change
