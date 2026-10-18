# Yimma Engineering Spec v1

## Knowledge Graph Engineering Specification

## Status
Engineering design only. No production code, app behavior, caregiver flow, lesson-player behavior, proxy behavior, rendering behavior, or existing architecture specifications are modified in this phase.

## 1. Purpose
This document defines how the Yimma Knowledge Graph should be engineered when implementation begins.

The Knowledge Graph is the canonical source for Yimma concepts such as:

- skills
- domains
- prerequisites
- teaching strategies
- scene templates
- character actions
- assessments
- reinforcements
- render constraints

This spec converts the architecture into engineering decisions for:

- storage
- schema
- validation
- graph traversal
- versioning
- migrations
- indexing
- APIs
- seed data
- tests
- operational guardrails

## 2. Storage Model

### 2.1 Recommended v1 Storage
Use a file-backed graph for v1.

Recommended format:

- JSON for machine-strict validation and deterministic diffs
- YAML may be allowed later for authoring ergonomics, but JSON should remain the canonical runtime import format in v1 unless a formal dual-format pipeline is introduced

Recommended characteristics:

- graph content lives outside app components
- graph content is versioned in source control
- graph content is loaded by a dedicated graph service or loader layer
- graph content is validated before runtime consumption

### 2.2 Why File-Backed First
File-backed graph storage is preferred for v1 because it offers:

- simplicity
- auditability
- clear diffs and review in pull requests
- deterministic seed-data management
- no infrastructure dependency for initial graph correctness

### 2.3 Future Database-Backed Option
Future versions may move to:

- document store
- relational store
- graph database
- hybrid graph cache + document source

This should happen only after:

- schema stabilizes
- traversal patterns are proven
- multi-author workflows require stronger indexing or query performance

### 2.4 Migration Path
Recommended path:

1. file-backed manifest and node/edge files
2. loader and validator layer
3. graph traversal service abstraction
4. optional database mirror or source-of-truth migration later

The service interface should be stable before storage migration begins.

### 2.5 Why Not Hardcode Graph Data In App Components
Do not hardcode graph concepts in app components or isolated brains because that creates:

- duplicate skill definitions
- ID drift
- provider contamination
- difficult migrations
- broken longitudinal consistency

The graph must remain the single canonical concept layer.

## 3. Directory Structure
Recommended structure:

```text
data/knowledge-graph/
  graph-manifest.json
  domains/
    daily_living/
      personal_care/
        brush_hair.json
  nodes/
    domains/
    skills/
    strategies/
    scenes/
    character-actions/
    assessments/
    reinforcements/
    render-constraints/
    safety-constraints/
    objects/
  edges/
    requires/
    supports/
    breaks-down-into/
    generalizes-to/
    assessed-by/
    taught-by/
    rendered-with/
    performed-by-yimma-as/
    reinforced-by/
    contraindicated-by/
    adapted-for/
  aliases/
    aliases.json
  schemas/
    graph-manifest.schema.json
    graph-node.schema.json
    graph-edge.schema.json
    skill-node.schema.json
    domain-node.schema.json
    strategy-node.schema.json
    scene-template-node.schema.json
    character-action-node.schema.json
    assessment-node.schema.json
    reinforcement-node.schema.json
    render-constraint-node.schema.json
    safety-constraint-node.schema.json
```

### 3.1 Structure Rules

- `graph-manifest.json` is the entry point
- domains provide conceptual grouping
- nodes and edges remain first-class files for validation and traversal
- schemas define canonical validation contracts
- aliases remain separate from node identity

## 4. Core Schemas
The following are engineering schemas, not runtime classes.

### 4.1 GraphManifest

Required fields:

```yaml
graphVersion: string
releasedAt: string
status: draft | active | deprecated | archived
rootDomainIds: string[]
nodeFiles: string[]
edgeFiles: string[]
deprecatedNodes: string[]
migrationNotes: string[]
```

Optional fields:

- `aliasFile`
- `schemaVersion`
- `buildMetadata`

### 4.2 GraphNode

Required fields:

```yaml
id: string
nodeType: string
displayName: string
description: string
status: active | deprecated | draft
aliases: string[]
tags: string[]
metadata: object
```

Optional fields:

- `deprecationNote`
- `replacementNodeId`

### 4.3 GraphEdge

Required fields:

```yaml
id: string
fromNodeId: string
toNodeId: string
relationshipType: string
strength: low | medium | high | unknown
status: active | deprecated | draft
rationale: string
metadata: object
```

Optional fields:

- `migrationNote`
- `deprecatedAt`

### 4.4 SkillNode

Required fields:

```yaml
id: string
nodeType: skill
displayName: string
category: string
developmentalDomain: string
description: string
masteryCriteria: string[]
regressionIndicators: string[]
generalizationContexts: string[]
```

Optional fields:

- `lessonTemplateIds`
- `sceneTemplateIds`
- `assessmentIds`

