# Yimma Engineering Spec v1

## Experience Brain Engineering Specification

## Status
Engineering design only. No production code, app behavior, caregiver workflow, lesson-player behavior, proxy behavior, rendering behavior, provider adapter behavior, Knowledge Graph behavior, architecture documents, or existing engineering specifications are modified in this phase.

## 1. Purpose
This document defines how the Yimma Experience Brain should be engineered when implementation begins.

The Experience Brain is the runtime orchestration engine.

It answers:

> Given everything happening during this lesson right now, what should happen next?

It converts:

- `PerformanceBlueprint v1`

into:

- runtime decisions
- runtime intents
- session state transitions
- `SessionOutcome v1`

while continuously observing learner behavior, caregiver interaction, and system state.

The Experience Brain is the live execution layer. It does not create lessons, own Yimma’s appearance, render media, or select providers.

## 2. Dependencies

### 2.1 Required Upstream Dependencies
The Experience Brain depends on:

- `PerformanceBlueprint v1`
- `DevelopmentSnapshot v1`
- `SessionOutcome v1`
- the Knowledge Graph service for canonical ID validation only
- runtime events
- runtime policies

### 2.2 Graph Dependency Rule
The Experience Brain must never read graph files directly.

It may use the Knowledge Graph service only for:

- canonical skill or scene reference validation
- graph version compatibility checks
- future canonical ID explanation support

### 2.3 Contract Dependency Rule
The Experience Brain must integrate with upstream brains only through existing contracts:

- `DevelopmentSnapshot v1`
- `GrowthPlan v1` indirectly through upstream blueprint lineage
- `LessonBlueprint v1`
- `PerformanceBlueprint v1`

It must not access private storage or runtime internals of other brains as source-of-truth dependencies.

## 3. Core Responsibilities

### 3.1 Session Lifecycle
Manage the session from start to finish, including:

- initialization
- preparation
- greeting
- teaching progression
- pause
- resume
- recovery
- completion
- early termination

### 3.2 Runtime State Transitions
Own the canonical runtime state machine and deterministic state transitions.

### 3.3 Learner Engagement Monitoring
Estimate educational engagement from runtime signals without using opaque AI inference in v1.

### 3.4 Frustration Monitoring
Estimate learner frustration and use it to drive simplification, pause, recovery, or ending decisions.

### 3.5 Pause and Resume
Handle caregiver-initiated and system-initiated pausing while preserving enough context for safe continuation.

### 3.6 Interruption Recovery
Recover gracefully from app, device, network, and session interruptions whenever possible.

### 3.7 Runtime Adaptations
Translate fallback paths and runtime conditions into deterministic next-action decisions.

### 3.8 Caregiver Interaction
Coordinate whether the caregiver should:

- observe
- wait
- verbally prompt
- physically support
- praise
- retry later

### 3.9 Safety Decisions
Protect the learner by simplifying, pausing, or ending the session when risk or overload signals are too strong.

### 3.10 Session Completion
Determine when the session is complete, ended early, or should produce a partial outcome.

### 3.11 Runtime Explainability
Every runtime decision must be explainable after the fact.

## 4. Runtime State Machine

### 4.1 Canonical States
The Experience Brain must use the following minimum states:

```text
Idle
Preparing
Greeting
Teaching
WaitingForLearner
Assessing
Reinforcing
Transitioning
Paused
Recovering
Completed
Ended
```

### 4.2 State Definitions
- `Idle`
  - no active session exists
- `Preparing`
  - validate contracts, policies, and runtime prerequisites
- `Greeting`
  - establish safe entry into the lesson
- `Teaching`
  - actively deliver one performance moment
- `WaitingForLearner`
  - wait for learner participation inside policy bounds
- `Assessing`
  - interpret learner outcome against blueprint criteria
- `Reinforcing`
  - deliver reinforcement when appropriate
- `Transitioning`
  - move between teaching moments or recovery branches
- `Paused`
  - temporarily halt live progression while preserving context
- `Recovering`
  - restore safe continuity after interruption or fault
- `Completed`
  - completion criteria have been satisfied and closeout is underway
- `Ended`
  - session is fully closed and outcome generation is finished or ready

### 4.3 Entry Conditions
- `Idle -> Preparing`
  - `startSession()` accepted with valid contracts
- `Preparing -> Greeting`
  - all required validations pass
- `Greeting -> Teaching`
  - greeting complete and first scene ready
- `Teaching -> WaitingForLearner`
  - a learner response is expected
