# Yimma Engineering Spec v1

## Development Brain Engineering Specification

## Status
Engineering design only. No production code, app behavior, caregiver flow, lesson-player behavior, proxy behavior, rendering behavior, Knowledge Graph service behavior, existing architecture specifications, or existing engineering specifications are modified in this phase.

## 1. Purpose
This document defines how the Yimma Development Brain should be engineered when implementation begins.

The Development Brain is the system of record for learner state.

It answers:

> Who is this learner today?

It produces:

- `DevelopmentSnapshot v1`
- skill progress summaries
- learner profile summaries
- evidence-backed confidence summaries
- auditable development history

The Development Brain is the canonical learner-understanding subsystem for Yimma. It does not define curriculum, render media, recommend next skills, or diagnose the learner.

## 2. Dependencies

### 2.1 Required Upstream Dependencies
The Development Brain depends on:

- `Yimma Data Contracts v1`
- Knowledge Graph canonical IDs
- `SessionOutcome v1`
- caregiver observations
- therapist observations
- teacher observations
- lesson and session analytics

### 2.2 Graph Dependency Rule
The Development Brain must not own curriculum definitions.

It references Knowledge Graph IDs only for:

- canonical `skillId`
- domain alignment
- prerequisite context
- durable cross-brain identity

The Development Brain must never mutate the Knowledge Graph and must not treat graph files as learner-state storage.

### 2.3 Contract Dependency Rule
The Growth Brain already depends on `DevelopmentSnapshot v1`.

The Development Brain must therefore define a stable, versioned `DevelopmentSnapshot v1` contract that downstream brains can consume without access to internal Development Brain storage.

## 3. Core Responsibilities

### 3.1 Learner Profile Storage
Maintain the stable top-level learner profile used for development understanding.

This includes:

- child identity metadata required for educational continuity
- caregiver-authored profile notes
- profile update history
- profile provenance

### 3.2 Developmental Profile Storage
Maintain a structured developmental profile describing the learner’s broader context.

This includes:

- developmental strengths
- developmental challenges
- support needs
- domain-specific developmental context

### 3.3 Sensory Profile Storage
Maintain structured sensory preferences, sensitivities, and constraints.

### 3.4 Communication Profile Storage
Maintain structured communication preferences, support needs, and expressive/receptive characteristics.

### 3.5 Skill Progress Tracking
Track current best-known state for each canonical skill ID.

This includes:

- status
- mastery score
- confidence score
- prompt dependence
- last observation
- longitudinal change

### 3.6 Confidence Scoring
Compute deterministic v1 confidence and mastery values from evidence rather than opaque model judgment.

### 3.7 Observation Ingestion
Ingest and normalize observations from:

- caregiver
- therapist
- teacher
- Yimma systems

### 3.8 Evidence Weighting
Apply deterministic evidence weighting across:

- source type
- recency
- repetition
- independence level
- consistency
- regression evidence

### 3.9 Longitudinal History
Preserve historical development evidence instead of overwriting prior state.

### 3.10 DevelopmentSnapshot Generation
Build a stable `DevelopmentSnapshot v1` read model from underlying profile, evidence, and progress state.

### 3.11 Explainability and Audit Trail
Every meaningful change to learner-understanding outputs must remain attributable to source evidence and profile changes.

## 4. Data Inputs

### 4.1 Top-Level Input Envelope
Future implementations should support an input envelope shaped like:

```yaml
DevelopmentBrainInput:
  childId: string
  caregiverProfileNotes: CaregiverProfileNote[]
  therapistObservations: ObservationInput[]
  teacherObservations: ObservationInput[]
  sessionOutcome: SessionOutcome | null
  assessmentEvidence: AssessmentEvidenceInput[]
  manualSkillUpdates: ManualSkillUpdateInput[]
  engagementObservations: EngagementObservationInput[]
  sensoryObservations: SensoryObservationInput[]
  recordedAt: string
```

### 4.2 childId
Required.

