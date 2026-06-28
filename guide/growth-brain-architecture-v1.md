# Yimma Architecture v1.0

## Phase 2: Growth Brain Foundation

## Status
Architecture only. No application code, UI, lesson-player, proxy, rendering, or caregiver-workflow changes are defined in this phase.

## 1. Mission
The Growth Brain is Yimma's permanent developmental planning platform.

The Development Brain answers:

> Who is this learner today?

The Growth Brain answers:

> Where should this learner go next?

It is responsible for planning the learner's developmental path over time. It does not teach directly, and it does not produce media or lessons. Its job is to convert the learner model into a structured, evidence-aware developmental direction.

## 2. Non-Goals
The Growth Brain does not:

- generate lessons
- generate media
- render scenes
- control Yimma
- own canonical mascot data
- select AI providers
- replace caregiver or therapist judgment
- directly execute pacing or difficulty changes inside lessons

It plans. Other systems execute.

## 3. Core Responsibilities

### 3.1 Development Graph
The Growth Brain models development as a directed graph rather than a flat list of skills.

Each node represents a developmental skill.

Each edge represents a dependency such as:

- prerequisite
- sequence dependency
- support dependency
- maintenance dependency
- generalization dependency

Example:

```text
Recognize Hairbrush
        ↓
Pick Up Hairbrush
        ↓
Brush Front
        ↓
Brush Left Side
        ↓
Brush Right Side
        ↓
Brush Hair Independently
```

Each skill node must support:

- mastery state
- confidence
- evidence summary
- prerequisite completion status
- regression risk
- last practiced timestamp
- review schedule
- estimated effort

### 3.2 Readiness Engine
Determine whether the learner is ready for a given skill or next step.

Readiness must consider:

- prerequisite completion
- confidence levels
- engagement history
- recent regressions
- developmental profile
- caregiver observations
- therapist observations
- teacher observations
- recent session patterns

Readiness is probabilistic and explainable, not binary and opaque.

### 3.3 Development Planning
Produce a structured growth plan that sequences next steps over short, medium, and maintenance horizons.

The Growth Brain owns planning output such as:

- current focus
- next skills
- weekly goals
- monthly goals
- review skills
- maintenance skills
- stretch goals

### 3.4 Mastery Progression
Define and manage progression states for each skill.

Suggested canonical progression:

- Unknown
- Introduced
- Learning
- Emerging
- Functional
- Mastered
- Generalized
- Maintenance
- Regression

The Growth Brain owns the planning meaning of these states and the rules that govern transitions between them.

### 3.5 Review Scheduling
Design a review engine that recommends:

- when to revisit skills
- spaced repetition intervals
- maintenance frequency
- regression monitoring frequency
- retention check timing

The Growth Brain owns review strategy. Lesson systems consume the schedule.

### 3.6 Development Forecasting
Estimate future developmental movement using bounded probabilistic forecasting.

Forecasts may include:

- expected mastery timeline
- skills at risk of regression
- estimated trajectory by domain
- confidence in projections
- uncertainty flags

Forecasts must never be treated as guarantees.

### 3.7 Adaptive Difficulty Recommendation
Recommend one of:

- simplify
- maintain
- increase complexity

based on learner readiness, engagement, regression, and prerequisite stability.

The Growth Brain recommends. The Lesson Brain applies the recommendation in execution.

## 4. Architectural Boundaries

### 4.1 Upstream Inputs
The Growth Brain may consume:

- Development Brain snapshots
- skill progress summaries
- caregiver observations
- therapist observations
- teacher observations
- lesson outcomes
- session analytics
- review and retention data

### 4.2 Downstream Consumers
The Growth Brain may produce data for:

- Lesson Brain
- caregiver reporting
- review planners
- long-term goal dashboards
- adaptive pacing systems

### 4.3 Primary Output
The main output is a structured `GrowthPlan`.

This plan is a planning contract for other systems. It is not itself a lesson or a rendered experience.

## 5. Information Flow

```mermaid
flowchart LR
  A["Development Brain Snapshot"] --> G["Growth Brain Intake"]
  B["Caregiver Observations"] --> G
  C["Therapist Observations"] --> G
  D["Teacher Observations"] --> G
  E["Lesson Outcomes"] --> G
  F["Session Analytics"] --> G
  G --> H["Development Graph Engine"]
  G --> I["Readiness Engine"]
  G --> J["Regression Risk Engine"]
  G --> K["Review Scheduling Engine"]
  G --> L["Forecast Engine"]
  H --> M["Growth Plan Builder"]
  I --> M
  J --> M
  K --> M
  L --> M
  M --> N["Lesson Brain / Reports / Planning Consumers"]
```