- `WaitingForLearner -> Assessing`
  - learner response event, timeout event, or no-response threshold reached
- `Assessing -> Reinforcing`
  - reinforcement condition met
- `Assessing -> Transitioning`
  - reinforcement not required and next action is clear
- `Reinforcing -> Transitioning`
  - reinforcement complete
- `Transitioning -> Teaching`
  - next scene or repeated scene begins
- `Paused -> Recovering`
  - resume requested and recovery checks required
- `Recovering -> Teaching`
  - safe resume into same scene
- `Recovering -> Transitioning`
  - safe resume into adjusted flow
- `Completed -> Ended`
  - closeout complete

### 4.4 Invalid Transitions
Examples of invalid transitions:

- `Idle -> Teaching`
- `Greeting -> Assessing`
- `Paused -> Reinforcing`
- `Completed -> Teaching`
- `Ended -> WaitingForLearner`

Invalid transitions must fail validation and log auditable runtime errors.

### 4.5 Timeout Behavior
- `Preparing`
  - timeout should fail session start safely
- `WaitingForLearner`
  - timeout should route into assessment as `no_response`
- `Paused`
  - timeout may move toward ended session if resume does not occur inside policy
- `Recovering`
  - timeout should select either safe resume fallback or clean end

## 5. Runtime Event Model

### 5.1 Canonical Event Shape
Future implementations should normalize runtime events to:

```yaml
RuntimeEvent:
  eventId: string
  timestamp: string
  eventType: string
  source: learner | caregiver | system | media | provider | app
  payload: object
  severity: low | medium | high | critical
  correlationId: string | null
```

### 5.2 Required Fields
- `eventId`
- `timestamp`
- `eventType`
- `source`
- `payload`
- `severity`
- `correlationId`

### 5.3 Example Event Types
- `learner_response`
- `no_response`
- `caregiver_pause`
- `caregiver_resume`
- `timeout`
- `interruption`
- `session_resume`
- `lesson_complete`
- `provider_failure`
- `media_complete`
- `app_backgrounded`
- `device_sleep`
- `internet_loss`

### 5.4 Event Rules
- events must be append-only for runtime history
- duplicate events must be detectable
- stale events must not silently mutate current runtime state
- event sources must remain attributable

## 6. Runtime Decision Engine

### 6.1 Principle
Every runtime decision must be deterministic in v1 for the same:

- session state
- event inputs
- blueprint constraints
- runtime policies

### 6.2 Decision Types
The decision engine must support:

- wait
- repeat
- simplify
- celebrate
- transition
- caregiver_assist
- end_session

### 6.3 Wait
Question:
Should Yimma wait?

Deterministic rules should consider:

- current state is `WaitingForLearner`
- response latency relative to expected wait window
- engagement estimate
- frustration estimate
- retry count

### 6.4 Repeat
Question:
Should Yimma repeat?

Deterministic rules should consider:

- no response
- partial success
- repeated failure count
- repeat limit from timing policy

### 6.5 Simplify
Question:
Should instruction be simplified?

Deterministic rules should consider:

- frustration estimate
- repeated failures
- low engagement
- session constraints
- fallback paths

### 6.6 Celebrate
Question:
Should reinforcement occur?

Deterministic rules should consider:

- successful or partial-success assessment
- reinforcement policy
- sensory overstimulation guardrails

### 6.7 Transition
Question:
Should the next scene begin?

Deterministic rules should consider:

- assessment outcome
- transition plan
- remaining time
- session completion criteria

### 6.8 Caregiver Assist
Question:
Should caregiver assistance be requested?

Deterministic rules should consider:

- support needs
- prompt escalation rules
- caregiver participation tolerance
- safety and frustration signals

### 6.9 End Session
Question:
Should the lesson terminate?

Deterministic rules should consider:

- completion criteria reached
- critical frustration
- caregiver termination request
- unrecoverable interruption or provider failure

### 6.10 Explainability Rule
Every runtime decision must produce:

- decision type
- reasons
- source event references
- relevant policy references

## 7. Engagement Model

### 7.1 Purpose
Estimate educational engagement using deterministic runtime signals only.

### 7.2 Inputs
Use:

- response latency
- participation
- completion rate
- ignored prompts
- interaction frequency

### 7.3 Output
Return one of:

```text
very_low
low
moderate
high
very_high
```

### 7.4 Suggested Deterministic Factors
Normalize:

- latencyScore
- participationScore
- completionMomentumScore
- ignoredPromptPenalty
- interactionFrequencyScore