Purpose:

- binds all learner-state records to one child
- scopes profile, evidence, progress, and snapshot generation

### 4.3 Caregiver Profile Notes
Expected shape:

```yaml
CaregiverProfileNote:
  noteId: string | null
  recordedAt: string
  summary: string
  tags: string[]
  confidence: number | null
```

Purpose:

- capture caregiver-supplied contextual profile information
- preserve origin of non-clinical learner notes

### 4.4 Therapist Observations
Expected shape:

```yaml
ObservationInput:
  source: therapist
  observedAt: string
  relatedSkillIds: string[]
  summary: string
  confidence: number | null
  structuredSignals: object
```

### 4.5 Teacher Observations
Expected shape:

```yaml
ObservationInput:
  source: teacher
  observedAt: string
  relatedSkillIds: string[]
  summary: string
  confidence: number | null
  structuredSignals: object
```

### 4.6 SessionOutcome v1
Required when lesson or session activity occurred.

Purpose:

- bring structured lesson/session evidence into the Development Brain
- connect session outcomes to skill evidence and engagement evidence

### 4.7 Assessment Evidence
Expected shape:

```yaml
AssessmentEvidenceInput:
  observedAt: string
  skillId: string
  resultType: independent_success | prompted_success | partial_success | refusal | no_response
  confidence: number | null
  notes: string[]
```

### 4.8 Manual Skill Updates
Expected shape:

```yaml
ManualSkillUpdateInput:
  recordedAt: string
  skillId: string
  reason: string
  requestedStatus: unknown | introduced | learning | emerging | functional | mastered | generalized | maintenance | regression | null
  notes: string[]
```

Rule:
Manual updates must be auditable and must not erase historical evidence.

### 4.9 Engagement Observations
Expected shape:

```yaml
EngagementObservationInput:
  observedAt: string
  engagementLevel: positive | neutral | negative | mixed | unknown
  durationToleranceMinutes: number | null
  transitionTolerance: low | medium | high | variable | unknown
  notes: string[]
```

### 4.10 Sensory Observations
Expected shape:

```yaml
SensoryObservationInput:
  observedAt: string
  sensoryLoadTolerance: low | medium | high | variable | unknown
  triggers: string[]
  supports: string[]
  notes: string[]
```

## 5. Output Contract

### 5.1 DevelopmentSnapshot v1
Future implementations should produce a `DevelopmentSnapshot v1` shaped like:

```yaml
DevelopmentSnapshot:
  snapshotId: string
  childId: string
  generatedAt: string
  graphVersion: string
  learnerProfileSummary: LearnerProfileSummary
  communicationProfile: CommunicationProfileSummary
  sensoryProfile: SensoryProfileSummary
  engagementProfile: EngagementProfileSummary
  skillProgressSummary: SkillProgressSummary[]
  strengths: SnapshotFinding[]
  currentChallenges: SnapshotFinding[]
  readinessSignals: ReadinessSignal[]
  confidenceSummary: SnapshotConfidenceSummary
  observationSummary: SnapshotObservationSummary
  recommendedConstraints: string[]
  explanation: DevelopmentExplanation
```

### 5.2 learnerProfileSummary
Suggested shape:

```yaml
LearnerProfileSummary:
  displayName: string | null
  chronologicalAgeMonths: number | null
  supportNeedsSummary: string[]
  profileNotesSummary: string[]
```

### 5.3 communicationProfile
Suggested shape:

```yaml
CommunicationProfileSummary:
  expressiveStyle: string[]
  receptiveSupportNeeds: string[]
  preferredPromptStyles: string[]
  notes: string[]
```

### 5.4 sensoryProfile
Suggested shape:

```yaml
SensoryProfileSummary:
  sensoryLoadTolerance: low | medium | high | variable | unknown
  commonTriggers: string[]
  effectiveSupports: string[]
  notes: string[]
```

### 5.5 engagementProfile
Suggested shape:

