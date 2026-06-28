# Yimma Architecture v1.0

## Phase 5: Experience Brain Foundation

## Status
Architecture only. No production code, app behavior, caregiver workflow, lesson-player behavior, proxy behavior, rendering behavior, or changes to existing architecture specifications are defined in this phase.

## 1. Mission
Design the permanent architecture for the Experience Brain.

The Experience Brain is Yimma's runtime orchestration engine.

It manages the live educational session and continuously observes the learner, caregiver, lesson state, and system state in order to determine what should happen next.

It answers one question:

> Given everything happening right now, what should happen next?

## 2. Vision
The Experience Brain does not create lessons, own Yimma, or render media.

It manages the learning experience in real time.

Its role is to:

- start sessions safely
- move through teaching moments
- wait and assess at the right time
- coordinate caregiver assistance
- recover from interruptions
- terminate or simplify when safety requires it
- produce a structured `SessionOutcome`

The Experience Brain is the live runtime execution layer that turns a planned experience into a real learner session.

## 3. Non-Goals
The Experience Brain does not:

- generate lessons
- change developmental goals
- own Yimma's appearance
- generate prompts for providers
- render media
- change the Knowledge Graph
- replace Development Brain learner modeling
- replace Growth Brain planning

It orchestrates execution only.

## 4. Inputs
The Experience Brain consumes structured inputs from five sources.

### 4.1 DevelopmentSnapshot v1
Provides the current learner profile and delivery-relevant support signals.

### 4.2 GrowthPlan v1
Provides current developmental recommendations and adaptive difficulty context.

### 4.3 LessonBlueprint v1
Provides the educational design for the session.

### 4.4 PerformanceBlueprint v1
Provides ordered teaching-performance intent, pacing hints, transitions, and fallback paths.

### 4.5 Session Events
Examples:

- learner responded
- learner ignored prompt
- caregiver interrupted
- timeout occurred
- internet disconnected
- lesson resumed
- therapist joined
- animation completed

### 4.6 Runtime Signals
Examples:

- elapsed time
- retry count
- current scene
- current assessment moment
- engagement estimate
- frustration estimate
- session state

## 5. Core Responsibilities

### 5.1 Session Lifecycle
Manage the complete lifecycle of a session, including:

- lesson start
- warm welcome
- lesson progress
- pause
- resume
- interruption
- completion
- early exit

### 5.2 Runtime State Machine
Own the canonical runtime states and transition rules.

### 5.3 Adaptive Runtime Decisions
Determine runtime decisions such as:

- wait longer
- continue
- repeat
- simplify
- prompt caregiver
- skip
- end lesson
- celebrate
- review previous step

### 5.4 Engagement Monitoring
Track educational engagement estimates such as:

- attention estimate
- participation
- response latency
- completion rate
- frustration estimate
- recovery success

The Experience Brain estimates educational engagement only. It does not diagnose.

### 5.5 Caregiver Coordination
Determine:

- when caregiver should assist
- when caregiver should observe
- when caregiver should wait
- when caregiver should reinforce

### 5.6 Session Recovery
Handle:

- interruptions
- app backgrounding
- phone calls
- internet loss
- lesson restart
- device rotation
- provider timeout

The learner should experience graceful recovery whenever possible.

### 5.7 Safety
Monitor:

- excessive frustration
- excessive repetition
- caregiver override
- emergency exit
- sensory overload indicators

The Experience Brain may terminate or simplify sessions when needed for learner safety and dignity.

## 6. Runtime State Machine

### 6.1 Canonical States

```text
Idle
↓
Preparing
↓
Greeting
↓
Teaching
↓
WaitingForLearner
↓
Assessing
↓
Reinforcing
↓
Transitioning
↓
Paused
↓
Completed
↓
Ended
```

### 6.2 State Meanings

- `Idle`: no active session
- `Preparing`: validating contracts, context, and runtime readiness
- `Greeting`: welcoming learner and establishing session entry
- `Teaching`: actively delivering the instructional moment
- `WaitingForLearner`: waiting for learner response within a policy window
- `Assessing`: interpreting the observed learner outcome against assessment criteria
- `Reinforcing`: delivering reinforcement after a meaningful outcome
- `Transitioning`: moving between teaching moments
- `Paused`: session is paused due to runtime condition or human control
- `Completed`: instructional completion condition has been reached
- `Ended`: session is fully closed and outcome generation may occur