Suggested formula:

```text
engagementScore =
  (0.25 * latencyScore) +
  (0.25 * participationScore) +
  (0.20 * completionMomentumScore) +
  (0.15 * interactionFrequencyScore) -
  (0.15 * ignoredPromptPenalty)
```

Map:

- `very_low`: < 0.20
- `low`: >= 0.20 and < 0.40
- `moderate`: >= 0.40 and < 0.65
- `high`: >= 0.65 and < 0.85
- `very_high`: >= 0.85

No opaque AI inference is allowed for v1.

## 8. Frustration Model

### 8.1 Purpose
Estimate runtime frustration deterministically.

### 8.2 Inputs
Use:

- repeated failures
- refusals
- long inactivity
- caregiver intervention frequency
- repeated retries

### 8.3 Output
Return one of:

```text
none
low
moderate
high
critical
```

### 8.4 Suggested Deterministic Factors
Normalize:

- failurePenalty
- refusalPenalty
- inactivityPenalty
- caregiverInterventionPenalty
- retryPenalty

Suggested formula:

```text
frustrationScore =
  (0.25 * failurePenalty) +
  (0.20 * refusalPenalty) +
  (0.20 * inactivityPenalty) +
  (0.15 * caregiverInterventionPenalty) +
  (0.20 * retryPenalty)
```

Map:

- `none`: < 0.15
- `low`: >= 0.15 and < 0.35
- `moderate`: >= 0.35 and < 0.60
- `high`: >= 0.60 and < 0.80
- `critical`: >= 0.80

## 9. Recovery Model

### 9.1 Purpose
Preserve learner progress and safe continuity across interruptions.

### 9.2 Required Recovery Cases
Engineer recovery behavior for:

- application backgrounded
- phone call
- internet loss
- provider timeout
- device sleep
- lesson resume
- app restart

### 9.3 Recovery Rules
- preserve session context whenever safe
- prefer resume over full restart when continuity is still understandable to the learner
- if safety or clarity is compromised, end cleanly and generate truthful partial outcome

### 9.4 Resume Data Requirements
Persist or reconstruct enough context for:

- session ID
- current state
- current scene
- current assessment moment
- retry counts
- recent runtime events
- current engagement and frustration estimates

## 10. Caregiver Coordination

### 10.1 Supported Caregiver Actions
Engineer deterministic rules for:

- observe only
- wait
- verbal prompt
- physical support
- praise
- terminate session
- retry later

### 10.2 Coordination Rules
- caregiver support must align with `PerformanceBlueprint` intent
- escalation must remain conservative and explainable
- caregiver actions must remain attributable to source policy or fallback conditions

## 11. Runtime Policies

### 11.1 Policy Principle
Policies must be configurable and separate from hardcoded runtime transitions.

### 11.2 Required Policies
Specify engineering design for:

- timeout policy
- retry policy
- celebration policy
- pause policy
- resume policy
- transition policy
- interruption policy
- caregiver assist policy

### 11.3 Policy Shape
Future implementations should support:

```yaml
RuntimePolicy:
  policyId: string
  policyType: timeout | retry | celebration | pause | resume | transition | interruption | caregiver_assist | safety
  enabled: boolean
  rules: string[]
  numericThresholds: object
  configurable: boolean
```

## 12. Public Methods
This section defines future service interfaces only.

### 12.1 startSession()

#### Purpose
Create a session and enter lifecycle preparation.

#### Input
```yaml
sessionContext: object
contracts:
  performanceBlueprint: PerformanceBlueprint
  developmentSnapshot: DevelopmentSnapshot
```

#### Output
```yaml
SessionState
```

#### Side Effects
- creates session state
- logs lifecycle start event

#### Validation
- validate contract versions
- validate initial state is `Idle`

#### Error Handling
- reject invalid contracts
- reject duplicate active session for same session ID

### 12.2 pauseSession()

#### Purpose
Pause a session and preserve recoverable context.

#### Input
```yaml
sessionId: string
reason: string
```

#### Output
```yaml
paused: true
state: Paused
```

#### Side Effects
- stores pause event
- preserves resume context

### 12.3 resumeSession()

#### Purpose
Resume a paused or recoverable session.

#### Input
```yaml
sessionId: string
```

#### Output
```yaml
resumed: true
state: Recovering | Teaching | Transitioning
```

#### Error Handling
- fail if session is not resumable

### 12.4 processRuntimeEvent()

#### Purpose
Ingest a runtime event and update decision state.