```yaml
EngagementProfileSummary:
  preferredLessonLengthMinutes: number | null
  transitionTolerance: low | medium | high | variable | unknown
  effectiveEncouragementStyles: string[]
  frustrationIndicators: string[]
  recoveryPatterns: string[]
```

### 5.6 skillProgressSummary
Suggested shape:

```yaml
SkillProgressSummary:
  skillId: string
  canonicalSkillId: string
  status: unknown | introduced | learning | emerging | functional | mastered | generalized | maintenance | regression
  mastery: number
  confidence: number
  promptDependenceLevel: none | minimal | moderate | high | unknown
  lastObservedAt: string | null
  evidenceSummary: string[]
```

### 5.7 strengths
Represents notable learner strengths.

Suggested shape:

```yaml
SnapshotFinding:
  category: skill | engagement | communication | sensory | behavior | context
  summary: string
  relatedSkillIds: string[]
  confidence: number | null
```

### 5.8 currentChallenges
Represents notable current barriers or challenges.

Suggested shape:

```yaml
SnapshotFinding:
  category: skill | engagement | communication | sensory | behavior | context
  summary: string
  relatedSkillIds: string[]
  confidence: number | null
```

### 5.9 readinessSignals
Represents high-level indicators the Growth Brain and Lesson Brain can consume.

Suggested shape:

```yaml
ReadinessSignal:
  signalType: engagement | regulation | prompting | retention | generalization | sensory
  level: positive | neutral | negative | mixed | unknown
  reason: string
```

### 5.10 confidenceSummary
Suggested shape:

```yaml
SnapshotConfidenceSummary:
  overallConfidence: number
  highConfidenceSkills: string[]
  lowConfidenceSkills: string[]
  unknownSkills: string[]
  conflictingEvidenceSkills: string[]
```

### 5.11 observationSummary
Suggested shape:

```yaml
SnapshotObservationSummary:
  recentObservationCount: number
  sourcesPresent: string[]
  recentHighlights: string[]
  unresolvedConflicts: string[]
```

### 5.12 recommendedConstraints
Represents learner-safe support constraints.

Examples:

- `keep_lessons_short`
- `prefer_visual_modeling`
- `avoid_high_sensory_transitions`
- `use_step_by_step_guidance`

### 5.13 explanation
Suggested shape:

```yaml
DevelopmentExplanation:
  summary: string
  strongestSignals: string[]
  uncertaintyNotes: string[]
  evidenceNotes: string[]
```

## 6. Storage Strategy
This phase does not implement storage.

Future implementation must support storage for:

- `ChildProfile`
- `DevelopmentProfile`
- `SkillProgress`
- `SkillEvidence`
- `Observation`
- `EngagementProfile`
- `SensoryProfile`
- `CommunicationProfile`
- `SnapshotHistory`
- `AuditEvent`

### 6.1 Recommended v1 Storage Approach
Recommended v1 approach:

- file-backed storage for local development and early deterministic testing
- future SQLite or Supabase-ready schema for durable persistence
- append-oriented event log for observations and evidence
- derived snapshot cache for efficient downstream reads

### 6.2 Event-Sourced Observation Log
Recommended rule:

- observations and evidence are append-only in v1
- historical observations are never overwritten
- derived progress state is recalculated from source evidence plus current profiles

### 6.3 Derived Snapshot Cache
Recommended rule:

- `DevelopmentSnapshot` is a derived read model
- snapshots may be stored for history and auditability
- snapshot history does not replace raw evidence history

### 6.4 Recommended Storage Entities

#### ChildProfile
Stores root learner identity and caregiver-managed stable profile fields.

#### DevelopmentProfile
Stores broader developmental summaries and support context.

#### SkillProgress
Stores current best-known derived state per child and skill.

#### SkillEvidence
Stores append-only evidence entries tied to skill IDs.

#### Observation
Stores structured caregiver, therapist, teacher, and system observations.

#### EngagementProfile
Stores derived engagement patterns.