### 6.3 State Transition Rules

- `Idle -> Preparing` when `startSession()` is accepted
- `Preparing -> Greeting` when required contracts and runtime conditions validate
- `Greeting -> Teaching` when session entry is complete
- `Teaching -> WaitingForLearner` when a learner response is expected
- `WaitingForLearner -> Assessing` when a response or timeout event occurs
- `Assessing -> Reinforcing` when reinforcement is appropriate
- `Assessing -> Transitioning` when the lesson should move on without reinforcement
- `Reinforcing -> Transitioning` after reinforcement completes
- `Transitioning -> Teaching` when next scene begins
- any active state -> `Paused` when pause conditions trigger
- `Paused -> Teaching` or `Paused -> Transitioning` on successful resume
- active state -> `Completed` when completion criteria are met
- `Completed -> Ended` after session closeout
- any active state -> `Ended` on unrecoverable stop or emergency exit

## 7. Session Lifecycle

### 7.1 Lifecycle Phases

1. session initialization
2. readiness validation
3. greeting and orientation
4. teaching loop
5. assessment and reinforcement loop
6. transition loop
7. pause or interruption handling as needed
8. completion or early exit
9. outcome generation

### 7.2 Lifecycle Rules

- a session must not begin teaching before required contracts validate
- a paused session must preserve enough context for safe recovery
- completion and ending must be distinct so outcome generation is deterministic

## 8. Runtime Policies
The Experience Brain owns provider-independent runtime policies.

Examples:

```yaml
waitPolicy:
retryPolicy:
transitionPolicy:
pausePolicy:
resumePolicy:
celebrationPolicy:
timeoutPolicy:
caregiverAssistPolicy:
```

### 8.1 Wait Policy
Defines:

- how long to wait
- when to shorten or lengthen waiting
- when to convert waiting into assessment or caregiver support

### 8.2 Retry Policy
Defines:

- how many retries are allowed
- when retries should become simplification or pause
- how repeat attempts affect learner burden

### 8.3 Transition Policy
Defines:

- how to move between teaching moments
- when to move forward after success, partial success, or no response

### 8.4 Pause Policy
Defines:

- when pausing is allowed automatically
- what context must be preserved during pause

### 8.5 Resume Policy
Defines:

- how a session re-enters safely after pause
- whether to repeat orientation or return directly to a step

### 8.6 Celebration Policy
Defines:

- when celebration is appropriate
- celebration intensity
- when to avoid overstimulation

### 8.7 Timeout Policy
Defines:

- maximum idle thresholds
- escalation after timeout

### 8.8 Caregiver Assist Policy
Defines:

- when caregiver help is requested
- which support mode is appropriate
- when caregiver should stay back

## 9. Adaptive Decision Model

### 9.1 Purpose
Determine how runtime behavior changes in response to live events and estimates.

### 9.2 Decision Types

- wait
- continue
- repeat
- simplify
- request_caregiver_support
- skip
- celebrate
- pause
- end_session
- review_previous_step

### 9.3 RuntimeDecision Contract

```yaml
RuntimeDecision:
  id: string
  sessionId: string
  sceneId: string | null
  decisionType: wait | continue | repeat | simplify | request_caregiver_support | skip | celebrate | pause | end_session | review_previous_step
  reason: string[]
  basedOn:
    runtimeEvents: string[]
    snapshotFields: string[]
    blueprintFields: string[]
    policyIds: string[]
  decidedAt: string
```

### 9.4 Decision Rules

- decisions must be explainable
- decisions should be deterministic where possible for the same state and policy inputs
- safety and learner dignity override throughput

## 10. Engagement Model

### 10.1 Purpose
Estimate session engagement in service of runtime teaching decisions.

### 10.2 EngagementEstimate Contract

```yaml
EngagementEstimate:
  sessionId: string
  estimatedAttentionLevel: low | medium | high | variable
  participationLevel: low | medium | high | variable
  responseLatencyBand: short | moderate | long | unknown
  completionMomentum: low | medium | high | variable
  confidence: number
  calculatedAt: string
```