## 6. Architectural Principles
The Growth Brain must remain:

- provider-independent
- diagnosis-agnostic
- lifelong-development capable
- separate from teaching
- separate from prediction execution
- explainable in recommendations
- conservative when evidence is weak

Planning is advisory and evidence-aware. It must not behave like an unbounded autonomous decision-maker.

## 7. Development Graph

### 7.1 Purpose
The Development Graph is the structural planning model that organizes skills into dependency-aware developmental pathways.

### 7.2 Graph Rules

- nodes represent skills
- edges represent directed dependency relationships
- graphs may span multiple developmental domains
- one skill may have multiple prerequisites
- one prerequisite may support many downstream skills
- some edges represent maintenance or generalization, not just initial acquisition

### 7.3 Graph Characteristics
The graph must support:

- domain segmentation
- cross-domain dependencies
- varying prerequisite strengths
- optional alternative pathways
- extensible future domains

### 7.4 Examples Of Edge Meaning

- `requires`: a prerequisite skill is needed before readiness
- `supports`: strengthens likelihood of success but may not block
- `maintains`: should be reviewed to preserve downstream skill
- `generalizes_to`: similar skill in new context

### 7.5 Planning Implication
The Growth Brain should never recommend a downstream skill without considering unresolved graph blockers unless it explicitly marks the recommendation as a stretch goal or low-readiness exploration.

## 8. Readiness Engine

### 8.1 Purpose
The Readiness Engine determines whether a learner is ready for a skill right now.

### 8.2 Inputs
Readiness should use:

- prerequisite completion
- prerequisite confidence
- recent success and failure patterns
- regression signals
- learner engagement profile
- developmental profile
- contextual observations
- review recency

### 8.3 Output Contract

```yaml
ReadinessAssessment:
  childId: string
  skillId: string
  status: not_ready | emerging_readiness | ready | stretch | blocked
  confidence: number
  reasons: string[]
  blockers: string[]
  strengthsSupportingReadiness: string[]
  estimatedEffort: low | medium | high | unknown
  calculatedAt: string
```

### 8.4 Interpretive Rules

- `not_ready`: prerequisites or regulation constraints make this poor timing
- `emerging_readiness`: foundational support exists but stability is incomplete
- `ready`: prerequisites and learner profile support next-step instruction
- `stretch`: may be attempted with strong support or exploratory framing
- `blocked`: a meaningful prerequisite gap or regression prevents progress

## 9. Development Planning

### 9.1 Purpose
Generate a structured plan that balances progress, maintenance, and realism.

### 9.2 Planning Horizons
The Growth Brain should separate planning into:

- immediate focus
- weekly goals
- monthly goals
- review/maintenance work
- stretch opportunities

### 9.3 GrowthPlan Contract

```yaml
GrowthPlan:
  childId: string
  generatedAt: string
  currentFocus: GrowthFocus[]
  nextRecommendedSkills: GrowthSkillRecommendation[]
  weeklyGoals: GrowthGoal[]
  monthlyGoals: GrowthGoal[]
  reviewSchedule: ReviewSchedule
  reviewSkills: GrowthSkillRecommendation[]
  maintenanceSkills: GrowthSkillRecommendation[]
  stretchGoals: GrowthSkillRecommendation[]
  developmentForecast: Forecast
  adaptiveDifficulty: AdaptiveDifficultyRecommendation[]
  estimatedTimeline: TimelineEstimate[]
  confidenceSummary:
    planConfidence: number
    strongRecommendations: string[]
    uncertainRecommendations: string[]
    blockedAreas: string[]
```

### 9.4 Planning Constraints
The plan must:

- respect readiness
- preserve maintenance and review
- avoid excessive leaps across prerequisite gaps
- surface uncertainty honestly
- support caregiver and therapist interpretation

## 10. Mastery Model

### 10.1 Progression States
Canonical state set:

- Unknown
- Introduced
- Learning
- Emerging
- Functional
- Mastered
- Generalized
- Maintenance
- Regression

### 10.2 State Meanings

- `Unknown`: insufficient evidence to place the skill
- `Introduced`: skill has been presented but little usable evidence exists
- `Learning`: learner is practicing with substantial support
- `Emerging`: learner shows growing success with reduced support
- `Functional`: learner can use the skill meaningfully in a core context
- `Mastered`: learner performs the skill reliably and independently in a stable context
- `Generalized`: learner performs across contexts, people, or settings
- `Maintenance`: skill is learned but requires periodic review planning
- `Regression`: previously stronger performance has declined

