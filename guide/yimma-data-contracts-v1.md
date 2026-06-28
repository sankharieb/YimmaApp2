# Yimma Architecture v1.0

## Phase 3.5: Data Contracts Foundation

## Status
Architecture only. No production code, app behavior, caregiver workflow, lesson-player behavior, proxy behavior, rendering behavior, or changes to existing brain architecture documents are defined in this phase.

## 1. Mission
Design the permanent data contracts that connect every subsystem in Yimma.

The purpose of this phase is to define the canonical communication specification for all platform components so that no subsystem depends on another subsystem's internal implementation.

Brains communicate through versioned contracts only.

## 2. Vision
Brains should never exchange implementation objects.

Brains should exchange stable, versioned, provider-independent contracts.

A contract is a stable agreement describing:

- required fields
- optional fields
- version
- ownership
- producer
- consumer
- validation rules
- compatibility guarantees

Every contract must be human-readable, explainable, and machine-validated.

## 3. Architectural Principles

### Principle 1
Brains never exchange implementation objects.

Brains exchange contracts.

### Principle 2
Contracts are immutable once released.

Future changes create new versions.

Existing released contracts must never be silently changed.

### Principle 3
Every contract has exactly one owner.

The owner defines:

- field meaning
- release version
- validation rules
- deprecation behavior

Consumers may rely on the contract but do not own it.

### Principle 4
Every contract must be explainable and human-readable.

### Principle 5
Every contract must remain provider-independent.

No provider-specific syntax, IDs, or request payload assumptions may appear in platform contracts unless the contract itself is a provider adapter output outside this architecture layer.

## 4. Contract Governance
For every contract document, the platform must define:

- owner
- consumers
- purpose
- lifecycle
- version
- required fields
- optional fields
- validation rules
- extension rules
- deprecation policy

Governance rules:

- only the owning subsystem may introduce new required fields
- consumers must ignore unknown optional fields when version rules allow it
- consumers may not reinterpret field meaning locally
- contract lifecycle changes must be documented and versioned

## 5. Contract Model
Every contract in Yimma must define:

- name
- purpose
- owner
- producers
- consumers
- version
- lifecycle
- required fields
- optional fields
- validation rules
- backward compatibility rules
- forward compatibility rules
- extension rules

Contracts define data shape and guarantees only.

They do not define runtime classes, framework models, or implementation-specific objects.

## 6. Platform Contract Flow

```text
Development Brain
        │
        ▼
DevelopmentSnapshot

        │
        ▼
Growth Brain

        │
        ▼
GrowthPlan

        │
        ▼
Lesson Brain

        │
        ▼
LessonBlueprint

        │
        ▼
Performance Blueprint Layer

        │
        ▼
PerformanceBlueprint

        │
        ▼
Character Brain

        │
        ▼
CharacterPerformance

        │
        ▼
Render Brain

        │
        ▼
RenderRequest

        │
        ▼
Provider Adapter

        │
        ▼
Experience Brain

        │
        ▼
SessionOutcome

        │
        ▼
Development Brain
```

```mermaid
flowchart TD
  A["Development Brain"] --> B["DevelopmentSnapshot v1"]
  B --> C["Growth Brain"]
  B --> D["Lesson Brain"]
  B --> E["Experience Brain"]
  C --> F["GrowthPlan v1"]
  F --> D
  D --> G["LessonBlueprint v1"]
  G --> H["Performance Blueprint Layer"]
  H --> I["PerformanceBlueprint v1"]
  I --> J["Character Brain"]
  J --> K["CharacterPerformance v1"]
  K --> L["Render Brain"]
  L --> M["RenderRequest v1"]
  M --> N["Provider Adapter"]
  N --> O["Experience Brain"]
  O --> P["SessionOutcome v1"]
  P --> A
```

## 7. Ownership Matrix

| Contract | Owner | Producer | Consumers |
|---|---|---|---|
| `DevelopmentSnapshot v1` | Development Brain | Development Brain | Growth Brain, Lesson Brain, Experience Brain |
| `GrowthPlan v1` | Growth Brain | Growth Brain | Lesson Brain |
| `LessonBlueprint v1` | Lesson Brain | Lesson Brain | Performance Blueprint Layer |
| `PerformanceBlueprint v1` | Performance Blueprint Layer | Performance Blueprint Layer | Character Brain |
| `CharacterPerformance v1` | Character Brain | Character Brain | Render Brain |
| `RenderRequest v1` | Render Brain | Render Brain | Provider Adapter |
| `SessionOutcome v1` | Experience Brain | Experience Brain | Development Brain |