### 4.5 DomainNode

Required fields:

```yaml
id: string
nodeType: domain
displayName: string
categoryPath: string[]
description: string
```

Optional fields:

- `parentDomainId`

### 4.6 StrategyNode

Required fields:

```yaml
id: string
nodeType: strategy
displayName: string
strategyType: teaching | prompting | review | assessment_support
description: string
suitableFor: string[]
cautions: string[]
```

Optional fields:

- `adaptationNotes`

### 4.7 SceneTemplateNode

Required fields:

```yaml
id: string
nodeType: scene_template
displayName: string
environmentType: string
requiredObjects: string[]
sensoryConsiderations: string[]
caregiverSafetyNotes: string[]
animationAffordances: string[]
```

Optional fields:

- `visualComplexity`
- `continuityHints`

### 4.8 CharacterActionNode

Required fields:

```yaml
id: string
nodeType: character_action
displayName: string
actionCategory: modeling | pointing | encouraging | celebrating | regulating | communicating
description: string
expressionOptions: string[]
```

Optional fields:

- `gestureHints`

### 4.9 AssessmentNode

Required fields:

```yaml
id: string
nodeType: assessment
displayName: string
assessmentType: independence | prompted | partial | refusal | generalization | maintenance
description: string
scoringHints: string[]
```

Optional fields:

- `evidenceNotes`

### 4.10 ReinforcementNode

Required fields:

```yaml
id: string
nodeType: reinforcement
displayName: string
reinforcementType: social | visual | token | sensory | activity | praise
description: string
cautions: string[]
```

Optional fields:

- `intensityHints`

### 4.11 RenderConstraintNode

Required fields:

```yaml
id: string
nodeType: render_constraint
displayName: string
mediaTypes: string[]
visualConstraints: string[]
animationConstraints: string[]
providerNotes: string[]
```

Optional fields:

- `qualityHints`

### 4.12 SafetyConstraintNode

Required fields:

```yaml
id: string
nodeType: safety_constraint
displayName: string
appliesTo: string[]
safetyNotes: string[]
contraindications: string[]
```

Optional fields:

- `severity`

## 5. Canonical ID Enforcement
All graph IDs must follow these rules:

- lowercase only
- snake_case only
- no spaces
- no provider names
- no display-copy IDs
- stable after release
- deprecated instead of deleted

### 5.1 Validator Requirements
Validation must fail when:

- uppercase letters appear
- spaces appear
- provider names appear in IDs
- display labels are reused as IDs
- an active released node is renamed instead of deprecated

### 5.2 Alias Rules

- aliases may support migration or lookup
- aliases must resolve to one canonical ID
- aliases must not replace canonical IDs in stored learner data

## 6. Relationship Validation

### 6.1 Supported Edge Types

- `requires`
- `supports`
- `breaks_down_into`
- `generalizes_to`
- `assessed_by`
- `taught_by`
- `rendered_with`
- `performed_by_yimma_as`
- `reinforced_by`
- `contraindicated_by`
- `adapted_for`

### 6.2 Validation Requirements
Validation must catch:

- missing nodes
- invalid edge types
- circular prerequisite loops
- orphaned nodes
- duplicate IDs
- deprecated node usage without migration note

### 6.3 Relationship Rules

- `requires` edges should be checked for cycles
- `breaks_down_into` edges should not create self-reference
- `rendered_with`, `taught_by`, `assessed_by`, and similar typed edges should verify allowed target node types
- deprecated edge references must remain explainable through migration metadata

## 7. Graph Traversal APIs
Future service interfaces:

### 7.1 `getNode(nodeId)`
Input:

```yaml
nodeId: string
```

Output:

```yaml
GraphNode | null
```

Errors:

- invalid ID format
- unsupported graph version

Version behavior:

- returns node from requested graph version or active version default

### 7.2 `getSkill(skillId)`
Input:

```yaml
skillId: string
```

Output:

```yaml
SkillNode | null
```

Errors:

- node exists but is not a skill

### 7.3 `getPrerequisites(skillId)`
Output:

```yaml
SkillNode[]
```

Errors:

- missing skill

Version behavior:

- traverses `requires` edges in selected graph version

### 7.4 `getSubskills(skillId)`
Output:

```yaml
GraphNode[]
```

Uses:

- `breaks_down_into`

### 7.5 `getTeachingStrategies(skillId)`
Output:

```yaml
StrategyNode[]
```

Uses:

- `taught_by`

### 7.6 `getSceneTemplates(skillId)`
Output:

```yaml
SceneTemplateNode[]
```

Uses:

- `rendered_with`

### 7.7 `getCharacterActions(skillId)`
Output:

```yaml
CharacterActionNode[]
```

Uses:

- `performed_by_yimma_as`

### 7.8 `getAssessmentMethods(skillId)`
Output:

```yaml
AssessmentNode[]
```