### 10.3 Transition Logic
The architecture should support transitions such as:

- `Unknown -> Introduced`
- `Introduced -> Learning`
- `Learning -> Emerging`
- `Emerging -> Functional`
- `Functional -> Mastered`
- `Mastered -> Generalized`
- `Generalized -> Maintenance`
- `Maintenance -> Regression`
- `Regression -> Emerging` or `Regression -> Functional` depending on recovery evidence

Transitions must be evidence-backed and confidence-aware, not time-based alone.

## 11. Review Scheduling

### 11.1 Purpose
Keep acquired skills from fading while prioritizing meaningful next steps.

### 11.2 Review Inputs

- mastery state
- retention confidence
- time since last practice
- time since last independent success
- regression risk
- domain importance
- caregiver priorities

### 11.3 ReviewSchedule Contract

```yaml
ReviewSchedule:
  childId: string
  generatedAt: string
  items:
    - skillId: string
      reviewType: introduction_review | retention_review | maintenance_review | regression_check
      urgency: low | medium | high
      suggestedReviewWithinDays: number
      frequencyDays: number | null
      reason: string
      confidence: number
```

### 11.4 Scheduling Principles

- high-risk skills should surface earlier
- maintenance should not crowd out new learning
- weak evidence should shorten review intervals
- stable generalized skills may use longer intervals

## 12. Forecasting Model

### 12.1 Purpose
Provide bounded forward-looking planning support.

### 12.2 Forecast Rules
Forecasts must be:

- probabilistic
- confidence-scored
- reversible when evidence changes
- domain-specific where appropriate

### 12.3 Forecast Contract

```yaml
Forecast:
  childId: string
  generatedAt: string
  domainForecasts:
    - domain: string
      trajectory: accelerating | steady | variable | fragile | regressing | unknown
      projectedNextMilestones: ForecastMilestone[]
      confidence: number
      riskFactors: string[]
      supportiveFactors: string[]
  overallConfidence: number
  uncertaintyFlags: string[]
```

### 12.4 Timeline Estimate Contract

```yaml
TimelineEstimate:
  skillId: string
  estimatedRangeWeeks:
    min: number | null
    max: number | null
  confidence: number
  assumptions: string[]
```

## 13. Regression Risk Model

### 13.1 Purpose
Identify skills that are vulnerable to loss or instability.

### 13.2 RegressionRisk Contract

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

### 13.3 Planning Use
Regression risk influences:

- review schedule urgency
- maintenance prioritization
- whether new skills should be delayed

## 14. Adaptive Difficulty

### 14.1 Purpose
Recommend how challenging the next learning experience should be.

### 14.2 Recommendation Set

- simplify
- maintain
- increase_complexity

### 14.3 Recommendation Contract

```yaml
AdaptiveDifficultyRecommendation:
  childId: string
  skillId: string
  recommendation: simplify | maintain | increase_complexity
  confidence: number
  reasons: string[]
  suggestedSupports: string[]
  calculatedAt: string
```

### 14.4 Interpretation
This recommendation is advisory. The Lesson Brain or other execution systems choose how to apply it.

## 15. Core Data Model
This phase defines structural contracts only. Storage implementation is deferred.

### 15.1 DevelopmentGraph

```yaml
DevelopmentGraph:
  childId: string
  version: string
  generatedAt: string
  domains: string[]
  nodes: SkillNode[]
  edges: SkillEdge[]
```

### 15.2 SkillNode

```yaml
SkillNode:
  skillId: string
  domain: string
  label: string
  currentState: Unknown | Introduced | Learning | Emerging | Functional | Mastered | Generalized | Maintenance | Regression
  masteryScore: number
  confidenceScore: number
  evidenceSummary: string[]
  prerequisiteCompletionScore: number
  regressionRiskScore: number
  lastPracticedAt: string | null
  nextReviewAt: string | null
  estimatedEffort: low | medium | high | unknown
```

### 15.3 SkillEdge

```yaml
SkillEdge:
  id: string
  fromSkillId: string
  toSkillId: string
  edgeType: requires | supports | maintains | generalizes_to
  strength: low | medium | high
  rationale: string
```

### 15.4 ReadinessAssessment
Defined in Section 8.

### 15.5 GrowthPlan
Defined in Section 9.

### 15.6 RegressionRisk
Defined in Section 13.

### 15.7 Forecast
Defined in Section 12.

### 15.8 ReviewSchedule
Defined in Section 11.

### 15.9 AdaptiveDifficultyRecommendation
Defined in Section 14.

## 16. Entity Relationships