## 8. Shared Contract Rules

### 7.1 Required Shared Metadata
Every platform contract should include:

```yaml
contractName: string
contractVersion: string
producedAt: string
producer: string
schemaStatus: active | deprecated | draft
```

### 7.2 Identity Rules
All contracts must use stable canonical IDs where applicable, especially for:

- `childId`
- `skillId`
- `lessonId`
- `sceneId`
- `graphVersion`

### 7.3 Timestamp Rules
All timestamps must be explicit and machine-parseable.

### 7.4 Unknown Field Rules

- unknown required fields must fail validation
- unknown optional fields may be ignored by older consumers unless the contract version forbids that behavior

## 9. DevelopmentSnapshot v1

### Purpose
Represents the learner's current developmental state.

### Owner
Development Brain

### Producer
Development Brain

### Consumers

- Growth Brain
- Lesson Brain
- Experience Brain

### Lifecycle
Produced after learner-state synthesis and consumed as the current-state contract until superseded by a newer snapshot.

### Required Fields

```yaml
contractName: DevelopmentSnapshot
contractVersion: "1.0.0"
producedAt: string
producer: development_brain
childId: string
snapshotId: string
developmentState:
  readinessSummary: object
  strengths: string[]
  currentChallenges: string[]
  confidenceSummary: object
communicationProfile: object
sensoryProfile: object
engagementProfile: object
skillProgressSummary:
  - skillId: string
    status: string
    masteryScore: number
    confidenceScore: number
```

### Optional Fields

- reinforcementProfile
- attentionEstimate
- recommendedLessonLength
- observationHighlights
- developmentalAgeEstimates
- supportSignals

### Validation Rules

- `childId` is required
- `contractVersion` is required
- all skill references must use canonical Knowledge Graph IDs
- confidence values must be bounded numeric values
- required summary sections must exist even if empty

### Compatibility Rules

- `1.x` consumers may ignore unknown optional fields
- existing required field meaning must not change within major version 1

### Deprecation Policy

- deprecated snapshot fields must remain documented through the supported major version
- removals require a new major version

### Extension Rules

- additive optional fields allowed in minor versions
- required field additions require a major version

## 10. GrowthPlan v1

### Purpose
Represents the learner's recommended developmental progression.

### Owner
Growth Brain

### Producer
Growth Brain

### Consumers

- Lesson Brain

### Lifecycle
Produced from current learner understanding and growth reasoning, then consumed as the active planning contract until replaced by a newer growth plan.

### Required Fields

```yaml
contractName: GrowthPlan
contractVersion: "1.0.0"
producedAt: string
producer: growth_brain
childId: string
planId: string
basedOnDevelopmentSnapshotId: string
currentFocus:
  - skillId: string
    reason: string
nextRecommendedSkills:
  - skillId: string
    readinessStatus: string
    confidence: number
reviewSchedule: object
developmentForecast: object
adaptiveDifficulty: object
confidenceSummary: object
```

### Optional Fields

- weeklyGoals
- monthlyGoals
- maintenanceSkills
- stretchGoals
- regressionWatchlist
- estimatedTimeline

### Validation Rules

- every `skillId` must resolve in the Knowledge Graph
- `childId` must match the snapshot lineage
- readiness and confidence fields must be explicit

### Compatibility Rules

- lesson systems may rely on required planning sections remaining stable through major version 1

### Deprecation Policy

- deprecated planning fields require documented migration guidance before removal
- breaking structural changes require a new major version

### Extension Rules

- new planning sections may be additive if optional

## 11. LessonBlueprint v1

### Purpose
Represents the educational design of one lesson.

### Owner
Lesson Brain

### Producer
Lesson Brain

### Consumers

- Performance Blueprint Layer

### Lifecycle
Produced per lesson-design decision and consumed as the canonical instructional contract for one lesson instance or approved reusable lesson plan.

### Required Fields

```yaml
contractName: LessonBlueprint
contractVersion: "1.0.0"
producedAt: string
producer: lesson_brain
childId: string
lessonId: string
targetSkillId: string
objective:
  skillId: string
  todaysGoal: string
instructionalStrategy:
  - strategyId: string
    role: string
reinforcementPlan: object
assessmentPlan: object
completionCriteria: object
lessonStructure: object
sceneRequirements:
  - sceneId: string
    purpose: string
    learningObjective: string
```

