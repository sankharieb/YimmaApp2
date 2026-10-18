# Yimma Engineering Spec v1

## Render Brain Engineering Specification

## Status
Engineering design only. No production code, app behavior, caregiver workflows, lesson player behavior, proxy behavior, existing rendering behavior, provider adapter behavior, Knowledge Graph behavior, architecture documents, or existing engineering documents are modified in this phase.

## 1. Purpose
This document defines how the Yimma Render Brain should be engineered when implementation begins.

The Render Brain is the final provider-independent media production layer.

It answers:

> How should this approved Yimma performance be produced as media using available rendering capabilities?

The Render Brain converts:

- `DirectionBlueprint v1`
- `CharacterPerformance v1`
- Character Bible constraints
- optional runtime media constraints

into:

- `RenderRequest v1`
- `RenderPlan v1`
- `MediaAssetRecord v1`
- `QualityReport v1`

The Render Brain is pure infrastructure.

It does not own:

- education
- learner state
- Yimma identity
- runtime orchestration

## 2. Dependencies

### 2.1 Required Upstream Dependencies
The Render Brain depends on:

- `DirectionBlueprint v1`
- `CharacterPerformance v1`
- Character Bible constraints
- `RenderRequest v1` contract definition
- Provider Adapter capability registry
- media quality rules
- safety constraints

### 2.2 Contract Dependency Rule
The Render Brain must consume approved upstream contracts only.

It must never consume raw upstream implementation objects.

### 2.3 Upstream Boundary Rule
The Render Brain must never consume raw `LessonBlueprint v1` or `GrowthPlan v1` directly.

It only receives already-approved direction and character performance.

### 2.4 Hard Boundary Rules
The Render Brain must never:

- own educational decisions
- mutate Development Brain state
- mutate Growth Brain state
- own Yimma identity
- decide character behavior
- manage runtime session state
- directly call provider APIs from core logic
- store provider secrets

## 3. Core Responsibilities

### 3.1 Media Type Selection
Choose the appropriate media type for the requested Yimma performance and current capability set.

### 3.2 Provider Capability Matching
Match provider-neutral render requirements against available provider capabilities.

### 3.3 Render Request Generation
Produce a provider-neutral `RenderRequest v1`.

### 3.4 Render Plan Generation
Produce a deterministic `RenderPlan v1` that can guide provider routing and quality validation.

### 3.5 Asset Normalization
Normalize provider execution results into stable platform asset records.

### 3.6 Quality Validation
Validate media output against character, direction, sensory, accessibility, and provenance requirements.

### 3.7 Fallback Strategy
Select deterministic fallback behavior when a render path cannot safely succeed.

### 3.8 Provider Adapter Routing
Route `RenderRequest v1` to a provider adapter by capability fit, not by hardcoded provider logic.

### 3.9 Output Metadata
Produce stable output metadata that downstream systems can consume without provider coupling.

### 3.10 Provenance Tracking
Track how an asset was requested, produced, validated, and normalized.

### 3.11 Explainability
Every media-production decision must be explainable in terms of requirements, capabilities, constraints, and quality rules.

## 4. Provider Independence

### 4.1 Core Principle
The Render Brain must not hardcode provider behavior into core logic.

Providers are adapters.

### 4.2 Capability-First Reasoning
The Render Brain must reason over capabilities rather than provider names.

Examples of future adapters may include:

- OpenAI
- Leonardo
- Runway
- Sora
- Kling
- Blender
- future internal or external providers

These names must not shape the core Render Brain logic.

### 4.3 Example Capability Model
The Render Brain should reason over a capability model such as:

```yaml
providerCapability:
  supportsImage: boolean
  supportsVideo: boolean
  supportsAnimation: boolean
  supportsReferenceImage: boolean
  supportsCharacterConsistency: boolean
  supportsAudio: boolean
  maxDurationSeconds: number | null
  supportedAspectRatios: string[]
  supportedStyles: string[]
  safetyLimits: object
```

### 4.4 Provider Boundary Rule
The core Render Brain may inspect capability metadata, but it may not construct provider-specific payloads.

That responsibility belongs to the Provider Adapter layer only.

## 5. Media Type Selection Engine