#### Input
```yaml
sessionId: string
event: RuntimeEvent
```

#### Output
```yaml
processed: true
nextState: string
```

#### Side Effects
- appends runtime event history
- may trigger decision evaluation

### 12.5 evaluateRuntimeDecision()

#### Purpose
Compute the next runtime decision.

#### Input
```yaml
sessionId: string
```

#### Output
```yaml
RuntimeDecision
```

#### Validation
- validate current state
- validate required policy availability

### 12.6 estimateEngagement()

#### Purpose
Refresh engagement estimate.

#### Input
```yaml
sessionId: string
runtimeSignals: object
```

#### Output
```yaml
engagementLevel: very_low | low | moderate | high | very_high
score: number
```

### 12.7 estimateFrustration()

#### Purpose
Refresh frustration estimate.

#### Input
```yaml
sessionId: string
runtimeSignals: object
```

#### Output
```yaml
frustrationLevel: none | low | moderate | high | critical
score: number
```

### 12.8 determineNextAction()

#### Purpose
Return the next runtime intent for execution.

#### Input
```yaml
sessionId: string
```

#### Output
```yaml
RuntimeDecision
```

### 12.9 requestCaregiverSupport()

#### Purpose
Issue caregiver assistance request when required.

#### Input
```yaml
sessionId: string
supportMode: string
```

#### Output
```yaml
requested: true
supportMode: string
```

### 12.10 completeSession()

#### Purpose
Mark the session as completed.

#### Input
```yaml
sessionId: string
completionReason: string
```

#### Output
```yaml
completed: true
state: Completed
```

### 12.11 generateSessionOutcome()

#### Purpose
Produce `SessionOutcome v1`.

#### Input
```yaml
sessionId: string
```

#### Output
```yaml
SessionOutcome
```

#### Side Effects
- stores session history
- stores runtime decision lineage

### 12.12 explainRuntimeDecision()

#### Purpose
Return human-reviewable rationale for one runtime decision.

#### Input
```yaml
decisionId: string
```

#### Output
```yaml
RuntimeExplanation
```

## 13. Storage Strategy
This phase does not implement storage.

Future implementation should support storage for:

- runtime events
- session history
- runtime decisions
- engagement history
- frustration history
- caregiver interventions
- audit trail

### 13.1 Recommended Storage Entities
- `runtime_events`
- `session_history`
- `runtime_decisions`
- `engagement_history`
- `frustration_history`
- `caregiver_interventions`
- `runtime_audit_trail`

### 13.2 Persistence Principles
- event history should be append-only
- state snapshots may be cached for recovery
- decision history should preserve explainability lineage

## 14. Validation Rules

### 14.1 Required Validation
Future implementation must validate:

- `PerformanceBlueprint` compatibility
- contract versions
- runtime state validity
- invalid transitions
- duplicate events
- stale events
- missing payloads

### 14.2 Additional Validation Rules
- session cannot leave `Idle` without valid preparation inputs
- assessment cannot occur without current scene context
- completion cannot occur before completion or safety conditions are met

## 15. Testing Strategy
Future implementation should include tests for:

- runtime transitions
- engagement estimation
- frustration estimation
- interruption recovery
- timeout handling
- caregiver coordination
- runtime decisions
- session completion
- explainability
- audit history

### 15.1 Unit Tests
Unit tests should cover:

- state transition rules
- invalid transition rejection
- engagement scoring
- frustration scoring
- timeout and retry policies

### 15.2 Integration Tests
Integration tests should cover:

- `PerformanceBlueprint` contract compatibility
- session lifecycle progression
- recovery after interruption
- `SessionOutcome` generation for Development Brain ingestion

### 15.3 Fixture Tests
Use deterministic fixtures for:

- smooth success session
- repeated no-response session
- frustration-driven simplification
- caregiver pause and resume
- provider timeout recovery

## 16. Non-Goals
The Experience Brain must not:

- generate lessons
- modify Growth Plans
- modify Development Brain data
- render media
- select providers
- decide Yimma appearance
- generate prompts

It is a runtime orchestration layer only.

## 17. Engineering Readiness Checklist
Future implementation readiness should explicitly confirm:

- Architecture approved
- Contracts approved
- Dependencies approved
- Algorithms defined
- State machine complete
- Storage designed
- Validation rules complete
- Tests designed
- Ready for implementation

## 18. Definition Of Done
This specification is complete when another engineer can implement the Experience Brain entirely from this document without making additional runtime design, state-machine, policy, event-model, or deterministic-decision decisions.