### 10.3 FrustrationEstimate Contract

```yaml
FrustrationEstimate:
  sessionId: string
  level: low | medium | high | unknown
  indicators: string[]
  recoveryLikelihood: low | medium | high | unknown
  confidence: number
  calculatedAt: string
```

### 10.4 Engagement Rules

- estimates are educationally functional, not clinical
- estimates should inform wait, retry, simplify, and pause decisions

## 11. Caregiver Coordination

### 11.1 Purpose
Coordinate caregiver involvement during runtime.

### 11.2 Caregiver Coordination Questions
The Experience Brain must decide:

- when the caregiver should assist
- when the caregiver should observe
- when the caregiver should wait
- when the caregiver should reinforce

### 11.3 Caregiver Support Modes
Examples:

- observe_only
- verbal_prompt
- gestural_prompt
- physical_support
- reinforcement_support
- comfort_support

### 11.4 Coordination Rules

- caregiver support should align with Performance Blueprint intent
- support escalation should remain explainable
- avoid unnecessary caregiver interruption when learner success is still plausible

## 12. Recovery Model

### 12.1 Purpose
Preserve continuity and calm when the session is disrupted.

### 12.2 Recovery Events

- app backgrounded
- phone call
- internet lost
- provider timeout
- lesson resumed
- device rotated
- therapist joined

### 12.3 Recovery Rules

- preserve session context when safe
- prefer graceful resume over full restart when possible
- avoid disorienting the learner with abrupt state loss
- if resume is unsafe, end cleanly and generate a truthful outcome

## 13. Safety Model

### 13.1 Purpose
Protect the learner and maintain instructional dignity during runtime.

### 13.2 Safety Triggers

- excessive frustration
- excessive repetition
- caregiver override
- emergency exit
- sensory overload indicators

### 13.3 Safety Rules

- safety may terminate or simplify the session
- safety actions must be explainable
- learner dignity outranks completion pressure
- repeated non-response should not automatically force repeated prompts forever

## 14. Output Contracts
The Experience Brain produces:

- `SessionOutcome v1`
- runtime intents such as:
  - play scene
  - pause
  - repeat
  - transition
  - celebrate
  - request caregiver assistance
  - end lesson

These are runtime intents, not rendering commands.

### 14.1 SessionOutcome Alignment
The `SessionOutcome v1` produced by Experience Brain must remain aligned with the platform contract specification so Development Brain can ingest it without runtime-specific coupling.

## 15. Explainability

### 15.1 Purpose
Every runtime decision must be explainable.

The Experience Brain must answer:

- why did Yimma wait
- why did Yimma repeat
- why did Yimma celebrate
- why was the lesson paused
- why was caregiver assistance requested

### 15.2 Source Attribution
Runtime explanations must reference:

- DevelopmentSnapshot
- LessonBlueprint
- PerformanceBlueprint
- runtime events

### 15.3 RuntimeExplanation Contract

```yaml
RuntimeExplanation:
  sessionId: string
  decisionId: string
  explanation: string[]
  sourceReferences:
    developmentSnapshotFields: string[]
    lessonBlueprintFields: string[]
    performanceBlueprintFields: string[]
    runtimeEventIds: string[]
    policyIds: string[]
```

## 16. Public Interfaces
Interfaces only. No implementation is defined in this phase.

### 16.1 `startSession()`
Purpose:
Create a new session and enter the runtime lifecycle.

### 16.2 `resumeSession()`
Purpose:
Safely resume a paused or interrupted session.

### 16.3 `pauseSession()`
Purpose:
Pause a session while preserving recoverable context.

### 16.4 `processRuntimeEvent()`
Purpose:
Ingest one runtime event and update decision state.

### 16.5 `evaluateRuntimeDecision()`
Purpose:
Compute the next runtime decision from state, events, and policy.

### 16.6 `updateEngagementEstimate()`
Purpose:
Refresh engagement and frustration estimates.

### 16.7 `determineNextAction()`
Purpose:
Return the next runtime intent for execution.

### 16.8 `requestCaregiverSupport()`
Purpose:
Issue caregiver-assistance intent when policy and state require it.

### 16.9 `completeSession()`
Purpose:
Mark the session as completed and enter outcome generation.