#### SensoryProfile
Stores derived sensory patterns and supports.

#### CommunicationProfile
Stores derived communication characteristics and support preferences.

#### SnapshotHistory
Stores previously generated `DevelopmentSnapshot` outputs.

#### AuditEvent
Stores auditable change records for profile, observation, evidence, and snapshot events.

## 7. Evidence Model

### 7.1 Canonical Evidence Types
The Development Brain must support these v1 evidence types:

- `independent_success`
- `prompted_success`
- `partial_success`
- `refusal`
- `no_response`
- `caregiver_observation`
- `therapist_observation`
- `teacher_observation`
- `regression_signal`
- `engagement_signal`

### 7.2 Common Evidence Shape
Future implementations should normalize evidence to:

```yaml
EvidenceRecord:
  evidenceId: string
  childId: string
  skillId: string | null
  evidenceType: string
  source: caregiver | therapist | teacher | system
  recordedAt: string
  confidenceImpact: number
  weight: number
  expiryDays: number | null
  auditNotes: string[]
```

### 7.3 independent_success
- source:
  - caregiver
  - therapist
  - teacher
  - system
- confidence impact:
  - strongly positive
- weight:
  - high
- expiry or decay behavior:
  - slow decay
- auditability:
  - must preserve context and independence level

### 7.4 prompted_success
- source:
  - caregiver
  - therapist
  - teacher
  - system
- confidence impact:
  - positive but weaker than independent success
- weight:
  - medium
- expiry or decay behavior:
  - moderate decay
- auditability:
  - must preserve prompt level when known

### 7.5 partial_success
- source:
  - caregiver
  - therapist
  - teacher
  - system
- confidence impact:
  - modest positive
- weight:
  - low to medium
- expiry or decay behavior:
  - moderate decay
- auditability:
  - must preserve which portion of the skill was completed

### 7.6 refusal
- source:
  - caregiver
  - therapist
  - teacher
  - system
- confidence impact:
  - negative for readiness stability
- weight:
  - medium
- expiry or decay behavior:
  - moderate decay with recency importance
- auditability:
  - must distinguish refusal from skill inability

### 7.7 no_response
- source:
  - caregiver
  - therapist
  - teacher
  - system
- confidence impact:
  - weak negative or uncertainty-increasing
- weight:
  - low
- expiry or decay behavior:
  - fast decay
- auditability:
  - must preserve context because no response may reflect attention or regulation rather than lack of skill

### 7.8 caregiver_observation
- source:
  - caregiver
- confidence impact:
  - contextual and high transfer value
- weight:
  - medium
- expiry or decay behavior:
  - slow to moderate decay depending on specificity
- auditability:
  - must preserve source attribution and plain-language note

### 7.9 therapist_observation
- source:
  - therapist
- confidence impact:
  - high specificity when skill-targeted
- weight:
  - medium to high
- expiry or decay behavior:
  - slow decay when recent
- auditability:
  - must preserve source attribution and observation context

### 7.10 teacher_observation
- source:
  - teacher
- confidence impact:
  - important for school-context generalization
- weight:
  - medium
- expiry or decay behavior:
  - slow to moderate decay
- auditability:
  - must preserve source attribution and school-context note

### 7.11 regression_signal
- source:
  - caregiver
  - therapist
  - teacher
  - system
- confidence impact:
  - negative for stability and maintenance
- weight:
  - high when repeated or cross-source
- expiry or decay behavior:
  - moderate decay but retained historically
- auditability:
  - must preserve prior stronger state and regression onset context

### 7.12 engagement_signal
- source:
  - caregiver
  - therapist
  - teacher
  - system
- confidence impact:
  - indirect; influences readiness and confidence interpretation
- weight:
  - medium
- expiry or decay behavior:
  - fast to moderate decay depending on recurrence
- auditability:
  - must preserve whether signal reflects positive engagement, dysregulation, or transition difficulty

## 8. Confidence Algorithm

