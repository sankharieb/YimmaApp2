# Yimma Engineering Spec v1

## Growth Brain Engineering Specification

## Status
Engineering design only. No production code, app behavior, caregiver flow, lesson-player behavior, proxy behavior, rendering behavior, Knowledge Graph data, Knowledge Graph service code, or existing architecture specifications are modified in this phase.

## 1. Purpose
This document defines how the Yimma Growth Brain should be engineered when implementation begins.

The Growth Brain is the subsystem that answers:

> Where should this learner go next?

It consumes:

- `DevelopmentSnapshot v1`
- Knowledge Graph service outputs
- skill progress evidence
- caregiver, therapist, and teacher observations
- session history summaries

It produces:

- `GrowthPlan v1`
- readiness estimates
- next-skill recommendations
- review schedules
- regression risk assessments
- adaptive difficulty recommendations
- explainability outputs

The Growth Brain is a planning subsystem. It does not teach, render, or generate lessons directly.

## 2. Dependencies

### 2.1 Required Upstream Dependencies
The Growth Brain depends on:

- `DevelopmentSnapshot v1` as the canonical learner-state input
- `GrowthPlan v1` as the canonical planning output contract
- the Knowledge Graph service at [knowledgeGraphService.js](C:/dev/yimmaapp2-yms87a1fxzrcwyeckuo/lib/knowledge-graph/knowledgeGraphService.js)
- skill progress evidence from prior sessions
- caregiver observations
- therapist observations
- optional teacher observations when available

### 2.2 Graph Dependency Rule
The Growth Brain must never read raw graph JSON files directly.

It must use only the Knowledge Graph service for:

- skill lookup
- canonical ID resolution
- prerequisite traversal
- subskill traversal
- teaching-strategy lookup
- scene-template lookup
- character-action lookup
- assessment-method lookup
- related-concept lookup
- graph validation and graph version access

### 2.3 Evidence Dependency Rule
The Growth Brain must reason from structured evidence summaries rather than assume lesson success from a single event.

Recommended evidence inputs include:

- success rate trends
- prompt dependency trends
- time-since-last-practice
- session completion stability
- caregiver confidence notes
- therapist confidence notes
- generalization context evidence

## 3. Core Responsibilities

### 3.1 Readiness Assessment
Estimate whether a learner is ready to work on a target skill at this time.

The Growth Brain must consider:

- prerequisite mastery
- prerequisite confidence
- engagement stability
- recent regression signals
- caregiver and therapist support evidence
- session recency
- observation summaries

### 3.2 Prerequisite Traversal
Traverse the Knowledge Graph through the service layer to understand:

- which skills block a target skill
- which prerequisite gaps remain unresolved
- which graph branches are already stable
- which downstream skills are reachable next

### 3.3 Next-Skill Recommendation
Recommend one or more next skills by combining:

- readiness
- prerequisite completion
- current learner focus
- caregiver goals
- recent momentum
- regression risk
- domain continuity

### 3.4 Review Scheduling
Recommend which skills should be reviewed and when, using simple spaced review logic in v1.

### 3.5 Regression Risk Calculation
Estimate the risk that a skill is weakening or needs maintenance attention.

### 3.6 Adaptive Difficulty Recommendation
Recommend whether future teaching should:

- simplify
- maintain
- increase
- pause new learning

### 3.7 Growth Plan Generation
Assemble the Growth Brain outputs into a stable `GrowthPlan v1` contract.

### 3.8 Explainability
All major planning decisions must be explainable in plain language for caregiver and therapist interpretation.

## 4. Data Inputs

### 4.1 Top-Level Request Shape
Future implementations should support an input envelope shaped like:

```yaml
GrowthBrainInput:
  childId: string
  developmentSnapshot: DevelopmentSnapshot
  currentSkillProgress: SkillProgressSummary[]
  targetDomain: string | null
  requestedSkill: string | null
  sessionHistorySummary: SessionHistorySummary
  observationSummaries: ObservationSummary[]
  requestedAt: string
```

### 4.2 childId
Required.

Purpose:

