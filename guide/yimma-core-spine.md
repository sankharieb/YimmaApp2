# Yimma Core Spine

## Mission
Yimma exists to help children with special needs build independence, communicate more clearly, and preserve caregiver knowledge over time.

The core design question is:

> Who will look after him when I am gone?

That means Yimma cannot just be a collection of activities. It must become a trusted support system that remembers what helps a child, what a caregiver has learned, and how to guide the child safely through daily life.

## Product Spine
Yimma will be rebuilt around three primary experiences:

1. Daily routine support
2. Draw-to-animation communication
3. AI story support

Everything else must either strengthen these experiences or wait until the spine is stable.

## Product Principles
- Child-first: the child UI must be calm, consistent, and easy to predict.
- Caregiver-safe: adult controls, settings, and reports must be protected and trustworthy.
- Offline-capable: core support should work without network access whenever possible.
- Explainable AI: generated content should be reviewable, bounded, and aligned to child goals.
- Continuity over novelty: preserve caregiver knowledge, progress, and preferences over time.
- Measurable support: track outcomes like independence, prompts needed, and communication attempts.

## Shared Foundation
All three pillars must use the same shared system for:

- Child profile
- Caregiver settings and permissions
- Session logs
- Progress snapshots
- Safety rules
- Content personalization
- Storage and export

This shared foundation is more important than adding new screens.

## Pillar 1: Daily Routine Support
Purpose:
Help the child complete everyday tasks with increasing independence.

Must include:
- predictable routine list
- step-by-step task player
- caregiver-configured steps
- prompt levels
- progress tracking
- offline support

Success signals:
- fewer prompts needed over time
- more steps completed independently
- stronger routine consistency across days

## Pillar 2: Draw-to-Animation Communication
Purpose:
Give the child a nonverbal or low-pressure way to communicate through drawing.

Must include:
- stable, large drawing surface
- simple color and brush controls
- saveable communication artifacts
- safe interpretation pipeline
- caregiver review of what was created
- ability to connect drawings to stories or emotions

Success signals:
- more frequent communication attempts
- more drawings saved as meaningful artifacts
- clearer caregiver understanding of child expression

## Pillar 3: AI Story Support
Purpose:
Turn goals, drawings, and routines into supportive stories that teach, soothe, and reinforce learning.

Must include:
- caregiver-adjustable tone and goals
- child-safe generation rules
- reusable story plans
- ties to routines, emotions, and drawings
- explainable personalization

Success signals:
- stories reused in real routines
- stronger engagement during transitions
- improved comprehension of target skills or concepts

## Shared Screen Map
This is the intended product shape:

- Home: simple child entry point into the three pillars
- Routines: routine list, active routine, progress
- Drawing: canvas, save, animation, caregiver review
- Stories: story library, story player, adaptive story plans
- Caregiver: child profile, routine builder, story goals, communication review, reports

## Shared Data Contracts
The rebuild should standardize around these entities:

- `YimmaChildProfile`
- `YimmaRoutine`
- `YimmaRoutineStep`
- `YimmaRoutineSession`
- `YimmaCommunicationArtifact`
- `YimmaStoryPlan`
- `YimmaStorySession`
- `YimmaProgressSnapshot`
- `YimmaCaregiverSettings`

## Build Order
Phase 1:
- define shared models
- define caregiver-safe boundaries
- define storage ownership and naming

Phase 2:
- rebuild Daily Routine Support as the first gold-standard flow
- align current careplan/routine/session data into the shared model

Phase 3:
- rebuild Draw-to-Animation Communication on top of the shared child profile and artifact model

Phase 4:
- rebuild AI Story Support so it consumes routine goals, child profile, and drawing artifacts

Phase 5:
- build caregiver reporting and handoff visibility

## Technical Guardrails
- no hardcoded production secrets or passcodes
- no feature should depend on a local LAN IP in released builds
- all child-facing AI content must pass through a safety layer
- every primary flow should have an offline fallback
- every core flow should have tests or evaluation checks

## Immediate Next Step
Start with Daily Routine Support.

Why first:
- it is the most frequent and practical support loop
- it gives us the first real progress model
- it creates the base that stories and drawings can reinforce later

The first implementation milestone should be:

1. normalize child profile and routine models
2. define routine session/progress tracking
3. map current `careplan`, `routinesStore`, and `sessionLogs` into one routine spine
4. rebuild the child daily flow around that spine