### 8.1 Principle
The Development Brain must use deterministic v1 confidence scoring.

It must not use opaque AI judgment for confidence or mastery in v1.

### 8.2 Inputs
Confidence and mastery calculations should use:

- evidence type
- recency
- frequency
- source reliability
- consistency
- cross-context generalization
- regression signals

### 8.3 Separate Outputs
The algorithm must produce:

- `confidence: 0.0 - 1.0`
- `mastery: 0.0 - 1.0`
- `status`

Where status is one of:

- `unknown`
- `introduced`
- `learning`
- `emerging`
- `functional`
- `mastered`
- `generalized`
- `maintenance`
- `regression`

### 8.4 Normalized Factors
Recommended normalized sub-scores:

- evidenceStrengthScore: `0.0 - 1.0`
- recencyScore: `0.0 - 1.0`
- frequencyScore: `0.0 - 1.0`
- sourceReliabilityScore: `0.0 - 1.0`
- consistencyScore: `0.0 - 1.0`
- generalizationScore: `0.0 - 1.0`
- regressionPenalty: `0.0 - 1.0`

### 8.5 Recommended Deterministic Mastery Formula
Initial v1 formula:

```text
masteryScore =
  (0.30 * evidenceStrengthScore) +
  (0.20 * frequencyScore) +
  (0.20 * consistencyScore) +
  (0.15 * recencyScore) +
  (0.15 * generalizationScore) -
  (0.20 * regressionPenalty)
```

Clamp:

```text
0.0 - 1.0
```

### 8.6 Recommended Deterministic Confidence Formula
Initial v1 formula:

```text
confidenceScore =
  (0.25 * recencyScore) +
  (0.20 * frequencyScore) +
  (0.20 * sourceReliabilityScore) +
  (0.20 * consistencyScore) +
  (0.15 * crossSourceAgreementScore) -
  (0.10 * conflictingEvidencePenalty)
```

Clamp:

```text
0.0 - 1.0
```

### 8.7 Suggested Status Mapping
- `unknown`
  - insufficient evidence or confidence < 0.25
- `introduced`
  - exposure exists but mastery < 0.25
- `learning`
  - mastery >= 0.25 and < 0.45
- `emerging`
  - mastery >= 0.45 and < 0.65 with some reduced prompting
- `functional`
  - mastery >= 0.65 and stable in a core context
- `mastered`
  - mastery >= 0.80 with repeated independent success
- `generalized`
  - mastered plus cross-context evidence
- `maintenance`
  - previously generalized or mastered, now primarily in review mode
- `regression`
  - meaningful decline after prior stronger evidence

### 8.8 Regression Override Rule
If repeated regression signals are present after prior functional or stronger performance, status may move to `regression` even when historical mastery remains high.

Historical best-known performance must remain auditable.

## 9. Observation Ingestion

### 9.1 Required Behavior
Observation ingestion must:

- validate observation shape
- normalize skill IDs through Knowledge Graph canonical IDs
- append observation to history
- never overwrite history
- update derived `SkillProgress`
- update `SnapshotHistory` only through snapshot generation

### 9.2 Ingestion Pipeline
Recommended deterministic pipeline:

1. validate input shape
2. validate required fields
3. normalize canonical skill IDs
4. store observation append-only
5. create derived evidence records when applicable
6. update derived skill progress
7. defer snapshot generation to explicit snapshot methods

### 9.3 Canonical Skill Normalization
If an observation references:

- canonical skill ID
- alias
- deprecated alias

then the system must resolve the stable canonical ID before evidence is stored as active skill-linked evidence.

If skill ID resolution fails:

- reject the observation for skill-linked storage
- preserve an audit error event if needed

## 10. DevelopmentSnapshot Generation

### 10.1 getDevelopmentSnapshot(childId)
Future implementation of `getDevelopmentSnapshot(childId)` should:

1. load learner profile
2. load skill progress
3. load recent observations
4. summarize communication, sensory, and engagement profiles
5. compute confidence summary
6. produce `DevelopmentSnapshot v1`
7. store snapshot history
8. return explainable output