- binds the plan to one learner
- scopes readiness and regression calculations
- scopes historical evidence lookup

### 4.3 DevelopmentSnapshot
Required.

Expected to include, at minimum:

- learner-level profile summary
- domain-level state summaries
- skill-level mastery or confidence summaries
- observation context
- recency metadata

The Growth Brain must treat `DevelopmentSnapshot v1` as the canonical learner-state input rather than reconstruct learner state from graph data.

### 4.4 Current Skill Progress
Required.

Expected shape:

```yaml
SkillProgressSummary:
  skillId: string
  canonicalSkillId: string | null
  masteryState: unknown | introduced | learning | emerging | functional | mastered | generalized | maintenance | regression
  successRate: number | null
  promptLevelTrend: improving | stable | worsening | unknown
  confidence: number | null
  lastPracticedAt: string | null
  lastIndependentSuccessAt: string | null
  generalizationEvidenceCount: number | null
  notes: string[]
```

### 4.5 Target Domain
Optional.

Purpose:

- constrain recommendation scope to one developmental domain when the caller requests domain-focused planning

Examples:

- `daily_living`
- `personal_care`

### 4.6 Requested Skill
Optional.

Purpose:

- support caregiver or therapist requests like “Is the learner ready for brush_hair?”
- support focused planning around one target skill

Rule:
The Growth Brain must resolve requested skill IDs through the Knowledge Graph service before planning.

### 4.7 Session History Summary
Required.

Expected shape:

```yaml
SessionHistorySummary:
  totalRecentSessions: number
  recentCompletionTrend: improving | stable | worsening | mixed | unknown
  recentEngagementTrend: improving | stable | worsening | mixed | unknown
  recentPromptTrend: improving | stable | worsening | mixed | unknown
  daysSinceLastSession: number | null
  recentFocusSkills: string[]
  notes: string[]
```

### 4.8 Observation Summaries
Required, but may be an empty array.

Expected shape:

```yaml
ObservationSummary:
  source: caregiver | therapist | teacher | system
  observedAt: string
  confidence: number | null
  relatedSkillIds: string[]
  summary: string
  signals:
    engagement: positive | neutral | negative | unknown
    regulation: stable | variable | distressed | unknown
    independence: improving | stable | worsening | unknown
    prompting: decreasing | stable | increasing | unknown
```

## 5. Output Contract

### 5.1 GrowthPlan v1
Future implementations should produce a `GrowthPlan v1` shaped like:

```yaml
GrowthPlan:
  growthPlanId: string
  childId: string
  graphVersion: string
  generatedAt: string
  currentFocus: GrowthFocus[]
  nextRecommendedSkills: GrowthSkillRecommendation[]
  reviewSchedule: ReviewSchedule
  readinessAssessments: ReadinessAssessment[]
  regressionRisks: RegressionRisk[]
  adaptiveDifficulty: AdaptiveDifficultyRecommendation[]
  explanation: GrowthExplanation
  confidenceSummary: ConfidenceSummary
```

### 5.2 currentFocus
Represents what the learner should concentrate on now.

Suggested shape:

```yaml
GrowthFocus:
  skillId: string
  reason: string
  urgency: low | medium | high
  readinessStatus: ready | not_ready | review_first | needs_support
```

### 5.3 nextRecommendedSkills
Represents the ranked next skills recommended by the planner.

Suggested shape:

```yaml
GrowthSkillRecommendation:
  skillId: string
  priority: low | medium | high
  readinessStatus: ready | not_ready | review_first | needs_support
  confidence: number
  rationale: string
  prerequisiteSummary:
    satisfied: string[]
    missing: string[]
  supportLevel: low | medium | high
```

### 5.4 reviewSchedule
Represents spaced review and maintenance timing recommendations.

Suggested shape:

```yaml
ReviewSchedule:
  generatedAt: string
  items:
    - skillId: string
      reviewType: newly_introduced | emerging | mastered | generalized | regression_risk
      suggestedReviewWithinDays: number
      frequencyDays: number | null
      urgency: low | medium | high
      rationale: string
```