```mermaid
classDiagram
  DevelopmentSnapshot --> DevelopmentGraph
  DevelopmentGraph "1" --> "many" SkillNode
  DevelopmentGraph "1" --> "many" SkillEdge
  SkillNode --> ReadinessAssessment
  SkillNode --> RegressionRisk
  SkillNode --> AdaptiveDifficultyRecommendation
  DevelopmentGraph --> GrowthPlan
  GrowthPlan --> ReviewSchedule
  GrowthPlan --> Forecast
```

Relationship rules:

- the Growth Brain consumes learner understanding from the Development Brain
- the Development Graph is the planning structure
- `SkillNode` states are planning views derived from evidence-aware inputs
- `GrowthPlan` is the primary downstream planning contract
- `Forecast`, `ReviewSchedule`, and `AdaptiveDifficultyRecommendation` are supporting outputs inside or alongside the plan

## 17. Public Interfaces
Interfaces only. No implementations are defined in this phase.

### 17.1 `generateGrowthPlan(childId)`
Purpose:
Build a structured developmental plan for the learner.

Input:

```yaml
childId: string
```

Output:

```yaml
GrowthPlan
```

Contract:

- must be explainable
- must use current Development Brain inputs
- must preserve uncertainty when evidence is weak

### 17.2 `estimateReadiness(childId, skillId)`
Purpose:
Return current readiness for one target skill.

Output:

```yaml
ReadinessAssessment
```

### 17.3 `recommendNextSkills(childId)`
Purpose:
Recommend near-term skill priorities.

Output:

```yaml
GrowthSkillRecommendation[]
```

Where each recommendation includes:

```yaml
skillId: string
priority: low | medium | high
readinessStatus: not_ready | emerging_readiness | ready | stretch | blocked
confidence: number
reason: string
```

### 17.4 `calculateRegressionRisk(childId, skillId?)`
Purpose:
Return one or more regression risk assessments.

Output:

```yaml
RegressionRisk[]
```

### 17.5 `updateDevelopmentGraph(childId)`
Purpose:
Rebuild or refresh the learner-specific planning graph from latest learner data.

Output:

```yaml
updated: true
graphVersion: string
updatedAt: string
```

### 17.6 `generateReviewSchedule(childId)`
Purpose:
Recommend retention and maintenance timing.

Output:

```yaml
ReviewSchedule
```

### 17.7 `forecastProgress(childId)`
Purpose:
Return bounded developmental forecasts for planning purposes.

Output:

```yaml
Forecast
```

## 18. Extension Strategy
The Growth Brain must support:

- autism
- ADHD
- Down syndrome
- speech delay
- intellectual disability
- neurotypical learners
- future educational domains

without redesigning the root planning contracts.

Design rules:

- skill domains must be extensible
- graph shapes must not assume one diagnosis model
- forecasting confidence must tolerate sparse evidence
- readiness logic must allow domain-specific scoring later
- recommendation consumers must remain decoupled from the graph internals

## 19. Implementation Guardrails For Future Phases
Future implementation must preserve these rules:

- planning remains separate from execution
- graph updates must be auditable
- weak evidence must not produce overconfident plans
- forecasts must expose uncertainty
- downstream lesson systems consume plans, not hidden heuristics
- diagnosis-specific specialization must be additive, not structural

## 20. Future Extension Points

### 20.1 Lesson Brain Integration
The Growth Brain should feed the Lesson Brain through `GrowthPlan`, not direct planner internals.

### 20.2 Domain-Specific Planning Packs
Future versions may introduce domain packs for:

- self-care
- communication
- regulation
- academics
- social interaction

without changing the core graph contracts.

### 20.3 Caregiver And Therapist Planning Views
Reporting can later show:

- current focus rationale
- blocked pathways
- maintenance burden
- regression watchlist

### 20.4 Long-Horizon Pathway Planning
The same architecture can later support:

- transition planning
- cross-setting generalization planning
- school-home therapy alignment

## 21. Open Architectural Decisions Deferred To Implementation
These choices are intentionally deferred:

- exact graph storage format
- exact scoring formulas for readiness and forecasting
- offline sync strategy
- weighting formulas across observation sources
- model retraining or heuristic update pipeline
- access control implementation

These are implementation decisions, not architecture gaps.

## 22. Definition Of Done For This Phase
This phase is complete when an engineer can implement the Growth Brain from this document without needing to infer:

- what the Growth Brain owns
- what it does not own
- how the development graph behaves
- how readiness should be modeled
- how growth plans are structured
- how mastery progression differs from teaching execution
- how forecasting and review scheduling should work
- what downstream systems are allowed to consume