### Optional Fields

- adaptationRules
- caregiverParticipation
- reviewRecommendation
- explanation
- graphVersion

### Validation Rules

- no rendering information allowed
- no provider-specific prompt syntax allowed
- every skill and strategy ID must be canonical

### Compatibility Rules

- downstream systems must not infer rendering semantics from this contract

### Deprecation Policy

- instructional meaning of required fields may not drift inside major version 1
- breaking blueprint redesign requires a major version change

### Extension Rules

- new instructional sections may be added only as optional fields within major version 1

## 12. PerformanceBlueprint v1

### Purpose
Represents how the lesson should be performed.

### Owner
Performance Blueprint Layer

### Producer
Performance Blueprint Layer

### Consumers

- Character Brain

### Lifecycle
Produced from one lesson blueprint and consumed as the teaching-performance contract for character execution.

### Required Fields

```yaml
contractName: PerformanceBlueprint
contractVersion: "1.0.0"
producedAt: string
producer: performance_blueprint_layer
childId: string
lessonId: string
performanceId: string
sceneOrder:
  - sceneId: string
    order: number
scenePerformances:
  - sceneId: string
    educationalIntent: string
    yimmaBehaviorIds: string[]
    caregiverBehavior: string[]
    learnerExpectation: string[]
    transitionOut: string
    assessmentOpportunityIds: string[]
```

### Optional Fields

- fallbackPaths
- pacingHints
- regulationSupports

### Validation Rules

- no provider prompts
- no rendering details
- scene order must be explicit

### Compatibility Rules

- Character Brain should be able to interpret all required performance semantics without lesson redesign

### Deprecation Policy

- scene-performance semantics may only be removed in a new major version
- fallback or pacing extensions may be added as optional fields

### Extension Rules

- additive optional performance metadata allowed

## 13. CharacterPerformance v1

### Purpose
Represents Yimma's performance for rendering.

### Owner
Character Brain

### Producer
Character Brain

### Consumers

- Render Brain

### Lifecycle
Produced from teaching performance design and consumed as the provider-neutral character-performance contract for rendering systems.

### Required Fields

```yaml
contractName: CharacterPerformance
contractVersion: "1.0.0"
producedAt: string
producer: character_brain
lessonId: string
performanceId: string
characterId: string
scenePerformances:
  - sceneId: string
    poseId: string
    expressionId: string
    emotionId: string
    gestureIds: string[]
    gazeTarget: string | null
    speechIntent: string | null
    timing:
      startMs: number
      durationMs: number
    animationCues: string[]
```

### Optional Fields

- communicationMode
- reinforcementBehavior
- transitionPerformance

### Validation Rules

- no provider-specific syntax
- all pose/expression/action IDs must be canonical
- timing must be explicit

### Compatibility Rules

- Render Brain must not require hidden Character Brain state outside the contract

### Deprecation Policy

- pose, expression, and timing semantics remain stable inside major version 1
- any breaking change to character-performance meaning requires a new major version

### Extension Rules

- additive optional animation metadata allowed

## 14. RenderRequest v1

### Purpose
Represents a provider-neutral rendering request.

### Owner
Render Brain

### Producer
Render Brain

### Consumers

- Provider Adapter

### Lifecycle
Produced when rendering intent is finalized and consumed only by provider-translation layers or equivalent render executors.

### Required Fields

```yaml
contractName: RenderRequest
contractVersion: "1.0.0"
producedAt: string
producer: render_brain
requestId: string
lessonId: string
performanceId: string
mediaType: image | animation | video | narration | mixed
sceneRequests:
  - sceneId: string
    renderGoal: string
    characterPerformanceRef: string
    sceneTemplateId: string
    objectIds: string[]
    constraints: string[]
qualityRequirements: object
providerNeutralOutputRequirements: object
```

### Optional Fields

- preferredProviderClass
- qualityVerificationHints
- fallbackRenderingMode

### Validation Rules

- no provider-specific request payloads
- no provider-specific parameter names
- all references must be canonical or contract-local

### Compatibility Rules

- Provider Adapter must be able to translate without reading Render Brain internals

### Forward Compatibility Rules

- adapters may ignore unknown optional render hints if the major version is supported
- core render intent fields must remain stable for all `1.x` consumers

### Deprecation Policy

- provider-neutral semantics must never be replaced with provider-specific fields inside the same major version

### Extension Rules

- new output requirements may be additive if optional