### 5.1 Purpose
Choose the safest and most appropriate media output form for the requested educational moment.

### 5.2 Inputs
Use:

- `DirectionBlueprint v1`
- `CharacterPerformance v1`
- lesson or media constraints
- available provider capabilities
- sensory safety constraints

### 5.3 Output
Return:

```text
MediaTypeDecision
```

### 5.4 Supported Media Type Categories
The v1 design should support deterministic selection among:

- static image
- image sequence
- animation
- video
- audio
- multimodal lesson asset

### 5.5 Deterministic Rules
- if the educational moment requires only one stable instructional frame, prefer `static image`
- if the educational moment depends on staged temporal modeling but not full motion continuity, prefer `image sequence`
- if repeated or simplified movement is required, prefer `animation`
- if richer motion continuity and duration are required, prefer `video`
- if visual delivery is not required but speech delivery is required, prefer `audio`
- if multiple channels are required by the lesson contract, prefer `multimodal lesson asset`

### 5.6 Safety Rule
If multiple media types are feasible, prefer the simpler and safer media type first.

## 6. Provider Capability Matching Engine

### 6.1 Purpose
Match render requirements against available provider-neutral capability records.

### 6.2 Inputs
Use:

- selected media type
- output requirements
- quality requirements
- sensory safety constraints
- provider capability registry

### 6.3 Output
Return:

```text
ProviderCapabilityMatch
```

### 6.4 Required Fields
The capability match should define:

- `requiredCapabilities`
- `optionalCapabilities`
- `matchedProviderAdapterIds`
- `excludedProviderAdapterIds`
- `exclusionReasons`
- `matchConfidence`
- `matchReason`

### 6.5 Deterministic Rules
- required capabilities must be satisfied before a provider can be considered
- providers missing safety-critical capabilities must be excluded
- providers missing optional enhancements may still be considered if safety and completeness remain intact
- matching must prefer the smallest capability set that safely fulfills the request

## 7. RenderPlan v1

### 7.1 Purpose
`RenderPlan v1` is the deterministic provider-neutral plan for how the media should be produced.

### 7.2 Required Fields
The contract should include:

```yaml
renderPlanId: string
directionBlueprintId: string
characterPerformanceId: string
characterBibleVersion: string
selectedMediaType: string
capabilityRequirements: object
providerSelectionCriteria: object
renderSteps: object[]
qualityChecks: object[]
fallbackPlan: object
provenancePlan: object
explanation: object
```

### 7.3 Rules
- no provider-specific request syntax
- no provider names in core fields unless wrapped as adapter registry references
- no educational decision fields
- no child-profile mutation fields

## 8. RenderRequest v1

### 8.1 Purpose
`RenderRequest v1` is the provider-neutral production request produced by the Render Brain and consumed by a Provider Adapter.

### 8.2 Required Fields
The contract should include:

```yaml
renderRequestId: string
renderPlanId: string
mediaType: string
sceneDirection: object
characterPerformance: object
characterIdentityConstraints: object
sensorySafetyConstraints: object
outputRequirements: object
qualityRequirements: object
provenanceMetadata: object
```

### 8.3 Rules
- no raw provider prompts in core contract
- no provider payload fields
- no secret-bearing fields
- no direct API request syntax
- no provider-specific tuning parameters in the core contract

## 9. Provider Adapter Boundary

### 9.1 Boundary Definition
The boundary is:

```text
Render Brain -> RenderRequest v1 -> Provider Adapter -> ProviderExecutionResult
```

### 9.2 Allowed Responsibilities
The Render Brain may:

- produce `RenderRequest v1`
- select capability requirements
- choose provider routing criteria
- define quality validation expectations
- define fallback behavior

### 9.3 Forbidden Responsibilities
The Render Brain must not contain:

- OpenAI payloads
- Leonardo payloads
- Runway payloads
- Sora payloads
- Kling payloads
- provider-specific prompts

### 9.4 Adapter Responsibility
The Provider Adapter is the only layer allowed to create provider-specific payloads.

## 10. Render Pipeline Model

### 10.1 Deterministic Pipeline Stages
The Render Brain should be engineered as ordered deterministic stages:

1. validate upstream contracts
2. select media type
3. derive capability requirements
4. match provider capabilities
5. generate `RenderPlan v1`
6. generate `RenderRequest v1`
7. route to provider adapter
8. normalize provider result
9. validate quality
10. create `MediaAssetRecord v1`
11. create `QualityReport v1`
12. apply fallback strategy if needed

### 10.2 Explainability Rule
Each stage should produce explainable decision artifacts suitable for audits and debugging.

## 11. Asset Normalization Engine

### 11.1 Purpose
Normalize provider execution results into stable platform-friendly records and asset references.

### 11.2 Inputs
Use:

- `ProviderExecutionResult`
- `RenderPlan v1`
- `RenderRequest v1`
- provenance plan

### 11.3 Output
Return:

```text
NormalizedRenderResult
```

### 11.4 Deterministic Rules
- output normalization must preserve original provenance linkage
- normalized assets must use consistent format and metadata fields regardless of provider source
- incomplete results must be represented explicitly rather than inferred

## 12. Quality Validation Engine

### 12.1 Purpose
Validate whether a produced media asset satisfies Yimma platform requirements.

### 12.2 Quality Validation Categories
The Render Brain should evaluate:

- character identity compliance
- direction compliance
- sensory safety compliance
- media completeness
- artifact detection
- output format validity
- accessibility compliance
- provenance completeness

### 12.3 Output
Return:

```text
QualityReport v1
```

### 12.4 Suggested Required Fields
`QualityReport v1` should include:

```yaml
qualityReportId: string
renderPlanId: string
renderRequestId: string
assetId: string | null
status: passed | failed | manual_review
categoryResults:
  characterIdentityCompliance: object
  directionCompliance: object
  sensorySafetyCompliance: object
  mediaCompleteness: object
  artifactDetection: object
  outputFormatValidity: object
  accessibilityCompliance: object
  provenanceCompleteness: object
flags: string[]
explanation: object
generatedAt: string
```

### 12.5 Deterministic Rules
- failed safety checks should fail the quality report
- missing provenance should not silently pass
- incomplete media should not be promoted as successful output
- manual review should be used when safety is intact but confidence is insufficient

## 13. Fallback Strategy Engine

### 13.1 Purpose
Define deterministic recovery behavior when render execution or validation cannot safely succeed.

### 13.2 Trigger Conditions
Fallback must be defined for:

- provider unavailable
- provider timeout
- quality validation failed
- identity validation failed
- unsupported capability
- safety violation
- partial render success

### 13.3 Fallback Options
Possible options include:

- retry same provider
- select alternate provider
- reduce media complexity
- return manual review required
- produce lower-fidelity safe fallback

### 13.4 Deterministic Rules
- safety violations should not auto-fallback into less safe modes
- simpler media types may be chosen when higher-complexity output repeatedly fails
- alternate providers may be considered only if capability and safety requirements still match
- repeated failures should surface explainable manual review status

## 14. Provenance Tracking

### 14.1 Purpose
Track the origin, transformation, validation, and routing history of every produced media artifact.

### 14.2 Required Coverage
Provenance should include:

- upstream contract identifiers
- render plan identifier
- render request identifier
- provider adapter identifier
- normalization status
- quality report linkage
- fallback history
- retry history

### 14.3 Rule
Every produced asset must remain traceable back to the exact `DirectionBlueprint v1` and `CharacterPerformance v1` that produced it.

## 15. MediaAssetRecord v1

### 15.1 Purpose
Represent the normalized asset output record that downstream systems can consume safely.

### 15.2 Required Fields
The contract should include:

```yaml
assetId: string
renderPlanId: string
renderRequestId: string
providerAdapterId: string
mediaType: string
uri: string
format: string
duration: number | null
dimensions: object | null
qualityReportId: string | null
provenance: object
createdAt: string
status: pending | generated | validated | failed | manual_review
```

### 15.3 Rules
- asset records must remain provider-neutral in shape
- provider provenance may be referenced through adapter metadata, not embedded as raw provider payloads
- failed assets must remain representable for audit and retry history

## 16. Public Methods

### 16.1 Future Public Interfaces
The Render Brain should expose future interfaces such as:

```text
generateRenderPlan()
generateRenderRequest()
selectMediaType()
matchProviderCapabilities()
routeToProviderAdapter()
normalizeProviderResult()
validateMediaQuality()
generateFallbackPlan()
createMediaAssetRecord()
explainRenderDecision()
```

### 16.2 Interface Requirements
For each interface, the implementation spec should define:

- input
- output
- validation
- errors
- side effects

### 16.3 Method Intent
- `generateRenderPlan()` creates `RenderPlan v1`
- `generateRenderRequest()` creates `RenderRequest v1`
- `selectMediaType()` returns `MediaTypeDecision`
- `matchProviderCapabilities()` returns provider-neutral capability matches
- `routeToProviderAdapter()` selects an adapter boundary target
- `normalizeProviderResult()` converts provider execution output into normalized platform result form
- `validateMediaQuality()` produces `QualityReport v1`
- `generateFallbackPlan()` produces deterministic fallback strategy outputs
- `createMediaAssetRecord()` produces `MediaAssetRecord v1`
- `explainRenderDecision()` returns human-readable production rationale

## 17. Storage Strategy

### 17.1 This Phase
No storage implementation is included in this phase.

### 17.2 Future Storage Needs
Future storage may include:

- render plans
- render requests
- provider execution results
- media asset records
- quality reports
- provenance logs
- retry history
- fallback history

### 17.3 Storage Rules
Storage should preserve:

- contract versions
- upstream dependency identifiers
- adapter routing history
- quality result traceability
- provenance continuity

## 18. Validation Rules

### 18.1 Validate
The Render Brain implementation must validate:

- `DirectionBlueprint v1` compatibility
- `CharacterPerformance v1` compatibility
- Character Bible version compatibility
- provider-independent request shape
- sensory safety constraints are present
- output requirements are present
- no educational decision fields are present in core output
- no child-profile mutation fields are present
- no provider-specific fields appear in `RenderPlan v1` or `RenderRequest v1` core contracts

### 18.2 Forbidden Core Terms
The following terms are forbidden in core Render Brain contracts:

```text
openai
leonardo
runway
sora
kling
gpt
prompt
provider_payload
api_key
```

Provider names are allowed only inside provider adapter documentation, not core Render Brain contracts.

### 18.3 Reject
The Render Brain must reject:

- provider-specific request syntax in core contracts
- direct prompt-generation behavior
- secret-bearing fields
- educational ownership leakage
- character-behavior ownership leakage

## 19. Testing Strategy

### 19.1 Future Tests
Future test coverage must include:

- media type selection
- provider capability matching
- `RenderPlan v1` generation
- `RenderRequest v1` validation
- provider contamination rejection
- quality validation
- fallback selection
- `MediaAssetRecord v1` creation
- provenance tracking
- explainability

### 19.2 Determinism Tests
Tests should confirm that identical valid inputs produce materially identical core render decisions.

### 19.3 Boundary Tests
Tests should cover:

- incompatible upstream contract versions
- missing required output requirements
- forbidden provider-specific contamination
- invalid capability registry entries
- invalid fallback transitions

## 20. Non-Goals

The Render Brain must not:

- generate lessons
- decide what to teach
- mutate Development Brain
- mutate Growth Brain
- own Yimma identity
- decide character behavior
- manage runtime session state
- directly call provider APIs from core logic
- store provider secrets

## 21. Engineering Readiness Checklist

The Render Brain is ready for implementation when:

- architecture is approved
- contracts are approved
- dependencies are approved
- provider boundary is defined
- capability model is defined
- `RenderPlan v1` is defined
- `RenderRequest v1` is defined
- quality validation is defined
- fallback strategy is defined
- storage is designed
- validation rules are complete
- tests are designed
- implementation can proceed without further architecture decisions

## 22. Implementation Notes

### 22.1 Infrastructure Ownership
The Render Brain is an infrastructure subsystem, not an educational or identity subsystem.

### 22.2 Provider Adapter Discipline
All provider-specific translation must happen after the Render Brain boundary.

### 22.3 Provenance Discipline
Every output asset must remain traceable, explainable, and auditable across render planning, request generation, provider execution, normalization, quality validation, and fallback handling.