### 10.2 Snapshot Generation Rules
- must be reproducible from stored underlying state
- must include graph version
- must include timestamp
- must not mutate raw observation history
- must summarize uncertainty honestly

### 10.3 Snapshot History Rule
Generated snapshots may be stored as historical read models, but they do not replace:

- profile state
- evidence history
- observation history
- derived skill-progress state

## 11. Public Methods
This section defines future service interfaces only.

### 11.1 createChildProfile(input)

#### Purpose
Create the root learner profile.

#### Input
```yaml
input:
  childId: string
  displayName: string | null
  birthDate: string | null
  caregiverNotes: string[]
  profileMetadata: object
```

#### Output
```yaml
created: true
childId: string
createdAt: string
```

#### Errors
- missing required child identifier
- duplicate child profile
- invalid field shapes

#### Validation
- validate required identity fields
- validate timestamp fields when provided

#### Side Effects
- creates `ChildProfile`
- creates initial `AuditEvent`

### 11.2 updateChildProfile(childId, patch)

#### Purpose
Update learner profile fields without erasing history.

#### Input
```yaml
childId: string
patch: object
```

#### Output
```yaml
updated: true
childId: string
updatedAt: string
changedFields: string[]
```

#### Errors
- missing child profile
- invalid patch fields
- unauthorized or unsupported field changes in future secure implementations

#### Validation
- validate field types
- reject unsupported structural overwrites

#### Side Effects
- updates current profile state
- appends `AuditEvent`

### 11.3 recordObservation(childId, observation)

#### Purpose
Record one normalized observation.

#### Input
```yaml
childId: string
observation: ObservationInput
```

#### Output
```yaml
recorded: true
observationId: string
affectedSkillIds: string[]
```

#### Errors
- invalid observation shape
- unresolved skill ID
- missing child profile

#### Validation
- validate source attribution
- validate observation timestamp
- canonicalize skill IDs

#### Side Effects
- appends observation history
- may create derived evidence
- may update derived skill progress

### 11.4 recordSessionOutcome(childId, sessionOutcome)

#### Purpose
Record a `SessionOutcome v1` and convert relevant fields into learner evidence.

#### Input
```yaml
childId: string
sessionOutcome: SessionOutcome
```

#### Output
```yaml
recorded: true
sessionId: string
affectedSkillIds: string[]
```

#### Errors
- invalid contract version
- child mismatch
- unresolved skill IDs in session evidence

#### Validation
- validate session outcome contract
- validate canonical skill IDs

#### Side Effects
- stores raw outcome linkage
- appends derived evidence
- updates derived skill progress

### 11.5 getSkillProgress(childId, skillId)

#### Purpose
Return current derived progress for one skill.

#### Input
```yaml
childId: string
skillId: string
```

#### Output
```yaml
SkillProgress
```

#### Errors
- missing child
- unresolved skill ID
- no derived progress record available

#### Validation
- canonicalize skill ID

#### Side Effects
- none

### 11.6 updateSkillProgressFromEvidence(childId, skillId)

#### Purpose
Recompute derived progress from evidence for one skill.

#### Input
```yaml
childId: string
skillId: string
```

#### Output
```yaml
updated: true
skillId: string
calculatedAt: string
```

#### Errors
- missing child
- unresolved skill ID
- insufficient evidence store availability

#### Validation
- canonicalize skill ID

#### Side Effects
- recalculates derived `SkillProgress`
- appends `AuditEvent`

### 11.7 getDevelopmentSnapshot(childId)

#### Purpose
Return the current read model for downstream systems.

#### Input
```yaml
childId: string
```

#### Output
```yaml
DevelopmentSnapshot
```

#### Errors
- missing child
- graph version unavailable
- upstream state unavailable

#### Validation
- verify required profile and progress dependencies exist

#### Side Effects
- stores `SnapshotHistory`