### 16.10 `generateSessionOutcome()`
Purpose:
Produce `SessionOutcome v1` from the finished session.

### 16.11 `explainRuntimeDecision()`
Purpose:
Return human-reviewable rationale for a decision.

## 17. Core Data Model
This phase defines structure and contracts only. No runtime implementation is defined here.

### 17.1 SessionState

```yaml
SessionState:
  sessionId: string
  state: Idle | Preparing | Greeting | Teaching | WaitingForLearner | Assessing | Reinforcing | Transitioning | Paused | Completed | Ended
  currentSceneId: string | null
  currentAssessmentId: string | null
  retryCount: number
  elapsedSeconds: number
  lastUpdatedAt: string
```

### 17.2 RuntimeEvent

```yaml
RuntimeEvent:
  id: string
  sessionId: string
  eventType: learner_response | learner_no_response | caregiver_interrupt | timeout | internet_disconnected | session_resumed | therapist_joined | animation_completed | app_backgrounded | provider_timeout
  sceneId: string | null
  occurredAt: string
  metadata: object
```

### 17.3 RuntimeDecision
Defined in Section 9.

### 17.4 RuntimePolicy

```yaml
RuntimePolicy:
  policyId: string
  policyType: wait | retry | transition | pause | resume | celebration | timeout | caregiver_assist | safety
  rules: string[]
  configurable: boolean
```

### 17.5 EngagementEstimate
Defined in Section 10.

### 17.6 FrustrationEstimate
Defined in Section 10.

### 17.7 SessionContext

```yaml
SessionContext:
  sessionId: string
  childId: string
  lessonId: string
  performanceId: string
  caregiverAvailable: boolean
  therapistPresent: boolean
  runtimeConstraints: string[]
```

### 17.8 SessionOutcome
Defined by platform contract and produced here.

### 17.9 RuntimeExplanation
Defined in Section 15.

## 18. Information Flow

```mermaid
flowchart TD
  A["PerformanceBlueprint"] --> B["Experience Brain"]
  B --> C["Character Brain"]
  C --> D["Render Brain"]
  D --> E["Learner"]
  E --> F["Runtime Events"]
  F --> B
  B --> G["SessionOutcome"]
  G --> H["Development Brain"]
```

Narrative flow:

Performance Blueprint  
↓  
Experience Brain  
↓  
Character Brain  
↓  
Render Brain  
↓  
Learner  
↓  
Runtime Events  
↓  
Experience Brain  
↓  
SessionOutcome  
↓  
Development Brain

## 19. Extension Strategy
The Experience Brain must support future capabilities such as:

- multiplayer learning
- therapist co-pilot
- remote caregiver
- classroom mode
- voice-only lessons
- AR/VR lessons
- robotics integration
- offline mode

without redesigning the runtime orchestration foundation.

Extension rules:

- new runtime events should be additive where possible
- core state machine stability should be preserved
- policy expansion should not require rewriting the contract spine

## 20. Design Principles
The Experience Brain must be:

- event-driven
- explainable
- provider-independent
- interruption-tolerant
- safety-first
- adaptive
- deterministic where possible
- extensible

## 21. Implementation Guardrails

- keep runtime orchestration separate from lesson design
- keep runtime orchestration separate from rendering implementation
- keep runtime intent separate from rendering commands
- preserve safety-first behavior under interruption and uncertainty
- ensure all session decisions can be explained after the fact
- keep `SessionOutcome` aligned to the platform contract

## 22. Open Decisions Deferred To Implementation
These are intentionally deferred:

- exact event bus implementation
- persistence of live session state
- offline queue behavior
- concurrency handling for multiplayer or therapist join
- analytics implementation details

These are implementation choices, not architecture omissions.

## 23. Definition Of Done
This phase is complete when another engineer can implement the Experience Brain solely from this specification without inferring missing runtime behavior.

This document becomes the Experience Brain chapter of Yimma Architecture v1.0.

## 24. Success Criteria

- complete runtime state machine defined
- session lifecycle fully specified
- runtime decisions are explainable
- safety policies documented
- caregiver coordination defined
- recovery behavior documented
- `SessionOutcome` contract aligns with Development Brain
- no production code introduced
- integrates cleanly with every existing architecture chapter