### 5.5 readinessAssessments
Represents current readiness for key skills considered in the plan.

Suggested shape:

```yaml
ReadinessAssessment:
  childId: string
  skillId: string
  status: ready | not_ready | review_first | needs_support
  score: number
  confidence: number
  blockers: string[]
  strengths: string[]
  rationale: string[]
  calculatedAt: string
```

### 5.6 regressionRisks
Represents risk estimates for relevant skills.

Suggested shape:

```yaml
RegressionRisk:
  childId: string
  skillId: string
  riskLevel: low | medium | high | unknown
  riskScore: number
  contributingFactors: string[]
  protectiveFactors: string[]
  recommendedMitigation: string[]
  calculatedAt: string
```

### 5.7 adaptiveDifficulty
Represents difficulty recommendations for skills or the current focus.

Suggested shape:

```yaml
AdaptiveDifficultyRecommendation:
  childId: string
  skillId: string
  recommendation: simplify | maintain | increase | pause_new_learning
  confidence: number
  reasons: string[]
  suggestedSupports: string[]
  calculatedAt: string
```

### 5.8 explanation
Represents human-readable explainability for the plan.

Suggested shape:

```yaml
GrowthExplanation:
  summary: string
  recommendationReasons: string[]
  blockedPathways: string[]
  reviewReasons: string[]
  uncertaintyNotes: string[]
```

### 5.9 confidenceSummary
Represents the planner’s confidence and uncertainty.

Suggested shape:

```yaml
ConfidenceSummary:
  planConfidence: number
  strongRecommendations: string[]
  uncertainRecommendations: string[]
  blockedAreas: string[]
```

## 6. Algorithms
This section defines deterministic v1 algorithms for engineering implementation. These are design rules, not code.

### 6.1 Readiness Score

#### 6.1.1 Inputs
The readiness calculation should use:

- prerequisite mastery
- prerequisite confidence
- engagement stability
- regression risk
- caregiver or therapist support evidence

#### 6.1.2 Normalized Factors
Recommended factor normalization:

- prerequisiteMasteryScore: `0.0 - 1.0`
- prerequisiteConfidenceScore: `0.0 - 1.0`
- engagementStabilityScore: `0.0 - 1.0`
- regressionPenalty: `0.0 - 1.0`
- supportEvidenceScore: `0.0 - 1.0`

#### 6.1.3 Recommended Deterministic Formula
Initial v1 formula:

```text
readinessScore =
  (0.35 * prerequisiteMasteryScore) +
  (0.20 * prerequisiteConfidenceScore) +
  (0.20 * engagementStabilityScore) +
  (0.15 * supportEvidenceScore) -
  (0.10 * regressionPenalty)
```

Clamp result to:

```text
0.0 - 1.0
```

#### 6.1.4 Status Mapping
Map score and blockers to:

- `ready`
  - score >= 0.75
  - no critical missing prerequisite
  - no high regression blocker
- `review_first`
  - score >= 0.55 and < 0.75
  - or prerequisites exist but one or more is unstable
- `needs_support`
  - score >= 0.40 and < 0.55
  - or support evidence indicates success only with strong prompting
- `not_ready`
  - score < 0.40
  - or one or more critical prerequisite is clearly unresolved

#### 6.1.5 Critical Blockers
A readiness result must downgrade to `not_ready` regardless of score when:

- a required prerequisite has mastery state `unknown` or `regression`
- a prerequisite has no recent evidence and high regression risk
- observation summaries report repeated distress directly related to the target skill

### 6.2 Next Skill Ranking

#### 6.2.1 Inputs
Use:

- `DevelopmentSnapshot`
- Knowledge Graph prerequisite traversal
- skill gaps
- recent progress
- caregiver goal when provided

#### 6.2.2 Candidate Selection
Build candidates from:

- skills inside the target domain when provided
- graph-neighbor skills downstream from current mastered or emerging skills
- explicitly requested skill
- maintenance review candidates when regression risk is high

#### 6.2.3 Exclusion Rules
Exclude or heavily penalize:

- deprecated graph IDs
- skills unresolved by canonical ID
- skills blocked by critical missing prerequisites
- skills already stable in generalized maintenance unless review is due

#### 6.2.4 Suggested Ranking Formula
Initial ranking score:

```text
rankingScore =
  (0.35 * readinessScore) +
  (0.20 * caregiverGoalBoost) +
  (0.15 * recentMomentumScore) +
  (0.15 * domainContinuityScore) +
  (0.10 * maintenanceUrgencyScore) -
  (0.15 * regressionPenalty)
```

#### 6.2.5 Caregiver Goal Boost
If a caregiver explicitly requests a skill and the skill is not critically blocked:

- add moderate boost
- do not bypass prerequisite safety rules

#### 6.2.6 Output Ordering
Recommendations should be returned in descending ranking score order with rationale and prerequisite summaries.

### 6.3 Review Scheduling

#### 6.3.1 Review States
Use simple spaced review logic based on skill state:

- newly introduced
- emerging
- mastered
- generalized
- regression risk

#### 6.3.2 Suggested Initial Intervals
Recommended v1 defaults:

- newly introduced: review within `1-2` days
- emerging: review within `2-4` days
- mastered: review within `7-14` days
- generalized: review within `21-30` days
- regression risk: review within `1-3` days depending on severity

#### 6.3.3 Interval Modifiers
Shorten interval when:

- failed review occurred recently
- increased prompting is observed
- declining success rate appears
- caregiver notes indicate avoidance or distress

Lengthen interval when:

- recent independent success is stable
- generalization evidence exists across settings

### 6.4 Regression Risk

#### 6.4.1 Inputs
Consider:

- days since last practice
- declining success
- increased prompts
- caregiver notes
- failed reviews

#### 6.4.2 Suggested Deterministic Formula
Initial risk score:

```text
regressionRiskScore =
  (0.30 * recencyPenalty) +
  (0.25 * successDeclinePenalty) +
  (0.20 * promptIncreasePenalty) +
  (0.15 * failedReviewPenalty) +
  (0.10 * negativeObservationPenalty)
```

Clamp result to:

```text
0.0 - 1.0
```

#### 6.4.3 Risk Mapping
- `low`: score < 0.30
- `medium`: score >= 0.30 and < 0.65
- `high`: score >= 0.65
- `unknown`: evidence too sparse to estimate responsibly

### 6.5 Adaptive Difficulty

#### 6.5.1 Output Set
Adaptive difficulty must output one of:

- `simplify`
- `maintain`
- `increase`
- `pause_new_learning`

#### 6.5.2 Decision Rules
- `simplify`
  - when readiness is low but work should continue
  - when prompting has increased
  - when frustration or instability signals are present
- `maintain`
  - when progress is present but not yet stable
  - when repetition should continue before advancing
- `increase`
  - when performance is stable, independence is rising, and prerequisite confidence is strong
- `pause_new_learning`
  - when regression risk is high
  - when engagement stability is poor
  - when maintenance and regulation should take priority

## 7. Public Methods
This section defines future service interfaces only.

### 7.1 generateGrowthPlan(childId, options)

#### Purpose
Generate a `GrowthPlan v1` for one learner.

#### Input
```yaml
childId: string
options:
  targetDomain: string | null
  requestedSkill: string | null
  includeReviewSchedule: boolean
  includeRegressionRisks: boolean
  includeAdaptiveDifficulty: boolean
```

#### Output
```yaml
GrowthPlan
```

#### Error Cases
- missing `childId`
- missing required `DevelopmentSnapshot`
- unresolved requested skill ID
- invalid target domain ID
- graph validation failure from service layer
- incompatible graph version or missing graph service dependency

#### Dependency Contracts
- must use the Knowledge Graph service
- must consume DevelopmentSnapshot, not raw graph files

### 7.2 estimateReadiness(childId, skillId)

#### Purpose
Return readiness for one target skill.

#### Input
```yaml
childId: string
skillId: string
```

#### Output
```yaml
ReadinessAssessment
```