### 11.8 listObservationHistory(childId, filters)

#### Purpose
Return append-only learner observation history.

#### Input
```yaml
childId: string
filters:
  source: string | null
  skillId: string | null
  from: string | null
  to: string | null
```

#### Output
```yaml
Observation[]
```

#### Errors
- missing child
- invalid filter values

#### Validation
- canonicalize filtered skill ID when provided

#### Side Effects
- none

### 11.9 explainSkillConfidence(childId, skillId)

#### Purpose
Return a human-readable explanation for the current skill confidence and mastery estimate.

#### Input
```yaml
childId: string
skillId: string
```

#### Output
```yaml
SkillConfidenceExplanation:
  childId: string
  skillId: string
  mastery: number
  confidence: number
  status: string
  strongestEvidence: string[]
  conflictingEvidence: string[]
  regressionSignals: string[]
  explanation: string[]
```

#### Errors
- missing child
- unresolved skill ID
- no evidence available

#### Validation
- canonicalize skill ID

#### Side Effects
- none

## 12. Privacy and Safety Guardrails

### 12.1 Child Data Sensitivity
Child data is sensitive.

The Development Brain must collect only data necessary for educational support and longitudinal continuity.

### 12.2 Minimum Necessary Data
Do not store unnecessary personal data.

All learner fields should be justifiable by:

- educational continuity
- support personalization
- auditability
- safety

### 12.3 Caregiver Consent
Caregiver consent is required for profile creation and ongoing learner-state maintenance.

### 12.4 Auditability
All meaningful profile changes must be auditable through `AuditEvent`.

### 12.5 No Diagnosis Inference
The system must not infer diagnoses without explicit human-provided input.

### 12.6 Observation Attribution
Caregiver, therapist, and teacher notes must remain distinguishable by source and must not be transformed into un-attributed clinical claims.

### 12.7 Evidence Provenance
Derived learner understanding must remain traceable back to:

- profile input
- observation source
- session outcome
- derived evidence calculation

## 13. Testing Strategy
Future implementation should include tests for:

- profile creation
- observation ingestion
- invalid skill ID rejection
- evidence weighting
- confidence calculation
- regression signal handling
- snapshot generation
- audit trail creation
- `SessionOutcome` ingestion
- privacy guardrails

### 13.1 Unit Tests
Unit tests should cover:

- deterministic mastery formula
- deterministic confidence formula
- status mapping
- recency decay behavior
- source weighting
- regression override behavior

### 13.2 Integration Tests
Integration tests should cover:

- canonical skill resolution
- observation append-only storage
- skill-progress recomputation
- snapshot generation using stored evidence
- session outcome ingestion path

### 13.3 Fixture Tests
Use deterministic fixtures for:

- learner with sparse evidence
- learner with strong independent success
- learner with regression after prior mastery
- caregiver and therapist disagreement
- generalized skill across multiple contexts

### 13.4 Privacy and Audit Tests
Tests should verify:

- observations preserve source attribution
- child profile changes create audit entries
- snapshots do not become source-of-truth replacements
- diagnosis inference is not fabricated by the system

## 14. Non-Goals
The Development Brain must not:

- generate lessons
- recommend next skills
- render media
- own Yimma character data
- select providers
- mutate Knowledge Graph
- diagnose the learner

It is the learner-state system of record, not a planning, rendering, or diagnosis subsystem.

## 15. Implementation Guardrails
Future implementation must preserve these rules:

- use canonical Knowledge Graph IDs for skill references
- append evidence before deriving summaries
- never overwrite historical observation records
- keep raw evidence and derived read models separate
- keep confidence deterministic in v1
- preserve explainability
- preserve auditability
- keep downstream brains dependent on `DevelopmentSnapshot`, not private Development Brain tables

## 16. Definition Of Done
This spec is complete when an engineer can implement Development Brain v1 without making additional architecture, storage, evidence-model, output-contract, or deterministic-confidence-algorithm decisions.