## 15. SessionOutcome v1

### Purpose
Represents the learner's completed interaction.

### Owner
Experience Brain

### Producer
Experience Brain

### Consumers

- Development Brain

### Lifecycle
Produced after a learner session ends or reaches a recordable outcome boundary, then consumed by Development Brain as longitudinal evidence input.

### Required Fields

```yaml
contractName: SessionOutcome
contractVersion: "1.0.0"
producedAt: string
producer: experience_brain
childId: string
sessionId: string
lessonId: string | null
completionStatus: completed | partial | stopped | refused | unknown
lessonOutcomeSummary: object
assessmentEvidence:
  - skillId: string
    assessmentType: string
    result: string
engagement: object
timing:
  startedAt: string
  endedAt: string
  durationSeconds: number
reinforcementDelivered: string[]
```

### Optional Fields

- caregiverObservations
- interruptionEvents
- adaptationEvents
- sensoryEvents
- notes

### Validation Rules

- `childId` required
- outcome must be attributable to a real session
- evidence skill IDs must use canonical IDs

### Compatibility Rules

- Development Brain must be able to ingest the outcome without runtime-specific experience state

### Deprecation Policy

- outcome evidence semantics remain stable within major version 1
- new outcome categories require additive optional fields or a new major version if breaking

### Extension Rules

- additional optional evidence payloads allowed if backward compatible

## 16. Versioning Strategy

### 15.1 Semantic Versioning
All platform contracts use semantic versioning:

- major: breaking changes
- minor: backward-compatible additive changes
- patch: clarification or non-structural fixes

### 15.2 Evolution Rules

- required field changes require a major version
- optional field additions may use a minor version
- validation clarifications may use a patch version if they do not change shape guarantees

### 15.3 Immutability Rule
Released contract versions are immutable.

Never silently change:

- required fields
- field meaning
- ownership
- compatibility guarantees

### 15.4 Deprecation Policy

- old contract versions may be deprecated but remain documented
- deprecation must include migration guidance
- consumers should validate supported versions explicitly

### 15.5 Migration Strategy
Migration guidance should define:

- source version
- target version
- changed fields
- compatibility notes
- required consumer updates

### 15.6 Forward Compatibility

- consumers should validate major version support explicitly
- supported consumers may ignore unknown optional fields from newer minor versions
- producers must not rely on consumers understanding new optional fields unless negotiated outside the contract

## 17. Validation Rules

### 16.1 Producer Validation
The producer must satisfy its owned contract before publishing it.

### 16.2 Consumer Validation
The consumer must validate:

- contract name
- contract version
- required fields
- field types
- canonical ID shape where relevant

### 16.3 Field Handling Rules

- unknown required fields fail validation
- missing required fields fail validation
- unknown optional fields may be ignored by older consumers if version rules allow it

### 16.4 Provider Independence Rule
All platform contracts must remain provider-independent.

If provider-specific details are needed, they belong in adapter-local payloads, not core platform contracts.

## 18. Extension Strategy
The contracts must support future subsystem growth without redesigning the communication spine.

Extension rules:

- preserve ownership clarity
- use additive optional fields first
- introduce new contract versions instead of mutating old ones
- keep canonical IDs stable
- keep contracts human-reviewable

Example future contracts:

- `TherapyPlan`
- `CaregiverReport`
- `ClinicalAssessment`
- `SpeechSession`
- `EmotionSession`
- `AcademicLesson`

## 19. Implementation Guardrails

- brains must not exchange implementation objects
- no subsystem may depend on another subsystem's private classes or runtime internals
- contract ownership must remain singular
- core platform contracts must remain provider-independent
- contract evolution must be explicit and versioned
- all cross-brain communication should be auditable through contract instances

## 20. Open Decisions Deferred To Implementation
These are intentionally deferred:

- runtime serialization format
- storage location for contract instances
- transport mechanism between services
- validation library choice
- offline sync strategy
- contract registry implementation

These are implementation decisions, not architecture gaps.

## 21. Definition Of Done
This phase is complete when every future subsystem can communicate exclusively through these contracts without requiring knowledge of another subsystem's internal implementation.

This document is the canonical communication specification for Yimma Architecture v1.0.

## 22. Success Criteria

- every contract has one owner
- every contract has explicit consumers
- every contract is provider-independent
- every contract has versioning rules
- every contract has validation rules
- every contract has extension rules
- no production code is introduced
- the document integrates cleanly with the master architecture and existing brain specifications