#### Error Cases
- missing child
- unresolved skill ID
- skill exists but required evidence inputs are unavailable

### 7.3 recommendNextSkills(childId, options)

#### Purpose
Return ranked skill recommendations.

#### Input
```yaml
childId: string
options:
  targetDomain: string | null
  requestedSkill: string | null
  maxResults: number | null
```

#### Output
```yaml
GrowthSkillRecommendation[]
```

#### Error Cases
- invalid domain
- unresolved requested skill
- insufficient learner snapshot

### 7.4 calculateRegressionRisk(childId, skillId)

#### Purpose
Return regression risk for one skill.

#### Input
```yaml
childId: string
skillId: string
```

#### Output
```yaml
RegressionRisk
```

#### Error Cases
- missing child
- unresolved skill ID
- insufficient evidence for scoring

### 7.5 generateReviewSchedule(childId)

#### Purpose
Generate a simple spaced review plan.

#### Input
```yaml
childId: string
```

#### Output
```yaml
ReviewSchedule
```

#### Error Cases
- missing child
- missing session history summary
- graph validation failure

### 7.6 explainGrowthDecision(growthPlanId)

#### Purpose
Return explainability output for an already-generated growth decision.

#### Input
```yaml
growthPlanId: string
```

#### Output
```yaml
GrowthExplanation
```

#### Error Cases
- growth plan not found
- explanation audit entry missing
- plan generated under incompatible schema version

## 8. Storage Strategy
This phase does not implement storage.

Future implementation should plan for storage of:

- generated growth plans
- readiness history
- recommendation history
- regression risk history
- explanation audit trail

### 8.1 Recommended Storage Separation
Recommended future separation:

- learner-state source of truth remains outside the Growth Brain
- Growth Brain stores derived planning outputs
- historical plans remain append-only or versioned when practical

### 8.2 Recommended Persistence Targets
Future storage tables, collections, or documents may include:

- `growth_plans`
- `readiness_assessments`
- `next_skill_recommendations`
- `review_schedules`
- `regression_risk_history`
- `growth_explanation_audit`

### 8.3 Audit Requirements
Stored plans should retain:

- graph version used
- generated timestamp
- dependency versions
- confidence summary
- recommendation rationale

## 9. Testing Strategy
Future implementation should include tests for:

- readiness calculation
- prerequisite traversal using the Knowledge Graph service
- next-skill ranking
- review schedule generation
- regression risk calculation
- adaptive difficulty recommendation
- explainability output

### 9.1 Unit Tests
Unit tests should cover:

- readiness score mapping
- status downgrade when prerequisites are missing
- adaptive difficulty rule mapping
- regression risk thresholds
- review interval selection

### 9.2 Graph-Integration Tests
Integration tests should confirm:

- graph access happens through the service layer
- canonical IDs are resolved correctly
- prerequisite traversal respects graph relationships
- missing graph nodes fail clearly

### 9.3 Fixture Tests
Use deterministic fixtures for:

- stable learner progressing through `brush_hair`
- learner needing review before advancement
- learner showing regression risk
- caregiver-requested skill that is not yet ready

### 9.4 Explainability Tests
Tests should verify:

- reasons are human-readable
- blockers are surfaced
- confidence and uncertainty are present
- downstream consumers can display recommendation rationale without hidden state

## 10. Non-Goals
The Growth Brain must not:

- generate lessons
- render media
- decide Yimma appearance
- read raw graph files directly
- store child profile as source of truth
- mutate Development Brain data

It is a planning layer, not an execution or rendering layer.

## 11. Implementation Guardrails
Future implementation must preserve these rules:

- use the Knowledge Graph service as the only graph access layer
- keep deterministic v1 logic explainable
- do not overclaim readiness when evidence is weak
- preserve confidence and uncertainty in every GrowthPlan
- treat caregiver goals as weighted inputs, not override commands
- keep planning separate from lesson execution

## 12. Definition Of Done
This spec is complete when an engineer can implement Growth Brain v1 without making additional architecture, dependency, output-contract, or initial deterministic-algorithm decisions.
