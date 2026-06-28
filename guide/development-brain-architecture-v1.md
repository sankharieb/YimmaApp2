# Yimma Architecture v1.0

## Phase 1: Development Brain Foundation

## Status
Architecture only. No product code, UI, rendering, proxy, lesson-player, or animation-pipeline changes are defined in this phase.

## 1. Mission
The Development Brain is Yimma's permanent learner-modeling platform.

It answers one question:

> Who is this child today, and how are they developing over time?

The Development Brain is the source of truth for the learner, not for lessons, media, rendering, or provider selection. It accumulates structured evidence about the child across time and converts that evidence into a bounded development understanding that other Yimma systems can consume safely.

Its job is to preserve developmental continuity across:

- caregiver observations
- therapist observations
- teacher observations
- Yimma lesson outcomes
- Yimma interaction analytics
- regressions, gaps, and re-emerging skills

## 2. Non-Goals
The Development Brain does not:

- generate lessons
- generate media
- own Yimma's appearance
- choose rendering providers
- create storyboards
- control playback
- replace therapist judgment
- overwrite observations with AI inference

It models the learner only.

## 3. Core Responsibilities

### 3.1 Development Profile
Maintain a structured profile describing the learner's current developmental context.

It owns:

- chronological age
- developmental age, including domain-specific variants where needed
- diagnoses and support needs
- communication profile
- sensory profile
- motor profile
- executive functioning profile
- social-emotional profile

### 3.2 Learning Profile
Maintain an evidence-backed view of how the child learns.

It owns:

- mastered skills
- emerging skills
- prerequisite gaps
- learning preferences
- preferred pacing
- reinforcement effectiveness
- attention characteristics
- prompt sensitivity
- transfer/generalization status

### 3.3 Progress History
Maintain longitudinal history rather than a single current-state snapshot.

It owns:

- first lesson date
- last lesson date
- lesson completion history
- domain progression history
- mastery progression
- regression events
- retention checks
- review intervals
- confidence change over time

### 3.4 Confidence Model
Every inferred developmental conclusion must carry confidence and supporting evidence.

The system must distinguish between:

- unknown
- learning
- emerging
- mastered
- generalized
- regression

### 3.5 Observation Intake
Store structured observations from:

- caregiver
- therapist
- teacher
- Yimma session analytics

Observations influence confidence and recommendations. They do not erase history.

### 3.6 Engagement Profile
Maintain a reusable profile of how the child best engages with Yimma.

It owns:

- preferred lesson duration
- best learning time
- preferred rewards
- visual preferences
- audio preferences
- transition tolerance
- frustration indicators
- recovery patterns
- variability by time of day or context

### 3.7 Relationship History
Track the learner's educational relationship with Yimma so Yimma can personalize support without manipulation.

It owns:

- total time with Yimma
- session consistency
- trust indicators
- preferred encouragement style
- preferred Yimma expressions
- tolerance for prompts or transitions

## 4. Architectural Boundaries

### 4.1 Upstream Inputs
The Development Brain may receive data from:

- caregiver profile setup
- caregiver observations
- therapist observations
- teacher observations
- lesson outcome records
- session analytics
- review and retention checks

### 4.2 Downstream Consumers
The Development Brain may produce data for:

- Growth Brain
- mission planning systems
- caregiver reporting
- adaptive pacing systems
- review scheduling systems
- safety or support personalization systems

### 4.3 Primary Output
The only required product-facing output of this phase is a structured `DevelopmentSnapshot`.

That snapshot is a read model for other systems. It is not the full historical database.

## 5. Information Flow

```mermaid
flowchart LR
  A["Caregiver Inputs"] --> E["Evidence Intake"]
  B["Therapist Inputs"] --> E
  C["Teacher Inputs"] --> E
  D["Yimma Session Analytics"] --> E
  F["Lesson Outcomes"] --> E
  E --> G["Observation Normalization"]
  G --> H["Evidence Store"]
  H --> I["Skill Progress Engine"]
  H --> J["Confidence Engine"]
  H --> K["Engagement Profile Engine"]
  H --> L["Longitudinal History Engine"]
  I --> M["Development Snapshot Builder"]
  J --> M
  K --> M
  L --> M
  M --> N["Growth Brain / Reports / Recommendation Systems"]
```

## 6. Data Model
This phase defines public data contracts and relationships only. Storage implementation is deferred.

### 6.1 ChildProfile
The root entity for one learner.

Suggested fields:

```yaml
ChildProfile:
  id: string
  displayName: string
  birthDate: string
  chronologicalAgeMonths: number
  diagnoses: Diagnosis[]
  communicationProfile: CommunicationProfile
  sensoryProfile: SensoryProfile
  motorProfile: MotorProfile
  executiveFunctionProfile: ExecutiveFunctionProfile
  socialEmotionalProfile: SocialEmotionalProfile
  engagementProfile: EngagementProfile
  reinforcementProfile: ReinforcementProfile
  createdAt: string
  updatedAt: string
```

### 6.2 SkillProgress
Represents the current best-known state of one skill for one child.

Suggested fields:

```yaml
SkillProgress:
  childId: string
  skillId: string
  domain: string
  status: unknown | learning | emerging | mastered | generalized | regression
  masteryScore: number
  confidenceScore: number
  developmentalAgeEstimateMonths: number | null
  promptDependenceLevel: none | minimal | moderate | high | unknown
  generalizationContexts: string[]
  prerequisiteSkillIds: string[]
  missingPrerequisiteSkillIds: string[]
  firstObservedAt: string | null
  lastObservedAt: string | null
  lastMeaningfulChangeAt: string | null
  evidenceSummary: string[]
  reviewIntervalDays: number | null
```

### 6.3 SkillEvidence
Immutable or append-only evidence connected to a skill.

Suggested fields:

```yaml
SkillEvidence:
  id: string
  childId: string
  skillId: string
  evidenceType: lesson_outcome | caregiver_observation | therapist_observation | teacher_observation | session_analytics | retention_check
  sourceId: string | null
  observedAt: string
  independenceLevel: independent | gestural_prompt | verbal_prompt | physical_prompt | modeled | unknown
  completionQuality: unsuccessful | partial | successful | generalized | unknown
  assistanceNotes: string | null
  contextTags: string[]
  confidenceWeight: number
  rawSummary: string
```

### 6.4 Observation
Structured observation entry from a human or Yimma.

Suggested fields:

```yaml
Observation:
  id: string
  childId: string
  observerType: caregiver | therapist | teacher | yimma
  observerId: string | null
  observedAt: string
  domain: string
  relatedSkillIds: string[]
  observationType: strength | challenge | regression | sensory | behavior | engagement | communication | motor | transfer
  severity: low | moderate | high | unknown
  confidence: number
  summary: string
  structuredTags: string[]
  recommendedFollowUp: string | null
```

### 6.5 EngagementProfile
Captures the child's engagement patterns.

Suggested fields:

```yaml
EngagementProfile:
  preferredLessonLengthMinutes: number | null
  bestLearningTimeWindows: TimeWindow[]
  preferredRewards: string[]
  effectiveEncouragementStyles: string[]
  visualPreferences: string[]
  audioPreferences: string[]
  transitionTolerance: low | medium | high | variable
  frustrationIndicators: string[]
  recoveryPatterns: string[]
  attentionCharacteristics: string[]
  lastUpdatedFromEvidenceAt: string | null
```

### 6.6 ReinforcementProfile
Separates reinforcement effectiveness from generic preferences.

Suggested fields:

```yaml
ReinforcementProfile:
  effectiveReinforcers:
    - reinforcerId: string
      category: social | visual | activity | sensory | token | praise
      effectivenessScore: number
      confidenceScore: number
  ineffectiveReinforcers: string[]
  overusedReinforcers: string[]
  noveltySensitivity: low | medium | high | unknown
```

### 6.7 SessionHistory
Longitudinal lesson and interaction record.

Suggested fields:

```yaml
SessionHistory:
  id: string
  childId: string
  sessionType: lesson | review | story | routine | drawing | regulation
  sessionDate: string
  durationSeconds: number
  relatedSkillIds: string[]
  completionStatus: completed | partial | stopped | refused | unknown
  promptLevelSummary: string | null
  reinforcementUsed: string[]
  frustrationObserved: boolean
  recoveryObserved: boolean
  notes: string | null
```

### 6.8 ConfidenceModel
A logical model, not necessarily a standalone table.

Suggested fields:

```yaml
ConfidenceModel:
  childId: string
  skillId: string
  confidenceScore: number
  masteryScore: number
  evidenceCount: number
  recentEvidenceCount: number
  conflictingEvidenceCount: number
  regressionRiskScore: number
  retentionRiskScore: number
  lastCalculatedAt: string
```

### 6.9 DevelopmentSnapshot
This is the public summary produced for other systems.

Suggested fields:

```yaml
DevelopmentSnapshot:
  childId: string
  generatedAt: string
  readiness:
    overall: low | medium | high | mixed
    byDomain:
      - domain: string
        readinessLevel: low | medium | high | mixed
        confidence: number
  nextRecommendedSkills: SnapshotSkillRecommendation[]
  currentChallenges: SnapshotFinding[]
  strengths: SnapshotFinding[]
  attentionEstimate:
    durationMinutes: number | null
    regulationReadiness: low | medium | high | variable
    notes: string[]
  recommendedLessonLength:
    minMinutes: number | null
    maxMinutes: number | null
  recommendedReinforcement: string[]
  confidenceSummary:
    highConfidenceSkills: string[]
    lowConfidenceSkills: string[]
    unknownSkills: string[]
  supportSignals:
    transitionSensitivity: low | medium | high | variable
    sensoryLoadTolerance: low | medium | high | variable
    promptNeedEstimate: low | medium | high | variable
```

## 7. Entity Relationships

```mermaid
classDiagram
  ChildProfile "1" --> "many" SkillProgress
  ChildProfile "1" --> "many" Observation
  ChildProfile "1" --> "many" SessionHistory
  ChildProfile "1" --> "1" EngagementProfile
  ChildProfile "1" --> "1" ReinforcementProfile
  SkillProgress "1" --> "many" SkillEvidence
  Observation "many" --> "many" SkillProgress
  SessionHistory "many" --> "many" SkillProgress
  SkillProgress --> ConfidenceModel
  ChildProfile --> DevelopmentSnapshot
```

Relationship rules:

- `ChildProfile` is the root owner.
- `SkillProgress` is derived from evidence and observations, not manually overwritten.
- `SkillEvidence` is append-oriented and auditable.
- `Observation` may affect one or many skills.
- `DevelopmentSnapshot` is rebuilt from underlying state and is not the canonical source of truth by itself.

## 8. Confidence Model

### 8.1 Purpose
The confidence model prevents Yimma from treating weak evidence as fact.

### 8.2 Concept
Each skill state should be computed from:

- amount of evidence
- recency of evidence
- independence level
- consistency across contexts
- agreement or disagreement across observers
- retention over time
- presence of regression indicators

### 8.3 Separate Scores
The architecture should keep at least two separate ideas:

- `masteryScore`: how likely the skill is learned
- `confidenceScore`: how certain the system is about that estimate

These must not be conflated.

### 8.4 Example

```yaml
skill:
  id: brush_hair
  masteryScore: 0.74
  confidenceScore: 0.91
  status: emerging
  evidence:
    - completed independently 8 times
    - prompted twice
    - therapist observation supports generalization at home
```

### 8.5 Status Resolution
Illustrative rules:

- `unknown`: insufficient evidence
- `learning`: repeated exposure but low independence
- `emerging`: success appears with reduced prompting
- `mastered`: repeated independent success in one stable context
- `generalized`: repeated success across contexts, people, or environments
- `regression`: meaningful decline after prior stronger performance

### 8.6 Regression Handling
Regression does not erase prior mastery history. The system should preserve:

- best-known prior state
- date regression started
- severity and confidence of regression
- affected contexts

## 9. Observation Model

### 9.1 Principle
Observations are structured evidence, not freeform overrides.

### 9.2 Observation Pipeline

1. intake
2. normalization
3. tagging
4. confidence weighting
5. influence on skill or engagement models
6. retention in history

### 9.3 Weighting
Different observation sources may carry different default weights, but all remain auditable.

Illustrative considerations:

- therapist observations may carry high specificity
- caregiver observations may carry high real-life transfer value
- teacher observations may reveal school-context generalization
- Yimma analytics may provide frequency and timing data but less interpretive nuance

Weights should be configurable, not hardcoded to one diagnosis model or educational philosophy.

## 10. Longitudinal Learning Model

### 10.1 Principle
The Development Brain must track change over time, not just latest score.

### 10.2 Required Longitudinal Signals

- first lesson date
- last lesson date
- skill first observed date
- last independent success date
- last prompted success date
- retention trend
- regression events
- review history
- time-to-mastery estimate
- context expansion history

### 10.3 Review Scheduling
The architecture must support review scheduling based on:

- mastery status
- retention confidence
- time since last success
- regression risk
- prerequisite importance

This allows downstream systems to ask:

- what should be reviewed now
- what should be practiced later
- what may be fading

## 11. Public Interfaces
These are architectural contracts only. No implementation is defined in this phase.

### 11.1 `getDevelopmentSnapshot(childId)`
Purpose:
Return the current learner summary for downstream systems.

Input:

```yaml
childId: string
```

Output:

```yaml
DevelopmentSnapshot
```

Contract:

- must not mutate learner state
- must be reproducible from stored evidence
- must include timestamps and confidence summary

### 11.2 `recordLessonOutcome(childId, lessonResult)`
Purpose:
Store a structured record of what happened in a Yimma lesson and connect it to skill evidence.

Input:

```yaml
childId: string
lessonResult:
  lessonId: string
  missionId: string | null
  completedAt: string
  relatedSkillIds: string[]
  completionStatus: completed | partial | stopped | refused
  promptLevelSummary: string | null
  durationSeconds: number
  reinforcementUsed: string[]
  notes: string | null
```

Output:

```yaml
recorded: true
affectedSkillIds: string[]
```

Contract:

- stores raw outcome
- creates or updates skill evidence
- does not directly set skill status by fiat

### 11.3 `recordCaregiverObservation(childId, observation)`
Purpose:
Capture real-life caregiver evidence.

### 11.4 `recordTherapistObservation(childId, observation)`
Purpose:
Capture professional structured observation.

### 11.5 `recordTeacherObservation(childId, observation)`
Purpose:
Capture school-context observation.

For all observation recorders, input should normalize to the same `Observation` structure and output should confirm:

```yaml
recorded: true
observationId: string
affectedSkillIds: string[]
```

### 11.6 `updateSkillConfidence(childId, skillId?)`
Purpose:
Recalculate one or more confidence models from current evidence.

Input:

```yaml
childId: string
skillId: string | null
```

Output:

```yaml
updatedSkillIds: string[]
calculatedAt: string
```

Contract:

- must be deterministic for the same evidence state
- must preserve prior evidence records

### 11.7 `estimateReadiness(childId, domain?)`
Purpose:
Estimate whether the learner is ready for next-step work in a domain.

Output:

```yaml
readiness:
  domain: string
  readinessLevel: low | medium | high | mixed
  confidence: number
  blockers: string[]
  supportingStrengths: string[]
```

### 11.8 `recommendReviewSchedule(childId)`
Purpose:
Recommend which skills need review and when.

Output:

```yaml
reviewRecommendations:
  - skillId: string
    urgency: low | medium | high
    reason: string
    suggestedReviewWithinDays: number
```

## 12. Output Contract: Development Snapshot
The snapshot is the main boundary object for other systems.

Required sections:

- `readiness`
- `nextRecommendedSkills`
- `currentChallenges`
- `strengths`
- `attentionEstimate`
- `recommendedLessonLength`
- `recommendedReinforcement`
- `confidenceSummary`

Optional but recommended sections:

- `supportSignals`
- `reviewRecommendations`
- `recentMeaningfulChanges`
- `observationHighlights`

## 13. Extensibility Rules
The model must support:

- autism
- ADHD
- Down syndrome
- speech delay
- intellectual disability
- neurotypical learners
- future educational domains

without redesigning the root contracts.

Design rules:

- diagnoses must be extensible tags, not hardcoded switch branches
- developmental domains must be configurable
- observations must support multiple observer types
- skill domains must not assume only self-care routines
- confidence logic must allow source weighting changes later

## 14. Implementation Guardrails For Future Phases
Future implementation must preserve these rules:

- append evidence before deriving summaries
- never destroy prior history when state changes
- keep read models separate from evidence records
- keep inference explainable
- keep observation provenance
- avoid diagnosis-specific branching in core schema
- keep raw evidence auditable for caregiver trust

## 15. Future Extension Points

### 15.1 Growth Brain Integration
The Development Brain should feed the Growth Brain through `DevelopmentSnapshot`, not through direct table coupling.

### 15.2 Adaptive Lesson Planning
Downstream systems may consume:

- readiness
- current challenges
- reinforcement recommendations
- pacing recommendations

### 15.3 Reporting
Caregiver and therapist reporting can build on:

- skill trends
- review history
- regression tracking
- observation summaries

### 15.4 Transition Planning
The same architecture can later support:

- transition-to-adulthood pathways
- school-home handoff summaries
- therapist continuity

## 16. Open Architectural Decisions Deferred To Implementation
These choices are intentionally deferred:

- exact database/storage engine
- sync architecture
- offline conflict resolution
- scoring formulas for confidence and mastery
- analytics pipeline implementation
- access control implementation

They are implementation decisions, not architecture gaps.

## 17. Definition Of Done For This Phase
This phase is complete when an engineer can implement the Development Brain from this document without needing to infer:

- what the Development Brain owns
- what it does not own
- what entities exist
- how entities relate
- what public interfaces exist
- what output the rest of Yimma consumes
- how confidence and observations should behave
- how longitudinal progress must be represented