Uses:

- `assessed_by`

### 7.9 `resolveCanonicalId(alias)`
Output:

```yaml
canonicalId: string | null
resolutionReason: exact_id | alias_match | deprecated_alias | not_found
```

### 7.10 `validateGraph()`
Output:

```yaml
valid: boolean
errors: string[]
warnings: string[]
graphVersion: string
```

### 7.11 `getGraphVersion()`
Output:

```yaml
graphVersion: string
releasedAt: string
status: string
```

### 7.12 `listSkillsByDomain(domainId)`
Output:

```yaml
SkillNode[]
```

### 7.13 `findRelatedConcepts(nodeId)`
Output:

```yaml
related:
  - nodeId: string
    relationshipType: string
    direction: outgoing | incoming
```

## 8. Seed Domain Implementation Plan
First seed graph:

```text
daily_living.personal_care.brush_hair
```

### 8.1 Seed Nodes

- `brush_hair`
- `recognize_hairbrush`
- `pick_up_hairbrush`
- `tolerate_hair_touch`
- `find_hairbrush`
- `brush_front`
- `brush_left_side`
- `brush_right_side`
- `check_mirror`
- `celebrate_completion`
- `bathroom_mirror_counter`
- `hairbrush_object`
- `visual_modeling`
- `step_by_step_guidance`
- `prompt_fading`
- `celebration_reinforcement`
- `independent_assessment`
- `prompted_assessment`
- `partial_assessment`

### 8.2 Seed Edge Examples

- `brush_hair requires recognize_hairbrush`
- `brush_hair requires pick_up_hairbrush`
- `brush_hair requires tolerate_hair_touch`
- `brush_hair breaks_down_into find_hairbrush`
- `brush_hair breaks_down_into brush_front`
- `brush_hair breaks_down_into brush_left_side`
- `brush_hair breaks_down_into brush_right_side`
- `brush_hair breaks_down_into check_mirror`
- `brush_hair breaks_down_into celebrate_completion`
- `brush_hair taught_by visual_modeling`
- `brush_hair taught_by step_by_step_guidance`
- `brush_hair taught_by prompt_fading`
- `brush_hair assessed_by independent_assessment`
- `brush_hair assessed_by prompted_assessment`
- `brush_hair assessed_by partial_assessment`
- `brush_hair reinforced_by celebration_reinforcement`
- `brush_hair rendered_with bathroom_mirror_counter`

### 8.3 Seed Delivery Goal
The seed graph is not a full curriculum. It exists to validate:

- schema shape
- traversal APIs
- edge rules
- ID governance
- multi-brain concept reuse

## 9. Validation CLI
Specify a future CLI:

```bash
npm run validate:knowledge-graph
```

### 9.1 CLI Responsibilities
It should validate:

- schema correctness
- ID rules
- edge integrity
- graph version
- deprecated node rules
- no provider-specific contamination

### 9.2 CLI Output
Recommended output:

- pass/fail summary
- errors
- warnings
- graph version inspected
- file paths involved

## 10. Testing Strategy
Define tests for:

- graph loading
- ID validation
- prerequisite traversal
- relationship integrity
- alias resolution
- version migration
- seed domain correctness

### 10.1 Test Layers

- unit tests for schema validation
- unit tests for traversal functions
- fixture tests for seed domain
- migration tests for aliases and deprecated nodes

## 11. Versioning And Migration
Define:

- `graphVersion`
- release status
- migration notes
- deprecated nodes
- alias mappings
- backward compatibility rules

### 11.1 Required Manifest Fields

```yaml
graphVersion: string
releasedAt: string
status: draft | active | deprecated | archived
deprecatedNodes: string[]
migrationNotes: string[]
```

### 11.2 Migration Rules

- never rename released canonical IDs in place
- deprecate old nodes
- provide alias or replacement mapping when needed
- preserve interpretability of historical child data

## 12. Integration Points
Future systems consume the graph as follows:

- Development Brain stores progress by graph IDs
- Growth Brain reasons over prerequisites
- Lesson Brain uses teaching strategies and subskills
- Director Brain uses scene and attention concepts
- Character Brain uses character actions
- Render Brain uses scene templates and constraints

Integration rule:
No subsystem should invent alternate canonical skill names when the graph already defines them.

## 13. Non-Goals
Do not implement in this phase:

- runtime services
- app UI
- lesson generation
- rendering
- provider adapters
- database migrations

This is engineering design only.

## 14. Operational Guardrails

- graph validation must run before graph publication
- seed graph changes must be reviewed as data changes, not hidden code changes
- provider-specific contamination must fail validation
- canonical IDs must be treated as durable platform identifiers
- migration notes are mandatory when deprecating production-used nodes

## 15. Definition Of Done
The spec is complete when an engineer can implement the Knowledge Graph service, seed graph, validation CLI, and test suite without making additional architectural decisions.
